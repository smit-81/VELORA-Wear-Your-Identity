import type { CartItem, DeliveryMethod, FilterState, Product } from '../types/index.ts';

export const FREE_STANDARD_SHIPPING_THRESHOLD = 4999;

export const DELIVERY_RATES: Record<DeliveryMethod, { label: string; fee: number; eta: string }> = {
  standard: { label: 'Standard Atelier Delivery (3–5 Days)', fee: 199, eta: '3–5 business days' },
  express: { label: 'Express Air Courier (1–2 Days)', fee: 399, eta: '1–2 business days' },
  sameday: { label: 'Same-Day Concierge (Mumbai & Delhi NCR)', fee: 599, eta: 'Today by 9:00 PM' },
};

export interface CartTotals {
  itemCount: number;
  subtotalInr: number;
  promoDiscountInr: number;
  shippingInr: number;
  gstIncludedInr: number;
  totalInr: number;
  freeShippingRemainingInr: number;
  appliedPromoCode: string | null;
}

export {
  convertFromINR,
  CURRENCIES,
  CURRENCY_GROUP_LABELS,
  DEFAULT_CURRENCY,
  filterCurrencies,
  formatCurrencyAmount,
  getCurrencyMeta,
  isValidCurrencyCode,
} from './currency.ts';
export type { CurrencyCode, CurrencyDefinition, CurrencyGroup } from './currency.ts';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function getEffectivePrice(product: Pick<Product, 'priceInr' | 'discountPriceInr'>): number {
  if (
    typeof product.discountPriceInr === 'number' &&
    product.discountPriceInr > 0 &&
    product.discountPriceInr < product.priceInr
  ) {
    return product.discountPriceInr;
  }
  return product.priceInr;
}

export function getDiscountPercentage(
  priceInr: number,
  discountPriceInr: number | null,
): number {
  if (!discountPriceInr || discountPriceInr >= priceInr || priceInr <= 0) {
    return 0;
  }
  return Math.round(((priceInr - discountPriceInr) / priceInr) * 100);
}

export function evaluatePromoDiscount(subtotalInr: number, rawCode?: string | null): {
  code: string | null;
  discountInr: number;
} {
  if (subtotalInr <= 0 || !rawCode) {
    return { code: null, discountInr: 0 };
  }
  const normalized = rawCode.trim().toUpperCase();
  if (normalized === 'VELORA10') {
    return {
      code: 'VELORA10',
      discountInr: Math.min(Math.round(subtotalInr * 0.1), 2500),
    };
  }
  if (normalized === 'FIRST15') {
    return {
      code: 'FIRST15',
      discountInr: Math.min(Math.round(subtotalInr * 0.15), 3500),
    };
  }
  if (normalized === 'ATELIER500' && subtotalInr >= 3999) {
    return {
      code: 'ATELIER500',
      discountInr: 500,
    };
  }
  return { code: null, discountInr: 0 };
}

export function calculateCartTotals(
  items: Pick<CartItem, 'priceInr' | 'discountPriceInr' | 'quantity'>[],
  deliveryMethod: DeliveryMethod = 'standard',
  promoCode?: string | null,
): CartTotals {
  let itemCount = 0;
  let subtotalInr = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    if (qty === 0) continue;
    const unitPrice = getEffectivePrice(item);
    itemCount += qty;
    subtotalInr += unitPrice * qty;
  }

  const { code: appliedPromoCode, discountInr: promoDiscountInr } = evaluatePromoDiscount(
    subtotalInr,
    promoCode,
  );
  const discountedSubtotal = Math.max(0, subtotalInr - promoDiscountInr);

  let shippingInr = 0;
  if (itemCount > 0) {
    if (deliveryMethod === 'standard' && discountedSubtotal >= FREE_STANDARD_SHIPPING_THRESHOLD) {
      shippingInr = 0;
    } else {
      shippingInr = DELIVERY_RATES[deliveryMethod].fee;
    }
  }

  const totalInr = discountedSubtotal + shippingInr;
  const gstIncludedInr = Math.round((discountedSubtotal * 12) / 112);
  const freeShippingRemainingInr = Math.max(0, FREE_STANDARD_SHIPPING_THRESHOLD - discountedSubtotal);

  return {
    itemCount,
    subtotalInr,
    promoDiscountInr,
    shippingInr,
    gstIncludedInr,
    totalInr,
    freeShippingRemainingInr,
    appliedPromoCode,
  };
}

export function filterAndSortProducts(products: Product[], filters: FilterState): Product[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = products.filter((product) => {
    if (filters.gender !== 'all' && product.gender !== filters.gender) {
      return false;
    }

    if (filters.collection === 'sale') {
      if (!product.discountPriceInr || product.discountPriceInr >= product.priceInr) {
        return false;
      }
    } else if (filters.collection !== 'all') {
      if (!product.collectionTags.includes(filters.collection)) {
        return false;
      }
    }

    if (filters.category && filters.category !== 'all') {
      if (product.category.toLowerCase() !== filters.category.toLowerCase()) {
        return false;
      }
    }

    if (filters.size && filters.size !== 'all') {
      if (!product.sizes.includes(filters.size)) {
        return false;
      }
    }

    if (filters.color && filters.color !== 'all') {
      const targetColor = filters.color.toLowerCase();
      if (!product.colors.some((c) => c.name.toLowerCase() === targetColor)) {
        return false;
      }
    }

    const effectivePrice = getEffectivePrice(product);
    if (effectivePrice < filters.minPrice || effectivePrice > filters.maxPrice) {
      return false;
    }

    if (query) {
      const searchable = [
        product.name,
        product.subtitle,
        product.category,
        product.gender,
        product.description,
        ...product.collectionTags,
        ...product.colors.map((c) => c.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(query)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  switch (filters.sort) {
    case 'price-asc':
      sorted.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
      break;
    case 'price-desc':
      sorted.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
      break;
    case 'newest':
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'popular':
    default:
      sorted.sort((a, b) => b.reviewCount * b.rating - a.reviewCount * a.rating);
      break;
  }

  return sorted;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validatePhone(phone: string): boolean {
  const digits = phone.replace(/[\s\-()+]/g, '');
  return /^\d{7,15}$/.test(digits);
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  message: string;
} {
  if (password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, message: 'Include at least one letter and one number.' };
  }
  return { valid: true, message: 'Strong password' };
}

export {
  getAvailableDeliveryMethods,
  getCountryByCurrency,
  getCountryConfig,
  getDeliveryEta,
  isSupportedCountry,
  normalizePostalCodeForStorage,
  SHIPPING_COUNTRIES,
  validatePostalCode,
} from './shipping.ts';
export type { ShippingCountryConfig } from './shipping.ts';
