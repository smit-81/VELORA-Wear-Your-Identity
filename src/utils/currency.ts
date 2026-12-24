export type CurrencyGroup = 'rupees' | 'major-dollars' | 'world-dollars';

export interface CurrencyDefinition {
  code: string;
  name: string;
  symbol: string;
  /** Exchange rate relative to 1 INR (indicative reference rate) */
  rateFromInr: number;
  group: CurrencyGroup;
  decimals: 0 | 2;
  locale: string;
  keywords: string;
}

export const CURRENCIES = [
  // Rupees (Base Store Currency)
  {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    rateFromInr: 1,
    group: 'rupees',
    decimals: 0,
    locale: 'en-IN',
    keywords: 'india indian rupee inr rs',
  },

  // Major Dollars
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    rateFromInr: 0.0119,
    group: 'major-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'united states america usa us dollar usd',
  },
  {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'CA$',
    rateFromInr: 0.0165,
    group: 'major-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'canada canadian dollar cad',
  },
  {
    code: 'AUD',
    name: 'Australian Dollar',
    symbol: 'A$',
    rateFromInr: 0.0184,
    group: 'major-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'australia australian dollar aud',
  },
  {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    rateFromInr: 0.016,
    group: 'major-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'singapore dollar sgd',
  },
  {
    code: 'NZD',
    name: 'New Zealand Dollar',
    symbol: 'NZ$',
    rateFromInr: 0.0201,
    group: 'major-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'new zealand kiwi dollar nzd',
  },
  {
    code: 'HKD',
    name: 'Hong Kong Dollar',
    symbol: 'HK$',
    rateFromInr: 0.0928,
    group: 'major-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'hong kong dollar hkd',
  },
  {
    code: 'TWD',
    name: 'New Taiwan Dollar',
    symbol: 'NT$',
    rateFromInr: 0.386,
    group: 'major-dollars',
    decimals: 0,
    locale: 'en-US',
    keywords: 'taiwan new taiwan dollar twd',
  },

  // World & Regional Dollars
  {
    code: 'BND',
    name: 'Brunei Dollar',
    symbol: 'B$',
    rateFromInr: 0.016,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'brunei dollar bnd',
  },
  {
    code: 'FJD',
    name: 'Fijian Dollar',
    symbol: 'FJ$',
    rateFromInr: 0.0268,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'fiji fijian dollar fjd',
  },
  {
    code: 'BSD',
    name: 'Bahamian Dollar',
    symbol: 'BS$',
    rateFromInr: 0.0119,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'bahamas bahamian dollar bsd',
  },
  {
    code: 'BBD',
    name: 'Barbadian Dollar',
    symbol: 'Bds$',
    rateFromInr: 0.0238,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'barbados barbadian dollar bbd',
  },
  {
    code: 'BMD',
    name: 'Bermudian Dollar',
    symbol: 'BD$',
    rateFromInr: 0.0119,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'bermuda bermudian dollar bmd',
  },
  {
    code: 'BZD',
    name: 'Belize Dollar',
    symbol: 'BZ$',
    rateFromInr: 0.0238,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'belize dollar bzd',
  },
  {
    code: 'KYD',
    name: 'Cayman Islands Dollar',
    symbol: 'CI$',
    rateFromInr: 0.0099,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'cayman islands dollar kyd',
  },
  {
    code: 'XCD',
    name: 'Eastern Caribbean Dollar',
    symbol: 'EC$',
    rateFromInr: 0.0321,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'eastern caribbean dollar xcd',
  },
  {
    code: 'GYD',
    name: 'Guyanese Dollar',
    symbol: 'G$',
    rateFromInr: 2.49,
    group: 'world-dollars',
    decimals: 0,
    locale: 'en-US',
    keywords: 'guyana guyanese dollar gyd',
  },
  {
    code: 'JMD',
    name: 'Jamaican Dollar',
    symbol: 'J$',
    rateFromInr: 1.87,
    group: 'world-dollars',
    decimals: 0,
    locale: 'en-US',
    keywords: 'jamaica jamaican dollar jmd',
  },
  {
    code: 'LRD',
    name: 'Liberian Dollar',
    symbol: 'L$',
    rateFromInr: 2.28,
    group: 'world-dollars',
    decimals: 0,
    locale: 'en-US',
    keywords: 'liberia liberian dollar lrd',
  },
  {
    code: 'NAD',
    name: 'Namibian Dollar',
    symbol: 'N$',
    rateFromInr: 0.214,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'namibia namibian dollar nad',
  },
  {
    code: 'SBD',
    name: 'Solomon Islands Dollar',
    symbol: 'SI$',
    rateFromInr: 0.099,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'solomon islands dollar sbd',
  },
  {
    code: 'SRD',
    name: 'Surinamese Dollar',
    symbol: 'SR$',
    rateFromInr: 0.422,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'suriname surinamese dollar srd',
  },
  {
    code: 'TTD',
    name: 'Trinidad & Tobago Dollar',
    symbol: 'TT$',
    rateFromInr: 0.0807,
    group: 'world-dollars',
    decimals: 2,
    locale: 'en-US',
    keywords: 'trinidad tobago dollar ttd',
  },
] as const satisfies readonly CurrencyDefinition[];

export type CurrencyEntry = (typeof CURRENCIES)[number];
export type CurrencyCode = CurrencyEntry['code'];

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export const CURRENCY_GROUP_LABELS: Record<CurrencyGroup, string> = {
  rupees: 'Indian Rupees',
  'major-dollars': 'Major Dollars',
  'world-dollars': 'World Dollars',
};

const CURRENCY_MAP = new Map<string, CurrencyEntry>(
  CURRENCIES.map((c) => [c.code, c]),
);

export function isValidCurrencyCode(code: string | null | undefined): code is CurrencyCode {
  if (!code) return false;
  return CURRENCY_MAP.has(code.toUpperCase());
}

export function getCurrencyMeta(code: string | null | undefined): CurrencyEntry {
  if (code) {
    const found = CURRENCY_MAP.get(code.toUpperCase());
    if (found) return found;
  }
  return CURRENCY_MAP.get(DEFAULT_CURRENCY)!;
}

export function convertFromINR(amountInr: number, code: string | null | undefined): number {
  const safeAmount = Number.isFinite(amountInr) ? amountInr : 0;
  const meta = getCurrencyMeta(code);
  const converted = safeAmount * meta.rateFromInr;
  if (meta.decimals === 0) {
    return Math.round(converted);
  }
  return Math.round(converted * 100) / 100;
}

export function formatCurrencyAmount(amountInr: number, code: string | null | undefined): string {
  const meta = getCurrencyMeta(code);
  const value = convertFromINR(amountInr, meta.code);
  const isNegative = value < 0;
  const absValue = Math.abs(value);

  const formattedNumber = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(absValue);

  return `${isNegative ? '-' : ''}${meta.symbol}${formattedNumber}`;
}

export function filterCurrencies(query: string): CurrencyEntry[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...CURRENCIES];
  return CURRENCIES.filter(
    (c) =>
      c.code.toLowerCase().includes(trimmed) ||
      c.name.toLowerCase().includes(trimmed) ||
      c.symbol.toLowerCase().includes(trimmed) ||
      c.keywords.includes(trimmed),
  );
}
