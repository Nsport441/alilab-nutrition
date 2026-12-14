import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { format, locale, waitLocale } from 'svelte-i18n';
import { get } from 'svelte/store';
import { calendarParts, formatClockTime, formatDateInput, formatDiaryDate, formatRelativeClock, mealLabel, monthStart, parseDateInput, quickCaloriesLabel } from '../src/lib/regional-format.js';
import { fastingAgo, fastingDuration, fastingPresetLabel, parseFastingGoal } from '../src/lib/fasting-format.js';
import { formatGoalInput, goalDate, goalWeekdays, parseGoalInput } from '../src/lib/goal-display.js';
import { wellnessDisplay } from '../src/lib/wellness-format.js';
import { statisticsCalendarRange, statisticsCsv, statisticsMetricLabel, statisticsTimelineMonths } from '../src/lib/statistics-format.js';
import { parseDecimal } from '../src/lib/decimal-input.js';
import { coversFolded, foldText } from '../src/lib/search-text.js';
import { foldText as foldServerText } from '../server/lib/search-text.js';
import { ntfyTitleHeader } from '../src/lib/ntfy-title.js';
import { initI18n, pickInitialLocale } from '../src/i18n/index.js';

const dictionary = code => JSON.parse(readFileSync(new URL('../src/i18n/' + code + '.json', import.meta.url), 'utf8'));
const keys = (dict, prefix = '') => Object.entries(dict).flatMap(([key, value]) =>
  typeof value === 'string' ? [prefix + key] : keys(value, prefix + key + '.')).sort();

test('Persian covers all English translation keys', () => {
  assert.deepEqual(keys(dictionary('fa')), keys(dictionary('en')));
});

