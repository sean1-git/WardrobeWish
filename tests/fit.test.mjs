import assert from 'node:assert/strict';
import test from 'node:test';
import { compareFit, getRetailerSizeNote } from '../public/fit.js';

const source = 'https://www.hollisterco.com/shop/us/p/cotton-crew-icon-t-shirt-63212321?seq=05';

test('the retailer note identifies body-chart inches and the separate size-M garment length', () => {
  const note = getRetailerSizeNote(source, ' l ');
  assert.equal(note.checkedOn, '2026-12-09');
  assert.equal(note.sourceUrl, source);
  assert.match(note.text, /Manually reviewed snapshot/);
  assert.match(note.text, /L chart lists body chest 40\.5–43\.5 in and body arm length 35 in/);
  assert.match(note.text, /only size M body length: 27\.50 in/);
  assert.match(note.text, /does not fill in measurements/);
  assert.deepEqual(Object.keys(note).sort(), ['checkedOn', 'sourceUrl', 'text']);
  const unknownSize = getRetailerSizeNote(source, 'Custom');
  assert.match(unknownSize.text, /Select a listed size/);
  assert.doesNotMatch(unknownSize.text, /40\.5–43\.5/);
});

test('recognized size labels retain Regular and Tall without inferring garment dimensions', () => {
  for (const size of ['L Regular', 'L / Regular', 'L/Regular', 'l regular']) {
    const note = getRetailerSizeNote(source, size);
    assert.match(note.text, /L chart lists body chest 40\.5–43\.5 in/);
    assert.match(note.text, /Regular selected/);
    assert.doesNotMatch(note.text, /9 Dec 2026/);
  }
  const tall = getRetailerSizeNote(source, 'L Tall');
  assert.match(tall.text, /L chart lists body chest 40\.5–43\.5 in/);
  assert.match(tall.text, /Tall selected/);
  assert.match(tall.text, /generic \+2 in length and \+1 in sleeve adjustments/);
  assert.match(tall.text, /do not establish this size’s garment dimensions/);
  for (const size of ['Larger', 'LRegular', 'LTall', 'L Tall Extra']) {
    assert.match(getRetailerSizeNote(source, size).text, /Select a listed size/);
  }
});

test('retailer notes never transfer to a different product, market, or lookalike host', () => {
  for (const url of [
    source.replace('63212321', '63160827'),
    source.replace('/shop/us/', '/shop/uk/'),
    source.replace('www.hollisterco.com', 'www.hollisterco.com.example.test'),
    source.replace('www.hollisterco.com', 'example.test'),
    source.replace('https:', 'http:'),
    source.replace('https://', 'https://person@'),
    source.replace('63212321?', '632123210?'),
    source.replace('63212321?', '63212321/other?'),
    '', null, undefined, {},
  ]) assert.equal(getRetailerSizeNote(url, 'L'), null);
  assert.equal(getRetailerSizeNote(source, '__proto__').text.includes('body chest'), false);
});

test('size-only, missing, and unmatched measurements do not produce a fit estimate', () => {
  const model = { measurements: { chestCm: 100 } };
  for (const garment of [undefined, { sizing: { size: 'L' } }, { sizing: { size: 'L', lengthCm: 70, sleeveCm: 24 } }]) {
    const result = compareFit(model, garment, 'top');
    assert.equal(result.warning, true);
    assert.match(result.lines.join(' '), /Not enough measurements/);
    assert.doesNotMatch(result.lines.join(' '), /difference [+-]?\d/);
    if (garment) assert.match(result.title, /Size L/);
  }
  assert.match(compareFit(null, null, 'top').lines[0], /Not enough measurements/);
  assert.match(compareFit(model, { sizing: { size: 'L', chestCm: 110 } }, 'shoes').lines[0], /Not enough measurements/);
  assert.match(compareFit(model, { sizing: { size: 'L', chestCm: 110 } }, '__proto__').lines[0], /Not enough measurements/);
});

test('smaller garment circumferences warn without predicting stretch or fit', () => {
  const model = { measurements: { chestCm: 100, shoulderCm: 45 } };
  const garment = { sizing: { size: 'L', chestCm: 96, shoulderCm: 47 } };
  const before = structuredClone({ model, garment });
  const result = compareFit(model, garment, 'top');
  assert.equal(result.warning, true);
  assert.match(result.lines[0], /garment 96 cm; body 100 cm; difference -4 cm/);
  assert.match(result.lines[1], /Shoulder width: garment 47 cm; body 45 cm; difference \+2 cm/);
  assert.match(result.lines.join(' '), /stretch and wearing allowance are unknown/);
  assert.deepEqual({ model, garment }, before);
});

test('bottom comparisons preserve centimeter differences without treating shorter inseams as circumference', () => {
  const result = compareFit(
    { measurements: { chestCm: 100, waistCm: 80, hipsCm: 100, inseamCm: 80 } },
    { sizing: { size: '32', chestCm: 70, waistCm: 84.5, hipsCm: 100, inseamCm: 76.2 } },
    'bottom',
  );
  assert.equal(result.warning, false);
  assert.match(result.lines[0], /difference \+4\.5 cm/);
  assert.match(result.lines[1], /difference 0 cm/);
  assert.match(result.lines[2], /difference -3\.8 cm/);
  assert.doesNotMatch(result.lines.join(' '), /Chest/);
  assert.match(result.lines.at(-1), /do not establish fit/);
});

test('comparison accepts only finite positive numeric centimeter inputs without unit coercion', () => {
  for (const value of ['40 in', '101.6', NaN, Infinity, -1, 0]) {
    const result = compareFit({ measurements: { chestCm: 100 } }, { sizing: { size: 'L', chestCm: value } }, 'top');
    assert.equal(result.warning, true);
    assert.match(result.lines[0], /Not enough measurements/);
  }
  const result = compareFit({ measurements: { chestCm: 100 } }, { sizing: { size: 'L', chestCm: 40 } }, 'top');
  assert.match(result.lines[0], /garment 40 cm; body 100 cm; difference -60 cm/);
  assert.equal(result.warning, true);
});
