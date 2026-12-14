<!--
  DateInput — text input + calendar trigger button. Click the button to open
  the in-app DatePicker calendar in a sheet. Type directly to enter the date
  in the user's chosen format (YYYY-MM-DD, MM/DD/YYYY, or DD/MM/YYYY).

  Props:
    value (bindable) — selected date as 'YYYY-MM-DD'
    min              — earliest selectable date as 'YYYY-MM-DD' (optional)
    max              — latest selectable date as 'YYYY-MM-DD' (optional)
    placeholder      — input placeholder; defaults to format hint
-->
<script>
  import { _, locale } from 'svelte-i18n';
  import { normalizeDigits } from '../../lib/decimal-input.js';
  import { formatDateInput, parseDateInput } from '../../lib/regional-format.js';
  import Sheet from './Sheet.svelte';
  import DatePicker from './DatePicker.svelte';
  import { dateFormat } from '../../stores/settings.js';

  export let value = '';
  export let min = '';
  export let max = '';
  export let placeholder = '';

  let showPicker = false;

  let textValue = '';
  $: textValue = formatDateInput(value, $dateFormat, $locale);

  function applyText() {
    const iso = parseDateInput(textValue, $dateFormat);
    if (iso === '' || (iso && (!max || iso <= max) && (!min || iso >= min))) value = iso;
    textValue = formatDateInput(value, $dateFormat, $locale);
  }

  function _placeholder(format, locale) {
    if (placeholder) return placeholder;
    if (format === 'persian') return locale === 'fa' ? '۱۴۰۵-۰۹-۲۲' : '1405-09-22';
    return format === 'US' ? 'MM/DD/YYYY' : format === 'EU' ? 'DD/MM/YYYY' : 'YYYY-MM-DD';
  }

  function onPickerSelect(e) {
    value = e.detail;
    showPicker = false;
  }

  function onPaste(e) {
    const text = e.clipboardData?.getData('text/plain');
    if (!text) return;
    const iso = parseDateInput(text, $dateFormat);
    if (!iso) return;
    e.preventDefault();
    textValue = formatDateInput(iso, $dateFormat, $locale);
  }

  // Masked input — strip non-digits, auto-insert separators at the right
  // positions for the user's chosen date format. Lets users type freely
  // (or paste) without being able to enter junk like letters or symbols.
  function onTextInput(e) {
    const fmt = $dateFormat;
    const raw = normalizeDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 8);
    let formatted;
    if (fmt !== 'US' && fmt !== 'EU') {
      // YYYY-MM-DD
      formatted = raw.slice(0, 4);
      if (raw.length > 4) formatted += '-' + raw.slice(4, 6);
      if (raw.length > 6) formatted += '-' + raw.slice(6, 8);
    } else {
      // MM/DD/YYYY or DD/MM/YYYY
      formatted = raw.slice(0, 2);
      if (raw.length > 2) formatted += '/' + raw.slice(2, 4);
      if (raw.length > 4) formatted += '/' + raw.slice(4, 8);
    }
    textValue = formatted;
  }
</script>

<div class="date-input-wrap">
  <input class="input date-input-text" type="text"
    inputmode="numeric"
    bind:value={textValue}
    placeholder={_placeholder($dateFormat, $locale)}
    on:input={onTextInput}
    on:paste={onPaste}
    on:blur={applyText}
    on:keydown={e => { if (e.key === 'Enter') { e.preventDefault(); applyText(); e.target.blur(); } }} />
  <button type="button" class="btn-icon date-input-calendar"
    on:click={() => showPicker = true}
    aria-label={$_('ui_copy.components_ui_date_input.open_calendar')}>
    <span class="material-symbols-rounded">calendar_month</span>
  </button>
</div>

{#if showPicker}
  <Sheet bind:open={showPicker} title={$_('ui_copy.components_ui_date_input.pick_a_date')}>
    <div class="date-input-sheet-body">
      <DatePicker bind:value {min} {max} on:select={onPickerSelect} />
    </div>
  </Sheet>
{/if}

<style>
  .date-input-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .date-input-text {
    flex: 1;
    min-width: 0;
  }
  .date-input-calendar {
    flex-shrink: 0;
    color: var(--accent);
  }
  .date-input-calendar:hover { background: var(--accent-dim); }
  .date-input-sheet-body {
    /* Sheet provides its own padding; constrain calendar width inside it */
    max-width: 360px;
    margin: 0 auto;
  }
</style>
