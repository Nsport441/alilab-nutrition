import { Nutrition } from './nutrition.js';
import { formatClockTime, formatRegionalDate } from './regional-format.js';

const SLEEP_DURATIONS = new Set([
  'sleep_duration_min', 'sleep_deep_min', 'sleep_light_min', 'sleep_rem_min',
  'sleep_wake_min', 'sleep_sound_sleep_min',
]);

const RESILIENCE_BANDS = new Map([
  [3, { key: 'optimal', color: 'var(--accent)' }],
  [2, { key: 'balanced', color: '#f59e0b' }],
  [1, { key: 'low', color: '#ef4444' }],
]);

export function wellnessDisplay(locale, translate) {
  const language = locale || 'en';
  const decimal = new Intl.NumberFormat(language);
  const digits = [0, 1, 2].map(n => new Intl.NumberFormat(language, {
    minimumFractionDigits: n, maximumFractionDigits: n,
  }));
  const signed = new Intl.NumberFormat(language, {
    minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'always',
  });
  const twoDigits = new Intl.NumberFormat(language, { minimumIntegerDigits: 2, useGrouping: false });
  const percents = new Intl.NumberFormat(language, { style: 'percent' });
  const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });

  const number = (value, precision) => (digits[precision] || decimal).format(value);
  const textDigits = value => String(value).replace(/[0-9]/g, digit => number(Number(digit)));
  const unit = value => value
    ? translate(['wellness_display', 'units', value].join('.'), { default: value })
    : '';
  const date = (value, format) => formatRegionalDate(value, format, language);

  function duration(minutes) {
    if (minutes == null) return '—';
    const total = Math.max(0, Math.round(minutes));
    const hours = number(Math.floor(total / 60));
    const rest = number(total % 60);
    if (total < 60) return translate('wellness_display.duration_minutes', { values: { minutes: rest } });
    if (total % 60 === 0) return translate('wellness_display.duration_hours', { values: { hours } });
    return translate('wellness_display.duration_both', { values: { hours, minutes: rest } });
  }

  function stopwatch(ms) {
    const total = Math.max(0, Math.round((ms || 0) / 1000));
    const seconds = twoDigits.format(total % 60);
    const minutes = Math.floor(total / 60) % 60;
    return total < 3600
      ? `${number(minutes)}:${seconds}`
      : `${number(Math.floor(total / 3600))}:${twoDigits.format(minutes)}:${seconds}`;
  }

  function distance(km, preference) {
    return preference === 'mi'
      ? { value: number(km * 0.621371, 2), unit: 'mi' }
      : { value: number(km, 2), unit: 'km' };
  }

  function weight(kg, preference) {
    return preference === 'lb'
      ? { value: number(kg * 2.20462, 1), unit: 'lbs' }
      : { value: number(kg, 1), unit: 'kg' };
  }

  function metric(definition, raw, units, cardioRange) {
    if (raw == null) return null;
    const { id, digits: precision, unit: symbol } = definition;
    if (id === 'distance_km') return distance(raw, units.distance);
    if (id.endsWith('_kg')) return weight(raw, units.weight);
    if (SLEEP_DURATIONS.has(id)) return { value: duration(raw), unit: '' };
    if (id === 'calories_out' || id === 'basal_metabolic_rate') {
      const energy = Nutrition.displayEnergy(raw, units.energy);
      const suffix = id === 'basal_metabolic_rate'
        ? translate('wellness_display.per_day', { values: { unit: energy.unit } })
        : energy.unit;
      return { value: number(energy.value), unit: suffix };
    }
    if (id === 'skin_temp_variation') {
      const celsius = units.temperature === 'C';
      return { value: signed.format(celsius ? raw : raw * 9 / 5), unit: celsius ? '°C' : '°F' };
    }
    if (id === 'vo2_max' && cardioRange) return { value: textDigits(cardioRange), unit: '' };
    if (id === 'ecg_afib') return {
      value: translate(raw === 1 ? 'wellness_display.afib_detected' : 'wellness_display.afib_not_detected'), unit: '',
    };
    return { value: number(raw, precision), unit: unit(symbol) };
  }

  function syncTime(ms, now, format) {
    if (!ms) return '';
    const seconds = Math.max(0, Math.floor((now - ms) / 1000));
    if (seconds < 30) return translate('wellness_display.just_now');
    if (seconds < 60) return relative.format(-seconds, 'second');
    if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), 'minute');
    if (seconds < 86400) return relative.format(-Math.floor(seconds / 3600), 'hour');
    if (seconds < 604800) return relative.format(-Math.floor(seconds / 86400), 'day');
    return date(ms, format);
  }

  function readiness(reading) {
    if (!reading || reading.calibrating || !Number.isFinite(reading.score)) return null;
    const { score } = reading;
    const band = score >= 80 ? 'optimal' : score >= 65 ? 'good' : score >= 50 ? 'fair' : score >= 35 ? 'low' : 'poor';
    const label = translate(['wellness_display', 'readiness', 'bands', band].join('.'));
    const lead = translate(['wellness_display', 'readiness', 'leads', band].join('.'));
    const penalty = (reading.activity_penalty || 0) + (reading.interaction_penalty || 0);
    const summary = { band, label, lead, driver: null, penalty: penalty > 0 ? number(-penalty) : '—' };

    if (penalty >= 8) {
      summary.driver = translate('wellness_display.readiness.combined_penalty', { values: { penalty: number(penalty) } });
      return summary;
    }
    const components = [
      { name: 'hrv', score: reading.hrv_score, current: reading.hrv_today, baseline: reading.hrv_baseline },
      { name: 'resting_hr', score: reading.rhr_score, current: reading.rhr_today, baseline: reading.rhr_baseline },
      { name: 'sleep', score: reading.sleep_score_used },
    ];
    if (!components.every(component => Number.isFinite(component.score))) return summary;
    // Keep the existing tie order: HRV, resting heart rate, then sleep.
    const lowest = components.reduce((first, next) => next.score < first.score ? next : first);
    if (lowest.score < 65) {
      if (lowest.name === 'sleep') {
        summary.driver = translate('wellness_display.readiness.sleep_score', { values: { score: number(lowest.score) } });
      } else if (Number.isFinite(lowest.current) && Number.isFinite(lowest.baseline)) {
        const key = ['wellness_display', 'readiness', lowest.name].join('.');
        summary.driver = translate(key, { values: { current: number(lowest.current), baseline: number(lowest.baseline) } });
      }
    } else {
      summary.driver = translate('wellness_display.readiness.no_low_component');
    }
    return summary;
  }

  function resilience(category) {
    const band = RESILIENCE_BANDS.get(category);
    if (!band) return null;
    const key = ['wellness_display', 'resilience', band.key].join('.');
    return {
      color: band.color,
      label: translate(key + '.label'),
      description: translate(key + '.description'),
    };
  }

  return {
    number, textDigits, date, duration, stopwatch, distance, weight, metric, syncTime, readiness, resilience,
    percent: value => percents.format(value),
    clock: (value, format) => formatClockTime(new Date(value), format, language),
    label: id => translate(['wellness_display', 'metrics', id, 'label'].join('.')),
    description: id => translate(['wellness_display', 'metrics', id, 'description'].join('.')),
  };
}
