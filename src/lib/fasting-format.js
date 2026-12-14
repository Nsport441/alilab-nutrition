import { parseDecimal, normalizeDigits } from './decimal-input.js';

export const FASTING_PRESETS = [14, 16, 18, 20, 23];

export function fastingPresetLabel(hours, locale, translate) {
  if (hours === 23) return translate('fasting.omad');
  const number = new Intl.NumberFormat(locale || 'en');
  return translate('fasting.preset_ratio', {
    values: { fasting: number.format(hours), eating: number.format(24 - hours) },
  });
}

export function parseFastingGoal(value) {
  const text = normalizeDigits(String(value ?? '').trim());
  if (!/^(?:\d+(?:[.,٫]\d*)?|[.,٫]\d+)$/.test(text)) return null;
  const hours = parseDecimal(text);
  if (hours < 0.1 || hours > 168) return null;
  return Math.round(hours * 10) / 10;
}

export function fastingDuration(totalMinutes, translate) {
  const duration = Math.max(0, totalMinutes);
  return translate('fasting_statistics.duration', {
    values: { hours: Math.floor(duration / 60), minutes: duration % 60 },
  });
}

export function fastingAgo(ms, locale, translate) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes <= 1) return translate('fasting.just_now');
  const formatter = new Intl.RelativeTimeFormat(locale || 'en', { numeric: 'auto' });
  if (minutes < 60) return formatter.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatter.format(-hours, 'hour');
  return formatter.format(-Math.floor(hours / 24), 'day');
}
