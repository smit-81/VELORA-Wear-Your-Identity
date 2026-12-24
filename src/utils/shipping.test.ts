import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CURRENCIES } from './currency.ts';
import {
  getAvailableDeliveryMethods,
  getCountryByCurrency,
  getCountryConfig,
  getDeliveryEta,
  isSupportedCountry,
  normalizePostalCodeForStorage,
  SHIPPING_COUNTRIES,
  validatePostalCode,
} from './shipping.ts';

test('SHIPPING_COUNTRIES covers India and every supported Dollar currency', () => {
  const coveredCurrencies = new Set(SHIPPING_COUNTRIES.map((c) => c.currency));
  for (const currency of CURRENCIES) {
    assert.ok(
      coveredCurrencies.has(currency.code),
      `Missing shipping country mapping for currency ${currency.code}`,
    );
  }
  assert.equal(getCountryByCurrency('USD').name, 'United States');
  assert.equal(getCountryByCurrency('CAD').name, 'Canada');
  assert.equal(getCountryByCurrency('INR').name, 'India');
  assert.equal(isSupportedCountry('Singapore'), true);
  assert.equal(isSupportedCountry('Atlantis'), false);
});

test('validatePostalCode validates domestic and international postal formats accurately', () => {
  assert.equal(validatePostalCode('400050', 'India').valid, true);
  assert.equal(validatePostalCode('4000', 'India').valid, false);

  assert.equal(validatePostalCode('10001', 'United States').valid, true);
  assert.equal(validatePostalCode('10001-2345', 'United States').valid, true);
  assert.equal(validatePostalCode('ABCDE', 'United States').valid, false);

  assert.equal(validatePostalCode('M5V 2T6', 'Canada').valid, true);
  assert.equal(validatePostalCode('12345', 'Canada').valid, false);

  assert.equal(validatePostalCode('2000', 'Australia').valid, true);
  assert.equal(validatePostalCode('20000', 'Australia').valid, false);

  assert.equal(validatePostalCode('018956', 'Singapore').valid, true);
  assert.equal(validatePostalCode('KY1-1104', 'Cayman Islands').valid, true);
  assert.equal(validatePostalCode('BS8611', 'Brunei').valid, true);

  assert.equal(validatePostalCode('', 'Hong Kong').valid, true);
  assert.equal(normalizePostalCodeForStorage('', 'Hong Kong'), 'N/A');
  assert.equal(normalizePostalCodeForStorage('m5v 2t6', 'Canada'), 'M5V 2T6');
});

test('delivery methods and ETAs adapt for international vs India shipping', () => {
  assert.deepEqual(getAvailableDeliveryMethods('India'), ['standard', 'express', 'sameday']);
  assert.deepEqual(getAvailableDeliveryMethods('United States'), ['standard', 'express']);
  assert.equal(getCountryConfig('India').isDomestic, true);
  assert.equal(getCountryConfig('Canada').isDomestic, false);
  assert.match(getDeliveryEta('standard', 'India'), /3–5 business days/);
  assert.match(getDeliveryEta('standard', 'Canada'), /7–12 business days/);
  assert.match(getDeliveryEta('express', 'Singapore'), /International Air/);
});
