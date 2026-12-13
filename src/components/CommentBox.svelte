<script lang="ts">
  import { onDestroy } from 'svelte';
  import { useApp, type EditorState, type ReplyTarget } from '../state/app.svelte';
  import CommonButton from './CommonButton.svelte';
  import CloseIcon from './CloseIcon.svelte';
  import LoadingIcon from './LoadingIcon.svelte';
  import MarkdownIcon from './MarkdownIcon.svelte';
  import PreviewIcon from './PreviewIcon.svelte';
  let { reply, onclose }: { reply?: ReplyTarget; onclose?: () => void } = $props();
  const editor: EditorState = $state({
    content: '',
    showPreview: false,
    showVerification: false,
    submitting: false,
    error: '',
    active: true,
  });
  let captcha = $state<HTMLDivElement>();
  let textarea: HTMLTextAreaElement;
  function cancelVerification() {
    editor.verification?.abort();
    requestAnimationFrame(() => {
      if (editor.active && !editor.submitting) textarea.focus({ preventScroll: true });
    });
  }
  onDestroy(() => {
    editor.active = false;
    editor.verification?.abort();
  });
  async function submit() {
    if (await app.submit(editor, captcha, reply)) onclose?.();
  }
  const app = useApp();
  const model = app.state;
  const config = $derived(app.config);
  const locale = $derived(config.locale);
  const cancelLabel = $derived(
    config.lang.toLowerCase() === 'zh-tw' ? '取消驗證' :
    config.lang.toLowerCase().startsWith('zh') ? '取消验证' : 'Cancel verification',
  );
  const id = $props.id();
  let preview = $state('');
  let previewError = $state('');
  $effect(() => {
    const text = editor.content;
    const render = config.renderPreview;
    if (!editor.showPreview) {
      preview = '';
      return;
    }
    let current = true;
    previewError = '';
    Promise.resolve()
      .then(() => render(text))
      .then(
        (html) => {
          if (current) preview = html;
        },
        (error) => {
          if (current) previewError = String(error);
        },
      );
    return () => {
      current = false;
    };
  });
</script>

