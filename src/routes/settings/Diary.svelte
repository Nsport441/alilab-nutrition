<script>
  import { _, locale } from 'svelte-i18n';
  import Toggle from '../../components/settings/Toggle.svelte';
  import SettingRow from '../../components/settings/SettingRow.svelte';
  import TimePicker from '../../components/ui/TimePicker.svelte';
  import { DB } from '../../lib/db.js';
  import { mealIcon } from '../../lib/mealIcon.js';
  import {
    mealNames,
    diaryShowBrands, diaryShowTimestamps, diaryShowThumbnails, diaryShowAllNutrients,
    diaryShowNutritionUnits, diaryShowMacroSummary, diaryPromptQuantity,
    diaryShowPortionSize, warnUnitMismatch, showUnitMetadata, diaryShowNotes, diaryShowCompletion, diaryDefaultField,
    diaryShowActivity, manualActivityPolicy, calorieAdjustFromActivity,
    showQuickCalories, quickCaloriesDisplay,
    diaryShowNutritionBar,
    diaryRailShowSummary, diaryRailShowWater, diaryRailShowBodyStats,
    diaryRailShowActivity as diaryRailShowActivityWidget,
    diaryRailShowNotes,
    healthConnectEnabled,
    fastingEnabled, fastingDefaultHours, fastingNotifyOnGoal,
    fastingScheduleEnabled, fastingScheduleTime, fastingScheduleDays, fastingScheduleGoal,
  } from '../../stores/settings.js';
  import { isNative, getServerUrl } from '../../lib/platform.js';
  import { decimalInput } from '../../lib/decimal-input.js';
  import { FASTING_PRESETS, fastingPresetLabel, parseFastingGoal } from '../../lib/fasting-format.js';
  import { showError } from '../../stores/toast.js';

  $: hoursFormat = new Intl.NumberFormat($locale || 'en', { maximumFractionDigits: 1, useGrouping: false });
  $: weekdayShort = new Intl.DateTimeFormat($locale || 'en', { weekday: 'narrow' });
  $: weekdayFull = new Intl.DateTimeFormat($locale || 'en', { weekday: 'long' });
  // The stored indices follow Date.getDay(), starting with Sunday.
  const scheduleWeekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + i, 12));

  function saveFastingScheduleGoal(event) {
    const input = event.currentTarget;
    const hours = parseFastingGoal(input.value);
    if (hours === null) {
      input.value = hoursFormat.format($fastingScheduleGoal);
      showError($_('fasting.invalid_goal'));
      return;
    }
    fastingScheduleGoal.set(hours);
    input.value = hoursFormat.format(hours);
  }

  // Same rule the parent shell derives.
  $: isNativeLocal = isNative && !getServerUrl();

  // ── Meal names ─────────────────────────────────────────────────────────────
  let meals = [...(DB.getSetting('mealNames', ['Breakfast','Lunch','Dinner','Snacks']))];

  function autoSaveMeals() {
    const toSave = meals.filter(m => m.trim());
    if (toSave.length) mealNames.set(toSave);
  }

  // Drag-to-reorder for meal names
  let mealDragFrom = null, mealDragOver = null, mealDragDelta = 0, mealRowHeights = [];
  function onMealDragDown(e, i) {
    const list = e.currentTarget.closest('.drag-list');
    const rows = [...list.querySelectorAll('.drag-row')];
    mealRowHeights = rows.map(r => r.getBoundingClientRect().height);
    mealDragFrom = i; mealDragOver = i; mealDragDelta = 0;
    list.setPointerCapture(e.pointerId);
    list._dragStartY = e.clientY;
  }
  function onMealDragMove(e) {
    if (mealDragFrom === null) return;
    mealDragDelta = e.clientY - e.currentTarget._dragStartY;
    const rows = [...e.currentTarget.querySelectorAll('.drag-row')];
    const y = e.clientY;
    let best = mealDragOver;
    for (let idx = 0; idx < rows.length; idx++) {
      if (idx === mealDragFrom) continue;
      const r = rows[idx].getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) { best = idx; break; }
    }
    mealDragOver = best;
  }
  function onMealDragUp() {
    if (mealDragFrom !== null && mealDragOver !== null && mealDragFrom !== mealDragOver) {
      const reordered = [...meals];
      const [removed] = reordered.splice(mealDragFrom, 1);
      reordered.splice(mealDragOver, 0, removed);
      meals = reordered;
      autoSaveMeals();
    }
    mealDragFrom = null; mealDragOver = null; mealDragDelta = 0; mealRowHeights = [];
  }

  function dragShift(i, from, over, heights) {
    if (from === null || over === null || i === from || from === over) return 0;
    const h = heights[from] || 52;
    if (from < over && i > from && i <= over) return -h;
    if (from > over && i >= over && i < from) return h;
    return 0;
  }
