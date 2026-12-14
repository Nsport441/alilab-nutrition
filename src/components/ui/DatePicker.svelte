<!--
  DatePicker — calendar-based date selector matching the diary date-bar
  aesthetic. Caller decides whether to wrap in a Sheet/modal or render inline.

  Props:
    value (bindable) — selected date as 'YYYY-MM-DD'
    min              — earliest selectable date as 'YYYY-MM-DD' (optional)
    max              — latest selectable date as 'YYYY-MM-DD' (optional, e.g.
                       pass localDateStr() to forbid future dates)

  Events:
    select { detail: 'YYYY-MM-DD' } — fires when the user taps a day.

  Year range: derived from min/max when present, else ±10 years from today.
  For birthday-style pickers (max set, no min) the year grid extends ~100
  years back so a date 30+ years prior is reachable in two taps.
-->
<script>
  import { _, locale } from 'svelte-i18n';
  import { dateFormat } from '../../stores/settings.js';
  import { addLocalDays, calendarParts, monthStart } from '../../lib/regional-format.js';
  import { createEventDispatcher } from 'svelte';
  import { localDateStr } from '../../lib/db.js';

  export let value = '';
  export let min = '';
  export let max = '';
  // #207 companion: caller-supplied Set of ISO date strings to render
  // with a small "day complete" dot. Opt-in so DatePicker stays generic
  // for the other places it's used (birthday picker, backup schedule
  // range, etc.). Diary passes a Set built from the same completions
  // map WeekStrip already loads via getAllDiary; nothing extra fetched.
  export let completedDays = null;

  const dispatch = createEventDispatcher();

  const parseIso = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T12:00:00') : new Date();
  let calYear;
  let calMonth;
  let showYearPicker = false;
  let showMonthPicker = false;

  $: calendar = $dateFormat === 'persian' ? 'persian' : 'gregory';
  $: ({ year: calYear, month: calMonth } = calendarParts(parseIso(value), calendar));
  $: start = monthStart(calYear, calMonth, calendar);
  $: next = monthStart(calYear, calMonth + 1, calendar);
  $: firstWeekday = $locale === 'fa' ? 6 : 0;
  $: calFirstDay = (start.getDay() - firstWeekday + 7) % 7;
  // Both dates are at local noon. Rounding avoids a DST change turning
  // a 30-day calendar month into 29.96 or 30.04 days.
  $: calDaysInMonth = Math.round((next - start) / 86_400_000);
  $: calAtMax = !!max && localDateStr(next) > max;
  $: calAtMin = !!min && localDateStr(start) <= min;
  $: number = new Intl.NumberFormat($locale || 'en', { useGrouping: false });
  $: calMonthName = start.toLocaleDateString($locale || 'en', { calendar, month: 'long' });
  $: monthNames = Array.from({ length: 12 }, (_, idx) => ({
    idx,
    short: monthStart(calYear, idx, calendar).toLocaleDateString($locale || 'en', { calendar, month: 'short' }),
  }));
  $: weekdays = Array.from({ length: 7 }, (_, offset) =>
    new Date(2024, 0, 7 + ((offset + firstWeekday) % 7), 12)
      .toLocaleDateString($locale || 'en', { weekday: 'short' }));

  // A bounded date picker uses the same calendar for its year range.
  $: yearRange = (() => {
    const today = calendarParts(new Date(), calendar).year;
    const a = min ? calendarParts(parseIso(min), calendar).year : null;
    const b = max ? calendarParts(parseIso(max), calendar).year : null;
    const first = a ?? (b === null ? today - 10 : b - 100);
    const last = b ?? (a === null ? today + 11 : a + 104);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  })();

  function _todayStr() { return localDateStr(); }

  function calPrevMonth() {
    showYearPicker = false; showMonthPicker = false;
    if (calAtMin) return;
    if (calMonth === 0) { calMonth = 11; calYear--; } else calMonth--;
  }
  function calNextMonth() {
    showYearPicker = false; showMonthPicker = false;
    if (calAtMax) return;
    if (calMonth === 11) { calMonth = 0; calYear++; } else calMonth++;
  }

  function _selectDay(ds) {
    if (max && ds > max) return;
    if (min && ds < min) return;
    value = ds;
    dispatch('select', ds);
  }
</script>

