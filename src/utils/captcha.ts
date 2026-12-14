import { solvePow } from '@waline/api';
import type { WalineConfig } from '../vendor/waline/utils/config';

interface Turnstile {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: 'normal' | 'compact';
      callback: (token: string) => void;
      'error-callback': () => void;
      'expired-callback': () => void;
      'timeout-callback': () => void;
    },
  ): string;
  remove(id: string): void;
}

interface Recaptcha {
  ready(callback: () => void): void;
  render(container: HTMLElement, options: { sitekey: string; size: 'invisible' }): number;
  execute(id: number, options: { action: string }): Promise<string>;
}

const scripts = new Map<string, Promise<void>>();

function loadScript(src: string) {
  const pending = scripts.get(src);
  if (pending) return pending;
  const script = document.createElement('script');
  const loading = new Promise<void>((resolve, reject) => {
    const fail = () => {
      script.remove();
      reject(new Error('Failed to load ' + new URL(src).hostname));
    };
    const timer = setTimeout(fail, 15000);
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    script.src = src;
    document.head.append(script);
  }).finally(() => scripts.delete(src));
  scripts.set(src, loading);
  return loading;
}

// reCAPTCHA has no remove API. Share one invisible client per site key, never its tokens.
const clients = new Map<string, number>();

async function recaptcha(key: string, signal: AbortSignal) {
  const host = window as Window & { grecaptcha?: Recaptcha };
  if (!host.grecaptcha)
    await loadScript('https://www.recaptcha.net/recaptcha/api.js?render=explicit');
  const api = host.grecaptcha;
  if (!api) throw new Error('reCAPTCHA unavailable');
  await new Promise<void>((resolve) => api.ready(resolve));
  signal.throwIfAborted();
  let id = clients.get(key);
  if (id === undefined) {
    const container = document.createElement('div');
    document.body.append(container);
    try {
      id = api.render(container, { sitekey: key, size: 'invisible' });
      clients.set(key, id);
    } catch (error) {
      container.remove();
      throw error;
    }
  }
  return api.execute(id, { action: 'social' });
}

async function turnstile(key: string, container: HTMLElement, signal: AbortSignal) {
  const host = window as Window & { turnstile?: Turnstile };
  if (!host.turnstile)
    await loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
  const api = host.turnstile;
  if (!api) throw new Error('Turnstile unavailable');
  // The script load event is sufficient. Turnstile rejects ready() for async scripts.
  signal.throwIfAborted();
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error('Turnstile verification failed'));
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      id = api.render(container, {
        sitekey: key,
        action: 'social',
        size: container.clientWidth >= 332 ? 'normal' : 'compact',
        callback: resolve,
        'error-callback': fail,
        'timeout-callback': fail,
        'expired-callback': fail,
      });
    });
  } finally {
    if (id !== undefined) api.remove(id);
  }
}

export async function verifyCaptcha(
  {
    turnstileKey,
    recaptchaV3Key,
    pow,
    serverURL,
  }: Pick<WalineConfig, 'turnstileKey' | 'recaptchaV3Key' | 'pow' | 'serverURL'>,
  container: HTMLElement | undefined,
  controller: AbortController,
) {
  const { signal } = controller;
  const timeout = setTimeout(() => controller.abort(new Error('Verification timed out')), 120000);
  const cancelled = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  const tokens: {
    turnstile?: string;
    recaptchaV3?: string;
    pow?: Awaited<ReturnType<typeof solvePow>>;
  } = {};
  try {
    if (turnstileKey) {
      if (!container) throw new Error('Turnstile unavailable');
      tokens.turnstile = await Promise.race([
        turnstile(turnstileKey, container, signal),
        cancelled,
      ]);
      if (!tokens.turnstile) throw new Error('Turnstile verification failed');
    }
    if (recaptchaV3Key) {
      tokens.recaptchaV3 = await Promise.race([recaptcha(recaptchaV3Key, signal), cancelled]);
      if (!tokens.recaptchaV3) throw new Error('reCAPTCHA verification failed');
    }
    if (pow) tokens.pow = await Promise.race([solvePow(serverURL, signal), cancelled]);
    return tokens;
  } finally {
    clearTimeout(timeout);
  }
}
