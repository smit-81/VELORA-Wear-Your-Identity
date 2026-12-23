import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  evaluatePromoDiscount,
  filterAndSortProducts,
  formatINR,
  getDiscountPercentage,
  getEffectivePrice,
  validateEmail,
  validatePasswordStrength,
  validatePhone,
} from './commerce.ts';
import type { FilterState, Product } from '../types/index.ts';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    slug: 'wool-coat',
    sku: 'VLR-001',
    name: 'Structured Wool Overcoat',
    subtitle: 'Tailored Italian virgin wool',
    description: 'Clean architectural overcoat.',
    materialAndCare: '100% Virgin Wool. Dry clean only.',
    gender: 'men',
    category: 'Jackets',
    collectionTags: ['new-arrivals', 'best-sellers'],
    priceInr: 14999,
    discountPriceInr: 11999,
    sizes: ['M', 'L', 'XL'],
    colors: [{ name: 'Charcoal', hex: '#2B2B2B' }],
    images: [{ url: '/src/assets/images/hero.jpg', focalPosition: 'center', label: 'Studio' }],
    rating: 4.9,
    reviewCount: 42,
    stock: 15,
    featured: true,
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'p2',
    slug: 'silk-midi-dress',
    sku: 'VLR-002',
    name: 'Draped Silk Midi Dress',
    subtitle: 'Bias-cut mulberry silk',
    description: 'Fluid silhouette with minimalist lines.',
    materialAndCare: '100% Mulberry Silk. Cold hand wash.',
    gender: 'women',
    category: 'Dresses',
    collectionTags: ['trending'],
    priceInr: 8999,
    discountPriceInr: null,
    sizes: ['XS', 'S', 'M'],
    colors: [{ name: 'Obsidian Black', hex: '#111111' }],
    images: [{ url: '/src/assets/images/women.jpg', focalPosition: 'center', label: 'Studio' }],
    rating: 4.7,
    reviewCount: 65,
    stock: 20,
    featured: true,
    createdAt: '2026-12-10T10:00:00Z',
  },
];

test('formatINR formats Indian currency properly', () => {
  assert.equal(formatINR(11999), '₹11,999');
  assert.equal(formatINR(499), '₹499');
});

test('getEffectivePrice and getDiscountPercentage handle sale vs regular items', () => {
  assert.equal(getEffectivePrice(sampleProducts[0]), 11999);
  assert.equal(getEffectivePrice(sampleProducts[1]), 8999);
  assert.equal(getDiscountPercentage(14999, 11999), 20);
  assert.equal(getDiscountPercentage(8999, null), 0);
});

test('calculateCartTotals computes subtotal, promo discount, shipping threshold, and total', () => {
  const lowCart = calculateCartTotals(
    [{ priceInr: 2499, discountPriceInr: null, quantity: 1 }],
    'standard',
  );
  assert.equal(lowCart.subtotalInr, 2499);
  assert.equal(lowCart.shippingInr, 199);
  assert.equal(lowCart.totalInr, 2698);
  assert.equal(lowCart.freeShippingRemainingInr, 2500);

  const highCartWithPromo = calculateCartTotals(
    [{ priceInr: 10000, discountPriceInr: 8000, quantity: 1 }],
    'standard',
    'VELORA10',
  );
  assert.equal(highCartWithPromo.subtotalInr, 8000);
  assert.equal(highCartWithPromo.promoDiscountInr, 800);
  assert.equal(highCartWithPromo.shippingInr, 0);
  assert.equal(highCartWithPromo.totalInr, 7200);
  assert.equal(highCartWithPromo.appliedPromoCode, 'VELORA10');
});

test('evaluatePromoDiscount enforces minimum threshold for ATELIER500', () => {
  assert.deepEqual(evaluatePromoDiscount(3000, 'ATELIER500'), { code: null, discountInr: 0 });
  assert.deepEqual(evaluatePromoDiscount(4500, 'ATELIER500'), {
    code: 'ATELIER500',
    discountInr: 500,
  });
});

test('filterAndSortProducts filters by gender, sale, search, and sorts by price', () => {
  const baseFilter: FilterState = {
    gender: 'all',
    collection: 'all',
    category: 'all',
    size: 'all',
    color: 'all',
    minPrice: 0,
    maxPrice: 50000,
    search: '',
    sort: 'price-asc',
  };

  const sortedAll = filterAndSortProducts(sampleProducts, baseFilter);
  assert.equal(sortedAll.length, 2);
  assert.equal(sortedAll[0].id, 'p2');

  const saleOnly = filterAndSortProducts(sampleProducts, { ...baseFilter, collection: 'sale' });
  assert.equal(saleOnly.length, 1);
  assert.equal(saleOnly[0].id, 'p1');

  const searchSilk = filterAndSortProducts(sampleProducts, { ...baseFilter, search: 'silk' });
  assert.equal(searchSilk.length, 1);
  assert.equal(searchSilk[0].id, 'p2');
});

test('validation helpers validate email, phone, and password rules', () => {
  assert.equal(validateEmail('client@velora.in'), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(validatePhone('+91 98765 43210'), true);
  assert.equal(validatePhone('12345'), false);
  assert.equal(validatePasswordStrength('Velora2026').valid, true);
  assert.equal(validatePasswordStrength('short').valid, false);
});
