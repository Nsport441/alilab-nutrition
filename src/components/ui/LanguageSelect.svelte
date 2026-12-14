<script>
  import { _ } from 'svelte-i18n';
  import { AVAILABLE_LOCALES, normalizeLocale } from '../../i18n/index.js';
  import { language } from '../../stores/settings.js';
</script>

<select class="select sel-sm" aria-label={$_('settings.regional.language')}
  value={normalizeLocale($language)} on:change={event => language.set(event.currentTarget.value)}>
  {#each AVAILABLE_LOCALES as { code, label }}
    <option value={code} lang={code}>{label}</option>
  {/each}
</select>
