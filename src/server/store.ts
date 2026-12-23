import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_PRODUCTS, INITIAL_REVIEWS } from '../data/catalog.ts';
import type {
  Address,
  CartItem,
  Order,
  Product,
  Review,
  UserProfile,
} from '../types/index.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  addresses: Address[];
  cart: CartItem[];
  wishlist: string[];
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: number | null;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface StoreState {
  users: StoredUser[];
  products: Product[];
  orders: Order[];
  reviews: Review[];
  newsletterEmails: string[];
  contacts: ContactSubmission[];
  adminCredentialHash: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'velora-store.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function buildInitialStore(): StoreState {
  const sampleOrder: Order = {
    id: 'ord_seed_1042',
    orderNumber: 'VLR-2026-1042',
    userId: null,
    customerName: 'Aarav Mehta',
    customerEmail: 'aarav.mehta@example.in',
    customerPhone: '+91 98201 44510',
    shippingAddress: {
      fullName: 'Aarav Mehta',
      phone: '+91 98201 44510',
      line1: '14 Pali Hill Residences, Bandra West',
      line2: 'Near Zig Zag Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400050',
      country: 'India',
    },
    deliveryMethod: 'express',
    paymentMethod: 'razorpay',
    paymentStatus: 'Paid',
    paymentReference: 'pay_VLRTest904218',
    promoCode: 'VELORA10',
    subtotalInr: 16498,
    discountInr: 1650,
    shippingInr: 399,
    gstIncludedInr: 1591,
    totalInr: 15247,
    status: 'Shipped',
    estimatedDelivery: 'Arriving in 2 business days',
    trackingCode: 'BD-IN-88492011',
    items: [
      {
        productId: 'prod_015',
        slug: 'structured-charcoal-virgin-wool-overcoat',
        name: 'Structured Charcoal Virgin Wool Overcoat',
        size: 'L',
        color: 'Slate Charcoal',
        quantity: 1,
        unitPriceInr: 13999,
        imageUrl: '/src/assets/images/hero_velora_campaign_1797502088631.jpg',
        focalPosition: '41% 42%',
      },
      {
        productId: 'prod_001',
        slug: 'heavyweight-boxy-atelier-tee',
        name: 'Heavyweight Boxy Atelier Tee',
        size: 'L',
        color: 'Obsidian Black',
        quantity: 1,
        unitPriceInr: 2499,
        imageUrl: '/src/assets/images/editorial_men_collection_1797502088335.jpg',
        focalPosition: '50% 28%',
      },
    ],
    createdAt: '2026-12-14T08:30:00Z',
    updatedAt: '2026-12-16T11:20:00Z',
  };

  return {
    users: [],
    products: INITIAL_PRODUCTS,
    orders: [sampleOrder],
    reviews: INITIAL_REVIEWS,
    newsletterEmails: [],
    contacts: [],
    adminCredentialHash: null,
  };
}

let cachedStore: StoreState | null = null;

export function getStore(): StoreState {
  if (cachedStore) return cachedStore;

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      cachedStore = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        products:
          Array.isArray(parsed.products) && parsed.products.length > 0
            ? parsed.products
            : INITIAL_PRODUCTS,
        orders: Array.isArray(parsed.orders) ? parsed.orders : buildInitialStore().orders,
        reviews:
          Array.isArray(parsed.reviews) && parsed.reviews.length > 0
            ? parsed.reviews
            : INITIAL_REVIEWS,
        newsletterEmails: Array.isArray(parsed.newsletterEmails) ? parsed.newsletterEmails : [],
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
        adminCredentialHash:
          typeof parsed.adminCredentialHash === 'string' ? parsed.adminCredentialHash : null,
      };
      return cachedStore;
    }
  } catch (err) {
    console.error('Failed to load persisted store, initializing fresh state:', err);
  }

  cachedStore = buildInitialStore();
  saveStore();
  return cachedStore;
}

export function saveStore(): void {
  if (!cachedStore) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(cachedStore, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function sanitizeUser(user: StoredUser): UserProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
  };
}
