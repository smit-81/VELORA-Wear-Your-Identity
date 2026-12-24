import type { DeliveryMethod } from '../types/index.ts';
import type { CurrencyCode } from './currency.ts';

export interface ShippingCountryConfig {
  code: string;
  name: string;
  currency: CurrencyCode;
  postalLabel: string;
  postalPlaceholder: string;
  stateLabel: string;
  statePlaceholder: string;
  postalRequired: boolean;
  postalPattern: RegExp;
  postalHint: string;
  isDomestic: boolean;
}

export const SHIPPING_COUNTRIES: readonly ShippingCountryConfig[] = [
  {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    postalLabel: 'PIN Code',
    postalPlaceholder: '400050',
    stateLabel: 'State',
    statePlaceholder: 'Maharashtra',
    postalRequired: true,
    postalPattern: /^\d{6}$/,
    postalHint: 'Enter a valid 6-digit Indian PIN code.',
    isDomestic: true,
  },
  {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    postalLabel: 'ZIP Code',
    postalPlaceholder: '10001',
    stateLabel: 'State',
    statePlaceholder: 'New York',
    postalRequired: true,
    postalPattern: /^\d{5}(-\d{4})?$/,
    postalHint: 'Enter a valid 5-digit US ZIP code (e.g. 10001 or 10001-1234).',
    isDomestic: false,
  },
  {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'M5V 2T6',
    stateLabel: 'Province',
    statePlaceholder: 'Ontario',
    postalRequired: true,
    postalPattern: /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/,
    postalHint: 'Enter a valid Canadian postal code (e.g. M5V 2T6).',
    isDomestic: false,
  },
  {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    postalLabel: 'Postcode',
    postalPlaceholder: '2000',
    stateLabel: 'State / Territory',
    statePlaceholder: 'NSW',
    postalRequired: true,
    postalPattern: /^\d{4}$/,
    postalHint: 'Enter a valid 4-digit Australian postcode.',
    isDomestic: false,
  },
  {
    code: 'SG',
    name: 'Singapore',
    currency: 'SGD',
    postalLabel: 'Postal Code',
    postalPlaceholder: '018956',
    stateLabel: 'District / Region',
    statePlaceholder: 'Central',
    postalRequired: true,
    postalPattern: /^\d{6}$/,
    postalHint: 'Enter a valid 6-digit Singapore postal code.',
    isDomestic: false,
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    currency: 'NZD',
    postalLabel: 'Postcode',
    postalPlaceholder: '1010',
    stateLabel: 'Region',
    statePlaceholder: 'Auckland',
    postalRequired: true,
    postalPattern: /^\d{4}$/,
    postalHint: 'Enter a valid 4-digit New Zealand postcode.',
    isDomestic: false,
  },
  {
    code: 'HK',
    name: 'Hong Kong',
    currency: 'HKD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: '999077',
    stateLabel: 'District',
    statePlaceholder: 'Central & Western',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Hong Kong addresses do not require a postal code.',
    isDomestic: false,
  },
  {
    code: 'TW',
    name: 'Taiwan',
    currency: 'TWD',
    postalLabel: 'Postal Code',
    postalPlaceholder: '110',
    stateLabel: 'City / County',
    statePlaceholder: 'Taipei',
    postalRequired: true,
    postalPattern: /^\d{3,6}$/,
    postalHint: 'Enter a valid 3 to 6-digit Taiwan postal code.',
    isDomestic: false,
  },
  {
    code: 'BN',
    name: 'Brunei',
    currency: 'BND',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'BS8611',
    stateLabel: 'District',
    statePlaceholder: 'Brunei-Muara',
    postalRequired: true,
    postalPattern: /^[A-Za-z]{2}\d{4}$/,
    postalHint: 'Enter a valid Brunei postal code (e.g. BS8611).',
    isDomestic: false,
  },
  {
    code: 'FJ',
    name: 'Fiji',
    currency: 'FJD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'Division',
    statePlaceholder: 'Central',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Fiji.',
    isDomestic: false,
  },
  {
    code: 'BS',
    name: 'Bahamas',
    currency: 'BSD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'Island / District',
    statePlaceholder: 'New Providence',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Bahamas.',
    isDomestic: false,
  },
  {
    code: 'BB',
    name: 'Barbados',
    currency: 'BBD',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'BB11000',
    stateLabel: 'Parish',
    statePlaceholder: 'St. Michael',
    postalRequired: true,
    postalPattern: /^(BB)?\d{5}$/i,
    postalHint: 'Enter a valid Barbados postal code (e.g. BB11000).',
    isDomestic: false,
  },
  {
    code: 'BM',
    name: 'Bermuda',
    currency: 'BMD',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'HM 12',
    stateLabel: 'Parish',
    statePlaceholder: 'Pembroke',
    postalRequired: true,
    postalPattern: /^[A-Za-z]{2}[ -]?[A-Za-z0-9]{2}$/,
    postalHint: 'Enter a valid Bermuda postal code (e.g. HM 12).',
    isDomestic: false,
  },
  {
    code: 'BZ',
    name: 'Belize',
    currency: 'BZD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'District',
    statePlaceholder: 'Belize',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Belize.',
    isDomestic: false,
  },
  {
    code: 'KY',
    name: 'Cayman Islands',
    currency: 'KYD',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'KY1-1104',
    stateLabel: 'Island',
    statePlaceholder: 'Grand Cayman',
    postalRequired: true,
    postalPattern: /^KY\d-\d{4}$/i,
    postalHint: 'Enter a valid Cayman Islands postal code (e.g. KY1-1104).',
    isDomestic: false,
  },
  {
    code: 'LC',
    name: 'Eastern Caribbean',
    currency: 'XCD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'Island / Parish',
    statePlaceholder: 'Saint Lucia',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Eastern Caribbean.',
    isDomestic: false,
  },
  {
    code: 'GY',
    name: 'Guyana',
    currency: 'GYD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'Region',
    statePlaceholder: 'Demerara-Mahaica',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Guyana.',
    isDomestic: false,
  },
  {
    code: 'JM',
    name: 'Jamaica',
    currency: 'JMD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'JMAKN01',
    stateLabel: 'Parish',
    statePlaceholder: 'Kingston',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Jamaica.',
    isDomestic: false,
  },
  {
    code: 'LR',
    name: 'Liberia',
    currency: 'LRD',
    postalLabel: 'Postal Code',
    postalPlaceholder: '1000',
    stateLabel: 'County',
    statePlaceholder: 'Montserrado',
    postalRequired: true,
    postalPattern: /^\d{4}$/,
    postalHint: 'Enter a valid 4-digit Liberian postal code.',
    isDomestic: false,
  },
  {
    code: 'NA',
    name: 'Namibia',
    currency: 'NAD',
    postalLabel: 'Postal Code',
    postalPlaceholder: '10005',
    stateLabel: 'Region',
    statePlaceholder: 'Khomas',
    postalRequired: true,
    postalPattern: /^\d{4,5}$/,
    postalHint: 'Enter a valid 4 or 5-digit Namibian postal code.',
    isDomestic: false,
  },
  {
    code: 'SB',
    name: 'Solomon Islands',
    currency: 'SBD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'Province',
    statePlaceholder: 'Honiara',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Solomon Islands.',
    isDomestic: false,
  },
  {
    code: 'SR',
    name: 'Suriname',
    currency: 'SRD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: 'Optional',
    stateLabel: 'District',
    statePlaceholder: 'Paramaribo',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Optional postal code for Suriname.',
    isDomestic: false,
  },
  {
    code: 'TT',
    name: 'Trinidad & Tobago',
    currency: 'TTD',
    postalLabel: 'Postal Code (Optional)',
    postalPlaceholder: '100101',
    stateLabel: 'Region / City',
    statePlaceholder: 'Port of Spain',
    postalRequired: false,
    postalPattern: /^[A-Za-z0-9 -]{0,12}$/,
    postalHint: 'Enter a valid postal code or leave blank.',
    isDomestic: false,
  },
];

