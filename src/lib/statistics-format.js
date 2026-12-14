import { addLocalDays, calendarParts, monthStart, nutrientLabel } from './regional-format.js';

const BODY_KEYS = new Set(['weight', 'neck', 'waist', 'hips', 'chest', 'thighs', 'biceps', 'calves', 'body_fat', 'body_water']);

export function statisticsMetricLabel(key, label, translate) {
  if (BODY_KEYS.has(key)) return translate('goal_metric_labels.' + key);
  if (key === 'water') return translate('settings.water.section');
  if (key?.startsWith('wl_')) return translate('statistics_display.metrics.' + key);
  return nutrientLabel({ id: key, label }, translate);
}

// Open date ranges and group time-series rows by calendar month using local
// calendar dates, independent of the underlying UTC offset.
function iso(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function statisticsCalendarRange(today, range, calendar) {
  const { year, month } = calendarParts(today, calendar);
  if (range === 'last_month') {
    return {
      start: iso(monthStart(year, month - 1, calendar)),
      end: iso(addLocalDays(monthStart(year, month, calendar), -1)),
    };
  }
  return {
    start: iso(monthStart(year, range === 'ytd' ? 0 : month, calendar)),
    end: iso(today),
  };
}

export function statisticsTimelineMonths(rows, locale, calendar) {
  const groups = new Map();
  const monthLabel = new Intl.DateTimeFormat(locale || 'en', { calendar, month: 'long', year: 'numeric' });
  for (const row of rows) {
    if (!Number.isFinite(row.val)) continue;
    const { year, month } = calendarParts(new Date(row.date + 'T12:00:00'), calendar);
    const start = monthStart(year, month, calendar);
    const key = iso(start);
    if (!groups.has(key)) groups.set(key, { key, label: monthLabel.format(start), entries: [] });
    groups.get(key).entries.push(row);
  }
  return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key))
    .map(group => ({ ...group, count: group.entries.length, entries: group.entries.reverse() }));
}

export function statisticsCsv(rows, locale) {
  const header = locale === 'fa' ? '\uFEFFتاریخ,مقدار' : 'Date,Value';
  return [header, ...rows.filter(row => Number.isFinite(row.val)).map(row => row.date + ',' + row.val)].join('\n');
}
