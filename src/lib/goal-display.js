import { normalizeDigits } from './decimal-input.js';
export { formatRegionalDate as goalDate } from './regional-format.js';

export function goalWeekdays(locale) {
  const formatter = new Intl.DateTimeFormat(locale || 'en', { weekday: 'short' });
  const days = Array.from({ length: 7 }, (_, index) => ({
    index,
    label: formatter.format(new Date(2024, 0, 7 + index, 12)),
  }));
  // Keep the stored Sunday-based indices when displaying Saturday first.
  return locale === 'fa' ? [days[6], ...days.slice(0, 6)] : days;
}

export function formatGoalInput(value, formatter) {
  if (value == null || value === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? formatter.format(number) : String(value);
}

// Empty fields are allowed. Invalid text must not erase or partially save a goal.
export function parseGoalInput(value) {
  const text = normalizeDigits(String(value ?? '').trim()).replace(/[,٫]/g, '.');
  if (!text) return null;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return NaN;
  const number = Number(text);
  return Number.isFinite(number) ? number : NaN;
}
