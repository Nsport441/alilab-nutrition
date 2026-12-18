<script>
  import { onDestroy } from 'svelte';
  import { locale } from 'svelte-i18n';
  import { onBack } from '../../lib/back-stack.js';
  import { pageGuide } from '../../lib/page-guide.js';

  export let topic;
  export let labeled = false;

  let dialog;
  let trigger;
  let releaseBack;

  $: guide = pageGuide(topic, $locale);

  function openGuide() {
    if (dialog.open) return;
    dialog.showModal();
    releaseBack = onBack(() => dialog.close());
  }

  function closeGuide() {
    releaseBack?.();
    releaseBack = undefined;
    trigger?.focus({ preventScroll: true });
  }

  onDestroy(() => releaseBack?.());
</script>

<button
  type="button"
  class="btn-icon guide-trigger"
  class:labeled
  bind:this={trigger}
  aria-label={guide.label}
  title={guide.label}
  aria-haspopup="dialog"
  on:click={openGuide}
>
  <span class="material-symbols-rounded" aria-hidden="true">help</span>
  {#if labeled}<span>{guide.label}</span>{/if}
</button>

<dialog class="guide-panel" bind:this={dialog} aria-label={guide.title} on:close={closeGuide}>
  <div class="guide-header">
    <div>
      <p class="guide-label">{guide.label}</p>
      <h2>{guide.title}</h2>
    </div>
    <form method="dialog">
      <button type="submit" class="btn-icon" aria-label={guide.close} title={guide.close}>
        <span class="material-symbols-rounded" aria-hidden="true">close</span>
      </button>
    </form>
  </div>
  <ol class="guide-steps">
    {#each guide.steps as step}
      <li>{step}</li>
    {/each}
  </ol>
</dialog>

<style>
  .guide-trigger {
    flex: 0 0 auto;
  }

  .guide-trigger.labeled {
    width: auto;
    gap: 7px;
    margin-inline: auto;
    padding-inline: 12px;
    font-size: 13px;
  }

  .guide-panel {
    box-sizing: border-box;
    width: min(460px, calc(100% - 32px));
    max-height: min(80dvh, 32rem);
    margin: auto;
    padding: 18px 20px 20px;
    background: var(--surface-1);
    color: var(--text-1);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-lg);
    overflow: auto;
    overscroll-behavior: contain;
  }

  .guide-panel:not([open]) {
    display: none;
  }

  .guide-panel::backdrop {
    background: var(--overlay);
    backdrop-filter: var(--backdrop-blur);
  }

  .guide-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding-block-end: 14px;
    border-bottom: 1px solid var(--border);
  }

  .guide-header form {
    flex: 0 0 auto;
    margin: 0;
  }

  .guide-label {
    margin: 0 0 4px;
    color: var(--text-2);
    font-size: 13px;
  }

  .guide-header h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 750;
    line-height: 1.4;
  }

  .guide-steps {
    display: grid;
    gap: 14px;
    margin: 0;
    padding-block: 16px 0;
    padding-inline: 21px 0;
    font-size: 14px;
    line-height: 1.75;
  }

  .guide-steps li {
    padding-inline-start: 4px;
  }

  .guide-steps li::marker {
    color: var(--accent);
    font-weight: 700;
  }
</style>