<div class="relative mb-[0.75em] flex">
  {#if config.login !== 'disable' && model.user?.token}
    <div class="mt-[0.75em] max-w-20 text-center sds-comment [--sds-avatar-real-size:var(--sds-avatar-size)] [&:where(.sds-comment_*)]:[--sds-avatar-real-size:var(--sds-m-avatar-size)] max-[720px]:[--sds-avatar-real-size:var(--sds-m-avatar-size)]">
      <button
        type="button"
        title={locale.profile}
        class="cursor-pointer border-none bg-transparent"
        onclick={app.openProfile}
        ><img src={model.user.avatar} alt={locale.profile} class="sds-avatar rounded-[var(--sds-avatar-radius)] shadow-[var(--sds-box-shadow)] w-[var(--sds-avatar-real-size)] h-[var(--sds-avatar-real-size)]" /></button
      >
      <button
        type="button"
        class="block max-w-20 cursor-pointer break-all border-none bg-transparent text-[0.75em] text-sTheme"
        onclick={app.openProfile}>{model.user.display_name}</button
      >
    </div>
  {/if}
  <form
    class="relative isolate min-w-0 w-full m-[0.5em] [border:var(--sds-border)] border-sBorder rounded-[0.75em] bg-sBg shadow-[var(--sds-box-shadow)]"
    onsubmit={(event) => {
      event.preventDefault();
      void submit();
    }}
  >
    {#if config.login !== 'force' && config.meta.length && !model.user?.token}
      <div inert={editor.showVerification} class="flex overflow-hidden px-1 bb-2 rounded-t-[0.75em] max-[580px]:block">
        {#each config.meta as kind}
          <div class="max-[580px]:[&:not(:last-child)]:bb-2 min-w-0 flex flex-1">
            <label
              for={`${id}-${kind}`}
              class="min-w-10 px-[0.5em] py-[0.75em] text-center text-[0.75em]"
              >{locale[kind]}{config.requiredMeta.length && !config.requiredMeta.includes(kind)
                ? `(${locale.optional})`
                : ''}</label
            >
            <input
              id={`${id}-${kind}`}
              type={kind === 'mail' ? 'email' : 'text'}
              required={config.requiredMeta.includes(kind)}
              autocomplete={kind === 'nick' ? 'nickname' : kind === 'mail' ? 'email' : 'url'}
              class="min-w-0 w-0 flex-1 border-none bg-transparent p-[0.5em] text-[0.625em] text-sColor outline-none focus:bg-sBgLight"
              bind:value={model.meta[kind]}
            />
          </div>
        {/each}
      </div>
    {/if}
    <textarea
      bind:this={textarea}
      inert={editor.showVerification}
      class="block resize-y w-[calc(100%-1em)] min-h-[8.75em] mx-[0.5em] my-[0.75em] border-none rounded-[0.5em] bg-transparent text-sColor text-[0.875em] outline-none [transition:background_0.25s] focus:bg-sBgLight disabled:cursor-not-allowed"
      aria-label={locale.placeholder}
      placeholder={reply ? `@${reply.nick}` : locale.placeholder}
      bind:value={editor.content}
      required
      disabled={editor.submitting || (config.login === 'force' && !model.user?.token)}
      onkeydown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }
      }}></textarea>
    {#if editor.error}<div role="alert" class="mx-[0.5em] my-[1em] px-[1em] py-[0.5em] border border-dashed border-sWarning rounded-5px bg-sWarningBg text-sWarning text-[0.875em]">{editor.error}</div>{/if}
    {#if editor.showPreview}
      <div inert={editor.showVerification} class="px-[0.5em] pb-[0.5em]">
        <hr />
        <h4 class="m-[0.25em] text-[0.9375em] font-bold">{locale.preview}</h4>
        {#if previewError}<p role="alert">{previewError}</p>{/if}
        <div class={config.commentClassName || 'sds-content'}>{@html preview}</div>
      </div>
    {/if}
    <div inert={editor.showVerification} class="mx-[0.75em] my-[0.5em] flex flex-wrap gap-2">
      <div class="flex flex-grow-2 items-center">
        <a
          title="Markdown Guide"
          aria-label="Markdown is supported"
          rel="noopener noreferrer"
          href="https://guides.github.com/features/mastering-markdown/"
          class="inline-flex items-center justify-center w-[1.5em] h-[1.5em] m-0.5 p-0 border-none bg-transparent text-sColor text-16px cursor-pointer hover:text-sTheme disabled:cursor-not-allowed"><MarkdownIcon /></a
        >
        <button
          type="button"
          class="inline-flex items-center justify-center w-[1.5em] h-[1.5em] m-0.5 p-0 border-none bg-transparent text-sColor text-16px cursor-pointer hover:text-sTheme disabled:cursor-not-allowed"
          class:text-sActive={editor.showPreview}
          title={locale.preview}
          aria-pressed={editor.showPreview}
          onclick={() => {
            editor.showPreview = !editor.showPreview;
          }}><PreviewIcon /></button
        >
      </div>
      <div class="flex flex-grow-3 items-center justify-end gap-[0.75em]">
        {#if config.login !== 'disable'}
          {#if model.user?.token}<CommonButton onclick={app.signOut}>{locale.logout}</CommonButton>
          {:else}<CommonButton onclick={app.signIn}>{locale.login}</CommonButton>{/if}
        {/if}
        {#if config.login !== 'force' || model.user?.token}
          <CommonButton type="submit" primary disabled={editor.submitting}>
            <span class="relative block">
              <span class:opacity-0={editor.submitting}>{locale.submit}</span>
              {#if editor.submitting}
                <span class="absolute inset-0 flex items-center justify-center"><LoadingIcon size={16} /></span>
              {/if}
            </span>
          </CommonButton>
        {/if}
      </div>
    </div>
    {#if config.turnstileKey || config.recaptchaV3Key || config.pow}
      <div
        inert={!editor.showVerification}
        class={[
          'absolute inset-0 z-10 flex flex-col items-center leading-[0] [border-radius:inherit]',
          editor.showVerification
            ? 'backdrop-blur-[4px] [background-color:color-mix(in_srgb,var(--sds-bg-color,var(--sds-bgcolor))_35%,transparent)] motion-safe:[transition:opacity_120ms]'
            : 'pointer-events-none opacity-0',
        ]}
      >
        <div class="flex-1"></div>
        <div bind:this={captcha} class="peer flex w-full shrink-0 justify-center"></div>
        {#if editor.showVerification}
          <div class="hidden peer-empty:flex text-sColor"><LoadingIcon /></div>
          <div class="flex-1 min-h-[36px]">
            <button
              type="button"
              class="inline-flex h-[36px] w-[36px] items-center justify-center border-none bg-transparent p-0 cursor-pointer"
              title={cancelLabel}
              aria-label={cancelLabel}
              onclick={cancelVerification}><CloseIcon /></button
            >
          </div>
        {:else}
          <div class="flex-1"></div>
        {/if}
      </div>
    {/if}
  </form>
  {#if reply}
    <button
      type="button"
      class="absolute end-[-4px] top-[-4px] p-0 border-none bg-transparent leading-none cursor-pointer"
      title={locale.cancelReply}
      aria-label={locale.cancelReply}
      onclick={() => onclose?.()}><CloseIcon /></button
    >
  {/if}
</div>