</script>

<div class="section-body">

  <!-- Group: Food Row Display — what shows on each logged food row -->
  <p class="settings-group-heading">{$_('ui_copy.routes_settings_diary.food_row_display')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.fields_shown_beneath_each_food_entry_in')}</p>
  <div class="card settings-card">
    <SettingRow label={$_('settings_diary.show_brand')} desc={$_('settings_diary.show_brand_desc')} divider={false}>
      <Toggle checked={$diaryShowBrands} on:change={e => diaryShowBrands.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_timestamps')} desc={$_('settings_diary.show_timestamps_desc')}>
      <Toggle checked={$diaryShowTimestamps} on:change={e => diaryShowTimestamps.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_thumbnails')} desc={$_('settings_diary.show_thumbnails_desc')}>
      <Toggle checked={$diaryShowThumbnails} on:change={e => diaryShowThumbnails.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_all_nutrients')} desc={$_('settings_diary.show_all_nutrients_desc')}>
      <Toggle checked={$diaryShowAllNutrients} on:change={e => diaryShowAllNutrients.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_units')} desc={$_('settings_diary.show_units_desc')}>
      <Toggle checked={$diaryShowNutritionUnits} on:change={e => diaryShowNutritionUnits.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_portion')} desc={$_('settings_diary.show_portion_desc')}>
      <Toggle checked={$diaryShowPortionSize} on:change={e => diaryShowPortionSize.set(e.detail)} />
    </SettingRow>
  </div>

  <!-- Group: Meal Card Layout — controls on the meal card itself -->
  <p class="settings-group-heading">{$_('ui_copy.routes_settings_diary.meal_card_layout')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.header_footer_and_interaction_on_each_meal')}</p>
  <div class="card settings-card">
    <SettingRow label={$_('settings_diary.show_macro_summary')} desc={$_('settings_diary.show_macro_summary_desc')} divider={false}>
      <Toggle checked={$diaryShowMacroSummary} on:change={e => diaryShowMacroSummary.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.ask_quantity')} desc={$_('settings_diary.ask_quantity_desc')}>
      <Toggle checked={$diaryPromptQuantity} on:change={e => diaryPromptQuantity.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.default_field')} desc={$_('settings_diary.default_field_desc')}>
      <div class="select-wrap" style="width:170px">
        <select class="select sel-sm" value={$diaryDefaultField} on:change={e => diaryDefaultField.set(e.currentTarget.value)}>
          <option value="servings">{$_('settings_diary.opt_num_servings')}</option>
          <option value="portion">{$_('settings_diary.opt_serving_size')}</option>
        </select>
      </div>
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_progress_bar')} desc={$_('settings_diary.show_progress_bar_desc')}>
      <Toggle checked={$diaryShowNutritionBar} on:change={e => diaryShowNutritionBar.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_daily_notes')} desc={$_('settings_diary.show_daily_notes_desc')}>
      <Toggle checked={$diaryShowNotes} on:change={e => diaryShowNotes.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.show_completion')} desc={$_('settings_diary.show_completion_desc')}>
      <Toggle checked={$diaryShowCompletion} on:change={e => diaryShowCompletion.set(e.detail)} />
    </SettingRow>
  </div>

  <!-- Group: Nutrition Units — advanced serving/basis controls -->
  <p class="settings-group-heading">{$_('ui_copy.routes_settings_diary.nutrition_units')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.off_by_default_turn_on_if_you')}</p>
  <div class="card settings-card">
    <SettingRow label={$_('settings_diary.unit_metadata')} desc={$_('settings_diary.unit_metadata_desc')} divider={false}>
      <Toggle checked={$showUnitMetadata} on:change={e => showUnitMetadata.set(e.detail)} />
    </SettingRow>
    <SettingRow label={$_('settings_diary.warn_conversions')} desc={$_('settings_diary.warn_conversions_desc')}>
      <Toggle checked={$warnUnitMismatch} on:change={e => warnUnitMismatch.set(e.detail)} />
    </SettingRow>
  </div>

  <!-- Group: Rail Widgets — ≥1280px only -->
  <p class="settings-group-heading">{$_('ui_copy.routes_settings_diary.rail_widgets')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.widgets_in_the_right_column_on_wide')}</p>
  <div class="card settings-card">
    <SettingRow label="Day Summary" desc="Calorie ring + macro cards." divider={false}>
      <Toggle checked={$diaryRailShowSummary} on:change={e => diaryRailShowSummary.set(e.detail)} />
    </SettingRow>
    <SettingRow label="Water">
      <Toggle checked={$diaryRailShowWater} on:change={e => diaryRailShowWater.set(e.detail)} />
    </SettingRow>
    <SettingRow label="Body Stats" desc="Weight + measurements in one card.">
      <Toggle checked={$diaryRailShowBodyStats} on:change={e => diaryRailShowBodyStats.set(e.detail)} />
    </SettingRow>
    <SettingRow label="Activity Impact" desc="Only renders when a wearable is connected.">
      <Toggle checked={$diaryRailShowActivityWidget} on:change={e => diaryRailShowActivityWidget.set(e.detail)} />
    </SettingRow>
    <SettingRow label="Day Notes" desc="Puts the notes card in the rail instead of at the bottom of the meal list.">
      <Toggle checked={$diaryRailShowNotes} on:change={e => diaryRailShowNotes.set(e.detail)} />
    </SettingRow>
  </div>

  <!-- Group: Quick Calories -->
  <p class="settings-group-heading">{$_('diary.quick_calories.title')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.one_tap_calorie_entries_when_you_don')}</p>
  <div class="card settings-card">
    <SettingRow label={$_('settings_diary.show_quick_cals')} desc={$_('settings_diary.show_quick_cals_desc')} divider={false}>
      <Toggle checked={$showQuickCalories} on:change={e => showQuickCalories.set(e.detail)} />
    </SettingRow>
    {#if $showQuickCalories}
      <div class="setting-divider"></div>
      <div class="setting-row">
        <div><span class="setting-label">{$_('settings_diary.quick_cals_display')}</span><div class="setting-desc">{$_('settings_diary.quick_cals_display_desc')}</div></div>
        <div class="select-wrap" style="width:130px">
          <select class="select sel-sm" value={$quickCaloriesDisplay} on:change={e => quickCaloriesDisplay.set(e.currentTarget.value)}>
            <option value="summed">{$_('settings_diary.opt_summed')}</option>
            <option value="separate">{$_('settings_diary.opt_separate')}</option>
          </select>
        </div>
      </div>
    {/if}
  </div>

  <!-- Group: Activity Section — manual activity logging & policy -->
  <p class="settings-group-heading">{$_('ui_copy.routes_settings_diary.activity_section')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.manual_workout_logging_shown_as_its_own')}</p>
  <div class="card settings-card">
    <SettingRow label={$_('settings_diary.show_activity')} desc={$_('settings_diary.show_activity_desc')} divider={false}>
      <Toggle checked={$diaryShowActivity} on:change={e => diaryShowActivity.set(e.detail)} />
    </SettingRow>
    {#if $diaryShowActivity}
      <SettingRow label={$_('settings_diary.adjust_calorie_goal')} desc={$_('settings_diary.adjust_calorie_goal_desc')}>
        <Toggle checked={$calorieAdjustFromActivity} on:change={e => calorieAdjustFromActivity.set(e.detail)} />
      </SettingRow>
    {/if}
    {#if $diaryShowActivity && $calorieAdjustFromActivity && (!isNativeLocal || $healthConnectEnabled)}
      <div class="setting-divider"></div>
      <div class="setting-row">
        <div style="flex:1">
          <span class="setting-label">{$_('ui_copy.routes_settings_diary.when_wearable_manual_entries_both_exist')}</span>
          <div class="setting-desc">{isNativeLocal ? 'How to combine your manually-logged activity with Health Connect active calories on days you have both.' : 'How to combine your manually-logged activity with calories from Fitbit / Garmin / Withings / Health Connect on days you have both.'}</div>
          <div style="margin-top:8px; display:flex; flex-direction:column; gap:6px;">
            <label style="display:flex; gap:8px; align-items:flex-start;">
              <input type="radio" name="activityPolicy" value="wearable_wins" checked={$manualActivityPolicy === 'wearable_wins'} on:change={() => manualActivityPolicy.set('wearable_wins')} />
              <span><strong>{$_('settings_diary.policy_wearable_wins')}</strong> <span class="setting-desc">{$_('settings_diary.policy_wearable_desc')}</span></span>
            </label>
            <label style="display:flex; gap:8px; align-items:flex-start;">
              <input type="radio" name="activityPolicy" value="manual_wins" checked={$manualActivityPolicy === 'manual_wins'} on:change={() => manualActivityPolicy.set('manual_wins')} />
              <span><strong>{$_('settings_diary.policy_manual_wins')}</strong> <span class="setting-desc">{$_('settings_diary.policy_manual_desc')}</span></span>
            </label>
            <label style="display:flex; gap:8px; align-items:flex-start;">
              <input type="radio" name="activityPolicy" value="additive" checked={$manualActivityPolicy === 'additive'} on:change={() => manualActivityPolicy.set('additive')} />
              <span><strong>{$_('settings_diary.policy_add')}</strong> <span class="setting-desc">{$_('settings_diary.policy_add_desc')}</span></span>
            </label>
          </div>
          <div class="setting-desc" style="margin-top:8px">{$_('ui_copy.routes_settings_diary.when_no_wearable_data_exists_for_a')}</div>
        </div>
      </div>
    {/if}
  </div>

  <!-- Group: Fasting -->
  <p class="settings-group-heading">{$_('fasting_insights.title')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.intermittent_fasting_section_with_an_optional_recurring')}</p>
  <div class="card settings-card">
    <SettingRow label={$_('settings_diary.show_fasting')} desc={$_('settings_diary.show_fasting_desc')} divider={false}>
      <Toggle checked={$fastingEnabled} on:change={e => fastingEnabled.set(e.detail)} />
    </SettingRow>
    {#if $fastingEnabled}
      <div class="setting-divider"></div>
      <div class="setting-row" style="flex-direction:column;align-items:stretch;gap:8px">
        <span class="setting-label">{$_('settings_diary.default_fast_goal')}</span>
        <div class="seg-control" style="width:100%;--seg-count:5;--seg-active:{FASTING_PRESETS.indexOf($fastingDefaultHours)}">
          {#each FASTING_PRESETS as h}
            <button class="seg-opt" class:seg-active={$fastingDefaultHours === h}
              on:click={() => fastingDefaultHours.set(h)}>
              {fastingPresetLabel(h, $locale, $_)}
            </button>
          {/each}
        </div>
      </div>
      <SettingRow label={$_('settings_diary.notify_goal')} desc={$_('settings_diary.notify_goal_desc')}>
        <Toggle checked={$fastingNotifyOnGoal} on:change={e => fastingNotifyOnGoal.set(e.detail)} />
      </SettingRow>

      <div class="setting-divider"></div>
      <div class="setting-row">
        <div>
          <span class="setting-label">{$_('settings_diary.recurring_schedule')}</span>
          <div class="setting-desc">{$_('ui_copy.routes_settings_diary.auto_start_a_fast_at_a_fixed')}</div>
        </div>
        <Toggle checked={$fastingScheduleEnabled} on:change={e => fastingScheduleEnabled.set(e.detail)} />
      </div>
      {#if $fastingScheduleEnabled}
        <div class="setting-divider"></div>
        <div class="setting-row">
          <span class="setting-label">{$_('settings_diary.start_time')}</span>
          <TimePicker value={$fastingScheduleTime} exactMinutes
            on:change={e => fastingScheduleTime.set(e.detail)} />
        </div>
        <div class="setting-divider"></div>
        <div class="setting-row" style="flex-direction:column;align-items:stretch;gap:8px">
          <span class="setting-label">{$_('settings_diary.repeat_on')}</span>
          <div class="seg-control multi" style="width:100%;--seg-count:7">
            {#each scheduleWeekdays as day, idx}
              <button class="seg-opt" type="button" aria-label={weekdayFull.format(day)}
                class:seg-active={$fastingScheduleDays?.includes(idx)}
                on:click={() => {
                  const cur = $fastingScheduleDays || [];
                  const next = cur.includes(idx) ? cur.filter(d => d !== idx) : [...cur, idx].sort((a,b)=>a-b);
                  fastingScheduleDays.set(next);
                }}>{weekdayShort.format(day)}</button>
            {/each}
          </div>
          <div class="setting-desc" style="margin:0">
            {$_('fasting.select_schedule_days')}
          </div>
        </div>
        <div class="setting-divider"></div>
        <div class="setting-row">
          <span class="setting-label">{$_('settings_diary.schedule_goal')}</span>
          <input class="input" type="text" inputmode="decimal" use:decimalInput
            style="width:90px;text-align:center"
            aria-label={$_('settings_diary.schedule_goal')}
            value={hoursFormat.format($fastingScheduleGoal)}
            on:change={saveFastingScheduleGoal} />
        </div>
      {/if}
    {/if}
  </div>

  <!-- Group: Meal Names — reorderable list of meal slots -->
  <p class="settings-group-heading">{$_('settings_diary.meal_names')}</p>
  <p class="settings-group-sub">{$_('ui_copy.routes_settings_diary.drag_to_reorder_order_sets_the_sequence')}</p>
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div class="card settings-card drag-list"
    on:pointermove={onMealDragMove}
    on:pointerup={onMealDragUp}
    on:pointercancel={onMealDragUp}>
    {#each meals as _m, i}
      {#if i > 0}<div class="setting-divider"></div>{/if}
      <div class="setting-row drag-row"
        class:dragging={mealDragFrom === i}
        class:drag-target={mealDragFrom !== null && mealDragFrom !== i && mealDragOver === i}
        style={mealDragFrom !== null
          ? mealDragFrom === i
            ? `transform:scale(1.04) translateY(${mealDragDelta}px);transition:box-shadow 200ms ease,opacity 200ms ease`
            : `transform:translateY(${dragShift(i,mealDragFrom,mealDragOver,mealRowHeights)}px)`
          : ''}>
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <span class="drag-handle material-symbols-rounded" on:pointerdown={e => onMealDragDown(e, i)}>drag_indicator</span>
        <span class="material-symbols-rounded" style="font-size:18px;color:var(--text-3);flex-shrink:0">{mealIcon(meals[i])}</span>
        <input class="input" style="flex:1;height:36px;min-width:0" placeholder={$_('settings_main_deep.meal_placeholder', { values: { n: i+1 } })} bind:value={meals[i]} on:blur={autoSaveMeals} />
        {#if meals.length > 1}
          <button class="btn-icon" style="width:32px;height:32px;color:var(--danger);flex-shrink:0"
            on:click={() => { meals = meals.filter((_,j) => j !== i); autoSaveMeals(); }} title={$_('ui_copy.routes_settings_diary.remove_meal')}>
            <span class="material-symbols-rounded" style="font-size:16px">remove</span>
          </button>
        {/if}
      </div>
    {/each}
    <div style="padding:8px 16px 14px">
      <button class="btn btn-secondary" style="height:36px;font-size:13px;width:100%;display:flex;align-items:center;justify-content:center;gap:4px"
        on:click={() => meals = [...meals.filter(m => m.trim()), '']}>
        <span class="material-symbols-rounded" style="font-size:16px">add</span> {$_('ui_copy.routes_settings_diary.add_meal')}
      </button>
    </div>
  </div>
</div>
