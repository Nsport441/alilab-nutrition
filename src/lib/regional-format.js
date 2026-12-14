import { normalizeDigits } from './decimal-input.js';

const DEFAULT_MEAL_KEYS = new Map([
  ['Breakfast', 'regional_display.breakfast'],
  ['Lunch', 'regional_display.lunch'],
  ['Dinner', 'regional_display.dinner'],
  ['Snacks', 'regional_display.snacks'],
]);

export function mealLabel(name, translate) {
  const key = DEFAULT_MEAL_KEYS.get(name);
  return key ? translate(key) : name;
}

export function quickCaloriesLabel(name, translate) {
  return !name || name === 'Quick Calories' ? translate('diary.quick_calories.default_name') : name;
}

export function formatDiaryDate(iso, format, locale) {
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  if (format === 'US') return [month, day, year].join('/');
  if (format === 'EU') return [day, month, year].join('/');
  if (format === 'natural' || format === 'persian') {
    const date = new Date(iso + 'T12:00:00');
    return date.toLocaleDateString(locale || 'en', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      calendar: format === 'persian' ? 'persian' : 'gregory',
    });
  }
  return iso;
}

export function formatRegionalDate(value, format, locale) {
  if (!value) return '';
  let day = value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    day = datePartsText(date.getFullYear(), date.getMonth() + 1, date.getDate(), 'ISO');
  }
  return format === 'natural' || format === 'persian'
    ? formatDiaryDate(day, format, locale)
    : formatDateInput(day, format, locale);
}

const persianDateParts = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

export function calendarParts(date, calendar) {
  if (calendar !== 'persian') {
    return { year: date.getFullYear(), month: date.getMonth(), day: date.getDate() };
  }
  const parts = Object.fromEntries(persianDateParts.formatToParts(date).map(({ type, value }) => [type, value]));
  return { year: Number(parts.year), month: Number(parts.month) - 1, day: Number(parts.day) };
}

export function monthStart(year, month, calendar) {
  // Pass month 12 to get the first day of the next year.
  year += Math.floor(month / 12);
  month = (month % 12 + 12) % 12;
  if (calendar !== 'persian') return new Date(year, month, 1, 12);

  // Farvardin 1 falls around March 20. Match the calendar implemented
  // by Intl so display and selection agree, including leap years.
  const offset = Math.min(month, 6) * 31 + Math.max(month - 6, 0) * 30;
  for (let day = 18; day <= 23; day++) {
    const start = new Date(year + 621, 2, day, 12);
    const parts = calendarParts(start, 'persian');
    if (parts.year === year && parts.month === 0 && parts.day === 1) return addLocalDays(start, offset);
  }
  return new Date(NaN);
}

export function addLocalDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function formatClockTime(date, format, locale) {
  const is24 = format === '24h';
  return date.toLocaleTimeString(locale || 'en', {
    hour: is24 ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: is24 ? 'h23' : 'h12',
  });
}

export function formatRelativeClock(date, today, dateFormat, timeFormat, locale, translate) {
  if (!date || !Number.isFinite(date.getTime())) return '';
  const dayKey = d => datePartsText(d.getFullYear(), d.getMonth() + 1, d.getDate(), 'ISO');
  const day = dayKey(date);
  const time = formatClockTime(date, timeFormat, locale);
  if (day === dayKey(today)) return time;
  if (day === dayKey(addLocalDays(today, -1))) return translate('fasting.yesterday_at', { values: { time } });
  if (day === dayKey(addLocalDays(today, 1))) return translate('fasting.tomorrow_at', { values: { time } });
  const text = dateFormat === 'persian' || dateFormat === 'natural'
    ? formatDiaryDate(day, dateFormat, locale)
    : formatDateInput(day, dateFormat, locale);
  return translate('fasting.date_at', { values: { date: text, time } });
}

export function nutrientLabel(nutrient, translate) {
  return translate('nutrient_labels.' + nutrient.id, { default: nutrient.label });
}

function datePartsText(year, month, day, format) {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  if (format === 'US') return [m, d, y].join('/');
  if (format === 'EU') return [d, m, y].join('/');
  return [y, m, d].join('-');
}

export function formatDateInput(iso, format, locale) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const date = new Date(iso + 'T12:00:00');
  if (!Number.isFinite(date.getTime())) return '';
  const { year, month, day } = calendarParts(date, format === 'persian' ? 'persian' : 'gregory');
  const text = datePartsText(year, month + 1, day, format);
  return locale === 'fa' ? text.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]) : text;
}

/** Return the Gregorian date used by the diary and API, or null for invalid input. */
export function parseDateInput(input, format) {
  const text = normalizeDigits(input.trim());
  if (!text) return '';
  const yearFirst = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  const yearLast = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  let year, month, day;
  if (yearFirst) {
    [, year, month, day] = yearFirst.map(Number);
  } else if (yearLast && format !== 'persian') {
    const [, first, second, last] = yearLast.map(Number);
    year = last;
    [month, day] = format === 'EU' ? [second, first] : [first, second];
  } else {
    return null;
  }
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (format === 'persian') {
    if (year > 9378) return null;
    const date = addLocalDays(monthStart(year, month - 1, 'persian'), day - 1);
    if (!Number.isFinite(date.getTime())) return null;
    const actual = calendarParts(date, 'persian');
    if (actual.year !== year || actual.month !== month - 1 || actual.day !== day) return null;
    const gregorianYear = date.getFullYear();
    return gregorianYear <= 9999 ? datePartsText(gregorianYear, date.getMonth() + 1, date.getDate(), 'ISO') : null;
  }
  const iso = datePartsText(year, month, day, 'ISO');
  const date = new Date(iso + 'T12:00:00');
  return date.getMonth() === month - 1 && date.getDate() === day ? iso : null;
}