<div class="date-picker">
  <!-- Month / year navigation -->
  <div class="dp-nav">
    <button class="btn-icon dp-nav-btn" on:click={calPrevMonth} disabled={calAtMin} aria-label={$_('regional_display.prev_month')}>
      <span class="material-symbols-rounded bidi-arrow">chevron_left</span>
    </button>
    <div class="dp-month-year">
      <button class="dp-month-btn" on:click={() => { showMonthPicker = !showMonthPicker; showYearPicker = false; }} title={$_('regional_display.pick_month')}>
        {calMonthName}<span class="material-symbols-rounded" style="font-size:14px;vertical-align:middle;margin-inline-start:2px">{showMonthPicker ? 'expand_less' : 'expand_more'}</span>
      </button>
      <button class="dp-year-btn" on:click={() => { showYearPicker = !showYearPicker; showMonthPicker = false; }} title={$_('regional_display.pick_year')}>
        {number.format(calYear)}<span class="material-symbols-rounded" style="font-size:14px;vertical-align:middle;margin-inline-start:2px">{showYearPicker ? 'expand_less' : 'expand_more'}</span>
      </button>
    </div>
    <button class="btn-icon dp-nav-btn" on:click={calNextMonth} disabled={calAtMax} aria-label={$_('regional_display.next_month')}>
      <span class="material-symbols-rounded bidi-arrow">chevron_right</span>
    </button>
  </div>

  {#if showYearPicker}
    <div class="dp-year-grid">
      {#each yearRange as yr}
        <button class="dp-yr-btn" class:dp-yr-sel={yr === calYear}
          on:click={() => { calYear = yr; showYearPicker = false; }}>{number.format(yr)}</button>
      {/each}
    </div>
  {:else if showMonthPicker}
    <div class="dp-month-grid">
      {#each monthNames as m}
        <button class="dp-mo-btn" class:dp-mo-sel={m.idx === calMonth}
          on:click={() => { calMonth = m.idx; showMonthPicker = false; }}>{m.short}</button>
      {/each}
    </div>
  {:else}
    <div class="dp-grid">
      {#each weekdays as dh}
        <div class="dp-dh">{dh}</div>
      {/each}
      {#each {length: calFirstDay} as _}
        <div></div>
      {/each}
      {#each {length: calDaysInMonth} as _, di}
        {@const day = di + 1}
        {@const ds = localDateStr(addLocalDays(start, di))}
        {@const blocked = (max && ds > max) || (min && ds < min)}
        <button class="dp-day"
          class:dp-today={ds === _todayStr()}
          class:dp-sel={ds === value}
          class:dp-future={ds > _todayStr() && !blocked}
          class:dp-complete={completedDays && completedDays.has && completedDays.has(ds)}
          disabled={blocked}
          on:click={() => _selectDay(ds)}>
          {number.format(day)}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .date-picker { padding-bottom: 4px; }
  .dp-nav {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 8px 8px;
  }
  .dp-nav-btn { color: var(--text-2); }
  .dp-nav-btn:disabled { opacity: 0.3; cursor: default; }
  .dp-month-year { display: flex; align-items: center; gap: 6px; }
  .dp-month-btn {
    font-size: 16px; font-weight: 700; color: var(--text-1);
    background: var(--surface-2); border: none; cursor: pointer;
    border-radius: var(--radius-sm); padding: 2px 8px;
    display: flex; align-items: center;
    transition: background var(--dur-fast);
  }
  .dp-month-btn:hover { background: var(--surface-3); }
  .dp-year-btn {
    font-size: 16px; font-weight: 700; color: var(--accent);
    background: var(--accent-dim); border: none; cursor: pointer;
    border-radius: var(--radius-sm); padding: 2px 8px;
    display: flex; align-items: center;
    transition: background var(--dur-fast);
  }
  .dp-year-btn:hover { background: color-mix(in srgb, var(--accent) 20%, transparent); }
  .dp-year-grid {
    display: grid; grid-template-columns: repeat(4, 1fr);
    gap: 4px; padding: 4px 8px 8px; max-height: 220px; overflow-y: auto;
  }
  .dp-yr-btn {
    padding: 8px 4px; font-size: 14px; font-weight: 500;
    border-radius: var(--radius-sm); background: none; border: none;
    cursor: pointer; color: var(--text-1); transition: background var(--dur-fast);
    text-align: center;
  }
  .dp-yr-btn:hover { background: var(--surface-2); }
  .dp-yr-btn.dp-yr-sel { background: var(--accent); color: #fff; font-weight: 700; }
  .dp-month-grid {
    display: grid; grid-template-columns: repeat(3, 1fr);
    gap: 4px; padding: 4px 8px 8px;
  }
  .dp-mo-btn {
    padding: 10px 4px; font-size: 14px; font-weight: 500;
    border-radius: var(--radius-sm); background: none; border: none;
    cursor: pointer; color: var(--text-1); transition: background var(--dur-fast);
    text-align: center;
  }
  .dp-mo-btn:hover { background: var(--surface-2); }
  .dp-mo-btn.dp-mo-sel { background: var(--accent); color: #fff; font-weight: 700; }
  .dp-grid {
    display: grid; grid-template-columns: repeat(7, 1fr);
    gap: 2px; padding: 0 8px 4px;
  }
  .dp-dh {
    text-align: center; font-size: 11px; font-weight: 600;
    color: var(--text-3); padding: 4px 0;
  }
  .dp-day {
    aspect-ratio: 1; display: flex; align-items: center; justify-content: center;
    font-size: 14px; border-radius: var(--radius-full);
    background: none; border: none; cursor: pointer;
    color: var(--text-1); transition: background var(--dur-fast);
    -webkit-tap-highlight-color: transparent;
    position: relative;
  }
  .dp-day:hover:not(:disabled) { background: var(--surface-2); }
  .dp-day:disabled { color: var(--text-3); opacity: 0.35; cursor: default; }
  .dp-day.dp-future { color: var(--text-3); }
  .dp-day.dp-future:hover { background: var(--surface-2); color: var(--text-2); }
  .dp-day.dp-today { color: var(--accent); font-weight: 700; }
  .dp-day.dp-sel { background: var(--accent) !important; color: #fff; font-weight: 600; }
  /* #207: small green dot in the corner marks days the user closed out.
     Positioned inside the day cell so it doesn't grow the grid; sits far
     enough from the number that it never overlaps the digit. */
  .dp-day.dp-complete::after {
    content: '';
    position: absolute;
    top: 3px; right: 3px;
    width: 5px; height: 5px;
    border-radius: 50%;
    background: var(--success, #10b981);
  }
  .dp-day.dp-sel.dp-complete::after {
    background: #fff;
  }
</style>
