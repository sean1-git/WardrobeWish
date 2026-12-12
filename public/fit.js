// A manually reviewed body-chart snapshot, not a garment-measurement feed.
const HOLLISTER_SOURCE = 'https://www.hollisterco.com/shop/us/p/cotton-crew-icon-t-shirt-63212321?seq=05';
const HOLLISTER_BODY_CHART = {
  XXS: { chest: '28.5–31.5', arm: '31' },
  XS: { chest: '31.5–34.5', arm: '32' },
  S: { chest: '34.5–37.5', arm: '33' },
  M: { chest: '37.5–40.5', arm: '34' },
  L: { chest: '40.5–43.5', arm: '35' },
  XL: { chest: '43.5–46.5', arm: '36' },
  XXL: { chest: '46.5–49.5', arm: '36.5' },
  XXXL: { chest: '49.5–52.5', arm: '36.5' },
};

export function getRetailerSizeNote(value, size) {
  if (typeof value !== 'string') return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port
      || !['hollisterco.com', 'www.hollisterco.com'].includes(url.hostname)
      || !/^\/shop\/us\/p\/[a-z0-9-]+-63212321\/?$/.test(url.pathname)) return null;

  const selected = typeof size === 'string'
    ? /^(XXXL|XXL|XXS|XL|XS|S|M|L)(?:\s*(?:\/|\s)\s*(REGULAR|TALL))?$/.exec(size.trim().toUpperCase())
    : null;
  const label = selected?.[1] || '';
  const length = selected?.[2];
  const chart = Object.hasOwn(HOLLISTER_BODY_CHART, label) ? HOLLISTER_BODY_CHART[label] : null;
  const sizeNote = chart
    ? `Hollister's ${label} chart lists body chest ${chart.chest} in and body arm length ${chart.arm} in.`
    : 'Select a listed size to see its body-chart chest range.';
  const lengthNote = length === 'TALL'
    ? ' Tall selected. The guide gives generic +2 in length and +1 in sleeve adjustments; these do not establish this size’s garment dimensions.'
    : length === 'REGULAR' ? ' Regular selected.' : '';
  return {
    text: `Manually reviewed snapshot (black, seq 05). ${sizeNote} The size chart describes body measurements, not clothing dimensions.${lengthNote} Even with L / Regular selected, the garment section reports only size M body length: 27.50 in. Exact garment dimensions for other sizes are unavailable in this snapshot. This note does not fill in measurements.`,
    sourceUrl: HOLLISTER_SOURCE,
    checkedOn: '2026-12-09',
  };
}

const COMPARISONS = {
  chestCm: { label: 'Chest circumference', circumference: true },
  waistCm: { label: 'Waist circumference', circumference: true },
  hipsCm: { label: 'Hip circumference', circumference: true },
  shoulderCm: { label: 'Shoulder width', circumference: false },
  inseamCm: { label: 'Inseam', circumference: false },
};
const CATEGORY_FIELDS = {
  top: ['chestCm', 'shoulderCm'],
  bottom: ['waistCm', 'hipsCm', 'inseamCm'],
  outerwear: ['chestCm', 'waistCm', 'hipsCm', 'shoulderCm'],
  shoes: [],
};
const positiveNumber = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const format = value => String(Math.round(value * 100) / 100);

/** Compare supplied centimeter measurements only; size labels never imply dimensions. */
export function compareFit(model, garment, category) {
  const body = model?.measurements;
  const sizing = garment?.sizing;
  const size = typeof sizing?.size === 'string' ? sizing.size.trim().slice(0, 20) : '';
  const prefix = size ? `Size ${size} · ` : '';
  const fields = Object.hasOwn(CATEGORY_FIELDS, category) ? CATEGORY_FIELDS[category] : [];
  const lines = [];
  const smallerCircumferences = [];

  for (const key of fields) {
    if (!positiveNumber(body?.[key]) || !positiveNumber(sizing?.[key])) continue;
    const measurement = COMPARISONS[key];
    const delta = Math.round((sizing[key] - body[key]) * 100) / 100;
    lines.push(`${measurement.label}: garment ${format(sizing[key])} cm; body ${format(body[key])} cm; difference ${delta > 0 ? '+' : ''}${format(delta)} cm.`);
    if (measurement.circumference && delta < 0) smallerCircumferences.push(measurement.label.toLowerCase());
  }

  if (!lines.length) {
    return {
      title: `${prefix}More measurements needed`,
      lines: ['Not enough measurements to compare. Add matching body and garment measurements in centimeters.', 'A size label alone does not provide garment dimensions.'],
      warning: true,
    };
  }

  if (smallerCircumferences.length) {
    lines.push(`The entered garment ${smallerCircumferences.join(' and ')} is smaller than the corresponding body measurement. Fabric stretch and wearing allowance are unknown.`);
  }
  lines.push('These are numeric differences only. They do not establish fit; fabric stretch, garment construction, and wearing allowance are not accounted for.');
  return {
    title: `${prefix}Measurement comparison`,
    lines,
    warning: smallerCircumferences.length > 0,
  };
}
