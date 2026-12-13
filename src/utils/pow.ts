export async function solvePow(serverURL: string, signal: AbortSignal) {
  const response = await fetch(`${serverURL}/api/pow`, { signal });
  if (!response.ok) throw new Error('PoW unavailable');
  const { errno, data } = await response.json();
  const { salt, challenge, max, expires, signature } = data ?? {};
  if (
    errno !== 0 ||
    typeof salt !== 'string' ||
    !/^[\w-]{22}$/.test(salt) ||
    typeof challenge !== 'string' ||
    !/^[\w-]{43}$/.test(challenge) ||
    typeof signature !== 'string' ||
    !/^[\w-]{43}$/.test(signature) ||
    !Number.isSafeInteger(expires) ||
    !Number.isInteger(max) ||
    max < 1 ||
    max > 4096
  )
    throw new Error('Invalid PoW challenge');

  const target = atob(challenge.replaceAll('-', '+').replaceAll('_', '/'));
  const encoder = new TextEncoder();
  for (let answer = 0; answer < max; answer++) {
    signal.throwIfAborted();
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${answer}`));
    if (new Uint8Array(digest).every((byte, i) => byte === target.charCodeAt(i)))
      return { salt, answer, expires, signature };
  }
  throw new Error('PoW verification failed');
}