const BY_NAME = new Map<string, ShippingCountryConfig>(
  SHIPPING_COUNTRIES.map((c) => [c.name.toLowerCase(), c]),
);
const BY_CURRENCY = new Map<string, ShippingCountryConfig>(
  SHIPPING_COUNTRIES.map((c) => [c.currency.toUpperCase(), c]),
);

export function getCountryConfig(countryName?: string | null): ShippingCountryConfig {
  if (countryName) {
    const found = BY_NAME.get(countryName.trim().toLowerCase());
    if (found) return found;
  }
  return SHIPPING_COUNTRIES[0];
}

export function getCountryByCurrency(code?: string | null): ShippingCountryConfig {
  if (code) {
    const found = BY_CURRENCY.get(code.trim().toUpperCase());
    if (found) return found;
  }
  return SHIPPING_COUNTRIES[0];
}

export function isSupportedCountry(countryName?: string | null): boolean {
  if (!countryName) return false;
  return BY_NAME.has(countryName.trim().toLowerCase());
}

export function validatePostalCode(
  postalCode: string,
  countryName?: string | null,
): { valid: boolean; message: string } {
  const config = getCountryConfig(countryName);
  const trimmed = postalCode.trim();
  if (!trimmed) {
    if (!config.postalRequired) {
      return { valid: true, message: '' };
    }
    return { valid: false, message: `${config.postalLabel} is required for ${config.name}.` };
  }
  if (!config.postalPattern.test(trimmed)) {
    return { valid: false, message: config.postalHint };
  }
  return { valid: true, message: '' };
}

export function normalizePostalCodeForStorage(
  postalCode: string,
  countryName?: string | null,
): string {
  const trimmed = postalCode.trim().toUpperCase();
  const config = getCountryConfig(countryName);
  if (!trimmed && !config.postalRequired) {
    return 'N/A';
  }
  return trimmed.slice(0, 16);
}

export function getAvailableDeliveryMethods(countryName?: string | null): DeliveryMethod[] {
  const config = getCountryConfig(countryName);
  if (config.isDomestic) {
    return ['standard', 'express', 'sameday'];
  }
  return ['standard', 'express'];
}

export function getDeliveryEta(method: DeliveryMethod, countryName?: string | null): string {
  const config = getCountryConfig(countryName);
  if (config.isDomestic) {
    if (method === 'express') return '1–2 business days';
    if (method === 'sameday') return 'Today by 9:00 PM';
    return '3–5 business days';
  }
  if (method === 'express') return '3–5 business days (International Air)';
  return '7–12 business days (Tracked International)';
}