test('locale detection handles a native shell without navigator and recognizes Persian browser variants', () => {
  const original = globalThis.window;
  try {
    globalThis.window = {};
    assert.equal(pickInitialLocale(), 'en');
    globalThis.window.navigator = { languages: ['fa-IR'] };
    assert.equal(pickInitialLocale(), 'fa');
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

test('notification messages switch app language and format numbers with that language', async () => {
  initI18n('en');
  await waitLocale();
  const values = { steps: 2375, remaining: 3625 };
  assert.match(get(format)('notification_messages.steps_progress.body', { values }), /2,375.*3,625/);

  locale.set('fa');
  await waitLocale('fa');
  const translate = get(format);
  assert.match(translate('notification_messages.steps_progress.body', { values }), /۲٬۳۷۵.*۳٬۶۲۵/);
  assert.match(translate('notification_messages.fasting.body', { values: { hours: 16.5 } }), /۱۶٫۵/);
  assert.equal(translate('notification_messages.sync.body', { values: { hasDetail: 'no' } }), 'همگام‌سازی با سرور انجام نشد.');
  assert.match(translate('notification_messages.sync.body', { values: { hasDetail: 'yes', detail: 'HTTP 503' } }), /جزئیات: HTTP 503/);
});

test('ntfy titles keep Persian text and emoji in valid ASCII header words', () => {
  const ascii = 'AliLab Nutrition';
  assert.equal(ntfyTitleHeader(ascii), ascii);

  const original = '🎯 به‌روزرسانی تازهٔ تغذیهٔ علی‌لب برای نصب آماده است';
  const encoded = ntfyTitleHeader(original);
  // A real HTTP header implementation must accept the encoded title.
  const headers = new Headers({ Title: encoded });
  const words = headers.get('Title').split(' ');
  assert.ok(words.length > 1);
  const decoded = words.map(word => {
    assert.ok(word.length <= 75);
    assert.match(word, /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
    return Buffer.from(word.slice(10, -2), 'base64').toString('utf8');
  }).join('');
  assert.equal(decoded, original);
});

test('Persian decimal inputs preserve numeric values', () => {
  assert.equal(parseDecimal(' ۱۳٫۷۵ '), 13.75);
  assert.equal(parseDecimal('−٢,٥'), -2.5);
  assert.equal(parseDecimal('2.5'), 2.5);
});

test('goal fields round-trip numbers in both languages and reject partial numbers', () => {
  const formatter = new Intl.NumberFormat('fa', { useGrouping: false, maximumSignificantDigits: 17 });
  assert.equal(formatGoalInput(1600.75, formatter), '۱۶۰۰٫۷۵');
  assert.equal(parseGoalInput(formatGoalInput(1600.75, formatter)), 1600.75);
  assert.equal(parseGoalInput('١٦٠٠,٧٥'), 1600.75);
  assert.equal(parseGoalInput('1600.75'), 1600.75);
  assert.equal(parseGoalInput('۰'), 0);
  assert.equal(parseGoalInput(' '), null);
  assert.ok(Number.isNaN(parseGoalInput('۱۶۰۰ kcal')));
  assert.ok(Number.isNaN(parseGoalInput('۱٫۲٫۳')));
});

test('goal weekdays keep storage indices when the display starts on Saturday', () => {
  const fa = goalWeekdays('fa');
  assert.deepEqual(fa.map(day => day.index), [6, 0, 1, 2, 3, 4, 5]);
  assert.match(fa[0].label, /شنبه/);
  assert.deepEqual(goalWeekdays('en').map(day => day.index), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(goalWeekdays('en')[0].label, 'Sun');
  assert.match(goalDate('2025-03-21', 'persian', 'fa'), /فروردین.*۱۴۰۴/);
  assert.equal(goalDate('2025-03-21', 'US', 'fa'), '۰۳/۲۱/۲۰۲۵');
  assert.equal(goalDate('2025-03-21', 'US', 'en'), '03/21/2025');
});

test('the goals search matches the translated label and the original English term', () => {
  const source = readFileSync(new URL('../src/routes/Goals.svelte', import.meta.url), 'utf8');
  const find = source.match(/function filterFields\(fields, query, translate\) \{[\s\S]*?\r?\n {2}\}/)?.[0];
  assert.ok(find);
  const filter = new Function('coversFolded', 'goalLabel', `${find}; return filterFields;`)(
    coversFolded, (stat, translate) => translate(stat.id),
  );
  const fields = [{ id: 'proteins', label: 'Protein' }, { id: 'iron', label: 'Iron' }];
  const translate = id => dictionary('fa').nutrient_labels[id];
  assert.deepEqual(filter(fields, 'پروتئین', translate), [fields[0]]);
  assert.deepEqual(filter(fields, 'protein', translate), [fields[0]]);
  assert.deepEqual(filter(fields, 'آهن', translate), [fields[1]]);
});

test('every Wellness card has a bilingual label and description', () => {
  const source = readFileSync(new URL('../src/routes/Wellness.svelte', import.meta.url), 'utf8');
  const english = dictionary('en').wellness_display.metrics;
  const persian = dictionary('fa').wellness_display.metrics;
  const ids = [];
  for (const name of ['ALL_METRICS', 'BODY_METRICS', 'BODY_SCORE_METRICS', 'GARMIN_METRICS']) {
    const definitions = source.match(new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\r?\\n  \\];'))?.[1];
    assert.ok(definitions, name);
    ids.push(...Array.from(definitions.matchAll(/id: '([^']+)'/g), m => m[1]));
  }
  assert.deepEqual(Object.keys(persian).sort(), ids.sort());
  for (const id of ids) {
    assert.ok(english[id].label && english[id].description, id);
    assert.match(persian[id].label + persian[id].description, /\p{Script=Arabic}/u, id);
  }
});

test('Wellness formatting localizes readings and keeps unit conversions and dates consistent', async () => {
  locale.set('fa');
  await waitLocale('fa');
  const fa = wellnessDisplay('fa', get(format));
  const units = { weight: 'kg', energy: 'kcal', distance: 'mi', temperature: 'C' };
  assert.deepEqual(fa.metric({ id: 'steps', unit: 'steps', digits: 0 }, 12345, units), { value: '۱۲٬۳۴۵', unit: 'قدم' });
  assert.deepEqual(fa.metric({ id: 'weight_kg' }, 73.54, units), { value: '۷۳٫۵', unit: 'kg' });
  assert.deepEqual(fa.metric({ id: 'distance_km' }, 10, units), { value: '۶٫۲۱', unit: 'mi' });
  assert.deepEqual(fa.metric({ id: 'spo2_avg', unit: '%', digits: 1 }, 97.5, units), { value: '۹۷٫۵', unit: '٪' });
  assert.deepEqual(fa.metric({ id: 'sleep_duration_min' }, 479.8, units), { value: '۸ ساعت', unit: '' });
  assert.deepEqual(fa.metric({ id: 'vo2_max' }, 40, units, '39–43'), { value: '۳۹–۴۳', unit: '' });
  assert.equal(fa.stopwatch(4507000), '۱:۱۵:۰۷');
  assert.equal(fa.syncTime(1000, 241000, 'persian'), '۴ دقیقه پیش');
  assert.match(fa.date('2025-03-21', 'persian'), /فروردین.*۱۴۰۴/);
  assert.equal(fa.clock(new Date(2025, 2, 21, 19, 7), '24h'), '۱۹:۰۷');
  assert.equal(fa.metric({ id: 'steps' }, null, units), null);

  locale.set('en');
  await waitLocale('en');
  const en = wellnessDisplay('en', get(format));
  assert.deepEqual(en.metric({ id: 'distance_km' }, 10, units), { value: '6.21', unit: 'mi' });
  assert.equal(en.stopwatch(4507000), '1:15:07');
  assert.equal(en.date('2025-03-21', 'ISO'), '2025-03-21');
});

test('readiness and resilience keep the same categories in both languages', async () => {
  const thresholds = [
    [80, 'optimal'], [79, 'good'], [65, 'good'], [64, 'fair'], [50, 'fair'],
    [49, 'low'], [35, 'low'], [34, 'poor'],
  ];
  const categories = [[3, 'optimal', 'var(--accent)'], [2, 'balanced', '#f59e0b'], [1, 'low', '#ef4444']];

  for (const language of ['en', 'fa']) {
    locale.set(language);
    await waitLocale(language);
    const display = wellnessDisplay(language, get(format));
    const labels = dictionary(language).wellness_display;
    for (const [score, band] of thresholds) {
      assert.deepEqual(display.readiness({ score }), {
        band, label: labels.readiness.bands[band], lead: labels.readiness.leads[band], driver: null, penalty: '—',
      });
    }
    for (const [code, band, color] of categories) {
      assert.deepEqual(display.resilience(code), { color, ...labels.resilience[band] });
    }
    assert.equal(display.readiness({ score: 80, calibrating: true }), null);
    assert.equal(display.readiness({ score: NaN }), null);
    assert.equal(display.readiness(null), null);
    assert.equal(display.resilience(0), null);
  }
});

test('readiness explains the selected driver and localizes its numbers', async () => {
  const reading = {
    score: 74, hrv_score: 45, hrv_today: 36.5, hrv_baseline: 47,
    rhr_score: 45, rhr_today: 60, rhr_baseline: 55, sleep_score_used: 80,
  };
  locale.set('fa');
  await waitLocale('fa');
  const fa = wellnessDisplay('fa', get(format));
  assert.match(fa.readiness(reading).driver, /تغییرپذیری ضربان قلب.*۳۶٫۵.*۴۷/);
  assert.match(fa.readiness({ ...reading, rhr_score: 44 }).driver, /در استراحت.*۶۰.*۵۵/);
  assert.match(fa.readiness({ ...reading, sleep_score_used: 40 }).driver, /خواب.*۴۰ از ۱۰۰/);
  const penalized = fa.readiness({ ...reading, activity_penalty: 6, interaction_penalty: 2 });
  assert.match(penalized.driver, /فعالیت و شاخص‌های ضربان قلب.*۸.*کم کرده/);
  assert.match(penalized.penalty, /[−-]۸/);
  assert.equal(fa.readiness({ ...reading, activity_penalty: 7 }).driver, fa.readiness(reading).driver);
  assert.equal(fa.readiness({ ...reading, hrv_today: null }).driver, null);

  locale.set('en');
  await waitLocale('en');
  const en = wellnessDisplay('en', get(format));
  assert.match(en.readiness(reading).driver, /variability.*36\.5 ms.*47 ms/);
  assert.match(en.readiness({ ...reading, hrv_score: 65, rhr_score: 66 }).driver, /at least 65 out of 100/);
});

test('sleep insight messages use complete sentences with locale-specific night counts', async () => {
  locale.set('fa');
  await waitLocale('fa');
  const fa = get(format);
  const display = wellnessDisplay('fa', fa);
  const values = { count: 7, goal: display.duration(480), debt: display.duration(60) };
  assert.match(fa('wellness_display.sleep_debt_summary', { values }), /۷ شب.*۸ ساعت.*۱ ساعت/);
  assert.equal(fa('wellness_display.sleep_range_days', { values: { count: 14 } }), '۱۴ روز');
  assert.equal(fa('wellness_display.sleep_profile_progress', { values: { current: '۲', required: '۵' } }), '۲ شب از ۵ شب ثبت شده است');

  locale.set('en');
  await waitLocale('en');
  const en = get(format);
  assert.equal(en('wellness_display.sleep_recent_nights', { values: { count: 1 } }), 'Last 1 recorded night');
  assert.equal(en('wellness_display.sleep_recent_nights', { values: { count: 7 } }), 'Last 7 recorded nights');
});

test('fasting goals accept Persian and English decimals and validate the whole field', () => {
  assert.equal(parseFastingGoal('۱۶٫۵'), 16.5);
  assert.equal(parseFastingGoal('١٦,٥'), 16.5);
  assert.equal(parseFastingGoal('16.56'), 16.6);
  assert.equal(parseFastingGoal('۱۶۸'), 168);
  assert.equal(parseFastingGoal('۱۶ ساعت'), null);
  assert.equal(parseFastingGoal('۱۶۸٫۱'), null);
  assert.equal(parseFastingGoal('۰'), null);
  assert.equal(parseFastingGoal(''), null);
});

test('fasting clocks honor the selected language, calendar and hourly format', async () => {
  const today = new Date(2025, 2, 20, 21, 7);
  const tomorrow = new Date(2025, 2, 21, 5, 7);
  const twoDaysLater = new Date(2025, 2, 22, 21, 7);
  locale.set('fa');
  await waitLocale('fa');
  const fa = get(format);
  assert.equal(formatClockTime(today, '24h', 'fa'), '۲۱:۰۷');
  assert.equal(formatClockTime(new Date(2025, 2, 20, 0, 7), '24h', 'fa'), '۰۰:۰۷');
  assert.match(formatRelativeClock(tomorrow, today, 'persian', '24h', 'fa', fa), /فردا.*۰۵:۰۷/);
  assert.match(formatRelativeClock(twoDaysLater, today, 'persian', '24h', 'fa', fa), /۲.*فروردین.*۱۴۰۴.*۲۱:۰۷/);
  assert.match(formatRelativeClock(twoDaysLater, today, 'ISO', '24h', 'fa', fa), /۲۰۲۵-۰۳-۲۲.*۲۱:۰۷/);
  assert.match(fastingDuration(977, fa), /۱۶.*۱۷/);
  assert.match(fastingAgo(3 * 3600000, 'fa', fa), /۳.*ساعت/);
  assert.equal(fastingAgo(0, 'fa', fa), 'همین حالا');
  assert.equal(fastingPresetLabel(16, 'fa', fa), '۱۶:۸');

  locale.set('en');
  await waitLocale('en');
  const en = get(format);
  assert.match(formatRelativeClock(tomorrow, today, 'natural', '12h', 'en', en), /Tomorrow at 5:07\s*AM/);
  assert.equal(fastingPresetLabel(16, 'en', en), '16:8');
});

test('Persian search handles Arabic letter variants, half-spaces, and digits', () => {
  const stored = 'كبابِ ديگی نیم‌پرس ۲۵۰';
  assert.ok(coversFolded(stored, 'کباب دیگی نیم پرس 250'));
  assert.equal(foldText(stored), foldServerText(stored));
});

test('the Persian picker maps leap dates back to Gregorian storage dates', () => {
  const lastMonth = monthStart(1403, 11, 'persian');
  const nextYear = monthStart(1403, 12, 'persian');
  assert.deepEqual([lastMonth.getFullYear(), lastMonth.getMonth(), lastMonth.getDate()], [2025, 1, 19]);
  assert.deepEqual([nextYear.getFullYear(), nextYear.getMonth(), nextYear.getDate()], [2025, 2, 21]);
  assert.deepEqual(calendarParts(new Date(2025, 2, 20, 12), 'persian'), { year: 1403, month: 11, day: 30 });
  assert.match(formatDiaryDate('2025-03-21', 'persian', 'fa'), /فروردین.*۱۴۰۴/);
  assert.equal(formatDiaryDate('2025-03-21', 'ISO', 'fa'), '2025-03-21');
});

test('only standard meal labels are localized in the diary', () => {
  const persian = dictionary('fa');
  const translate = key => key.split('.').reduce((node, part) => node[part], persian);
  assert.equal(mealLabel('Breakfast', translate), 'صبحانه');
  assert.equal(mealLabel('ناهار دانشگاه', translate), 'ناهار دانشگاه');
});

test('quick calorie labels and workout counts change language while custom names are preserved', async () => {
  locale.set('fa');
  await waitLocale('fa');
  const fa = get(format);
  assert.equal(quickCaloriesLabel('Quick Calories', fa), 'ثبت سریع کالری');
  assert.equal(quickCaloriesLabel('میان‌وعدهٔ خانه', fa), 'میان‌وعدهٔ خانه');
  assert.equal(fa('diary.quick_calories.entry_count', { values: { count: 2 } }), '۲ ثبت سریع کالری');
  assert.equal(fa('wellness_display.workout_sessions', { values: { count: 2 } }), '۲ جلسه');
  assert.match(fa('foods.hidden_by_source_filter', { values: { source: 'OFF', count: 2 } }), /OFF.*۲ نتیجه/);

  locale.set('en');
  await waitLocale('en');
  const en = get(format);
  assert.equal(quickCaloriesLabel('', en), 'Quick Calories');
  assert.equal(quickCaloriesLabel('میان‌وعدهٔ خانه', en), 'میان‌وعدهٔ خانه');
  assert.equal(en('wellness_display.workout_sessions', { values: { count: 1 } }), '1 session');
  assert.equal(en('wellness_display.workout_sessions', { values: { count: 2 } }), '2 sessions');
});

test('typed Persian dates use the same calendar as the picker', () => {
  assert.equal(formatDateInput('2025-03-20', 'persian', 'fa'), '۱۴۰۳-۱۲-۳۰');
  assert.equal(parseDateInput('۱۴۰۳/۱۲/۳۰', 'persian'), '2025-03-20');
  assert.equal(parseDateInput('١٤٠٤-١-١', 'persian'), '2025-03-21');
  assert.equal(parseDateInput('۱۴۰۴-۱۲-۳۰', 'persian'), null);
  assert.equal(parseDateInput('۱۴۰۵-۰۷-۳۱', 'persian'), null);
  assert.equal(parseDateInput('۲۰۲۶-۰۲-۳۰', 'natural'), null);
  assert.equal(parseDateInput('۳۰/۰۵/۲۰۲۶', 'EU'), '2026-05-30');
  assert.equal(parseDateInput('05/30/2026', 'US'), '2026-05-30');
  assert.equal(parseDateInput(' ', 'persian'), '');
});

test('Statistics range shortcuts use Persian month and year boundaries', () => {
  const now = new Date(2025, 2, 21, 12);
  assert.deepEqual(statisticsCalendarRange(now, 'last_month', 'persian'), { start: '2025-02-19', end: '2025-03-20' });
  assert.deepEqual(statisticsCalendarRange(now, 'this_month', 'persian'), { start: '2025-03-21', end: '2025-03-21' });
  assert.deepEqual(statisticsCalendarRange(now, 'ytd', 'persian'), { start: '2025-03-21', end: '2025-03-21' });
  assert.deepEqual(statisticsCalendarRange(new Date(2025, 2, 31, 12), 'last_month', 'gregory'), { start: '2025-02-01', end: '2025-02-28' });
});

test('Statistics groups dates by their month in the selected calendar', () => {
  const data = [{ date: '2025-03-19', val: 1 }, { date: '2025-03-20', val: 2 },
    { date: '2025-03-21', val: 3 }, { date: '2025-03-22', val: null }];
  const groups = statisticsTimelineMonths(data, 'fa', 'persian');
  assert.deepEqual(groups.map(g => g.key), ['2025-03-21', '2025-02-19']);
  assert.match(groups[0].label, /فروردین/);
  assert.match(groups[0].label, /۱۴۰۴/);
  assert.match(groups[1].label, /اسفند/);
  assert.match(groups[1].label, /۱۴۰۳/);
  assert.deepEqual(groups[1].entries.map(row => row.val), [2, 1]);
  assert.equal(statisticsTimelineMonths(data, 'en', 'gregory').length, 1);
});

test('Statistics translates visible metric labels and preserves CSV dates and values', () => {
  const fa = dictionary('fa');
  const translate = key => key.split('.').reduce((node, part) => node[part], fa);
  assert.equal(statisticsMetricLabel('proteins', 'Protein', translate), 'پروتئین');
  assert.equal(statisticsMetricLabel('waist', 'Waist', translate), 'دور کمر');
  assert.equal(statisticsMetricLabel('wl_sleep', 'Sleep', translate), 'خواب');
  const rows = [{ date: '2025-03-21', val: 13.75 }, { date: '2025-03-22', val: null }];
  assert.equal(statisticsCsv(rows, 'en'), 'Date,Value\n2025-03-21,13.75');
  assert.equal(statisticsCsv(rows, 'fa'), '\uFEFFتاریخ,مقدار\n2025-03-21,13.75');
});
