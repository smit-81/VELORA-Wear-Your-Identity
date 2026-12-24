import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  type User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BLUEPRINT_PATTERNS,
  OperationType,
  auth,
  buildCartItemDocId,
  clampNumber,
  clampStr,
  db,
  googleProvider,
  handleFirestoreError,
  sanitizeDocId,
} from '../lib/firebase.ts';
import type {
  Address,
  CartItem,
  DeliveryMethod,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  Review,
} from '../types/index.ts';
import type { CurrencyCode } from '../utils/currency.ts';

export const FIREBASE_ADMIN_EMAIL = 'smitpatadiya3@gmail.com';

export interface CloudPrivateInfo {
  fullName: string;
  email: string;
  phone: string;
  preferredCurrency: CurrencyCode;
}

export interface CloudUserData {
  privateInfo: CloudPrivateInfo | null;
  cart: CartItem[];
  wishlist: string[];
  addresses: Address[];
}

export interface CloudNotification {
  id: string;
  type: 'welcome' | 'order_confirmation' | 'shipping_update';
  title: string;
  bodyText: string;
  referenceId?: string | null;
  createdAt: string;
}

export interface CloudContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface CloudNewsletterSubscriber {
  id: string;
  email: string;
  createdAt: string;
}

export interface CloudAdminSnapshot {
  productCount: number;
  reviewCount: number;
  contactMessages: CloudContactMessage[];
  newsletterSubscribers: CloudNewsletterSubscriber[];
}

interface FirebaseContextValue {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  signInWithGoogle: (preferredCurrency: CurrencyCode) => Promise<FirebaseUser | null>;
  signOutFirebase: () => Promise<void>;
  loadCloudUserData: (uid: string) => Promise<CloudUserData>;
  saveCloudProfile: (
    uid: string,
    updates: { fullName: string; phone: string; preferredCurrency?: CurrencyCode },
  ) => Promise<void>;
  saveCloudCurrency: (uid: string, code: CurrencyCode) => Promise<void>;
  syncCloudCart: (uid: string, items: CartItem[]) => Promise<void>;
  setCloudWishlistItem: (uid: string, productId: string, saved: boolean) => Promise<void>;
  addCloudAddress: (
    uid: string,
    input: Omit<Address, 'id'>,
  ) => Promise<Address>;
  deleteCloudAddress: (uid: string, addressId: string) => Promise<void>;
  saveCloudOrder: (uid: string, order: Order) => Promise<void>;
  loadCloudOrders: (uid: string) => Promise<Order[]>;
  loadAllCloudOrders: () => Promise<Order[]>;
  updateCloudOrderStatus: (ownerId: string, orderId: string, status: OrderStatus) => Promise<void>;
  subscribeNewsletterCloud: (uid: string, email: string) => Promise<void>;
  submitContactCloud: (
    uid: string,
    input: { name: string; email: string; subject: string; message: string },
  ) => Promise<void>;
  submitReviewCloud: (
    uid: string,
    input: {
      productId: string;
      productName: string;
      authorName: string;
      authorCity: string;
      rating: number;
      title: string;
      comment: string;
      fitFeedback: 'Runs Small' | 'True to Size' | 'Runs Large';
    },
  ) => Promise<void>;
  loadCloudReviews: (productId?: string) => Promise<Review[]>;
  logUserNotification: (
    uid: string,
    input: {
      type: 'welcome' | 'order_confirmation' | 'shipping_update';
      title: string;
      bodyText: string;
      referenceId?: string;
    },
  ) => Promise<void>;
  loadUserNotifications: (uid: string) => Promise<CloudNotification[]>;
  syncCatalogToCloud: (products: Product[]) => Promise<number>;
  loadCloudAdminSnapshot: () => Promise<CloudAdminSnapshot>;
  resolveContactMessageCloud: (messageId: string, status: 'open' | 'resolved') => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const ensureUserProfileDocs = useCallback(
    async (user: FirebaseUser, preferredCurrency: CurrencyCode) => {
      if (!user.emailVerified || !user.email) return;

      const publicPath = `users/${user.uid}/public/profile`;
      const privatePath = `users/${user.uid}/private/info`;
      const publicRef = doc(db, 'users', user.uid, 'public', 'profile');
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');

      try {
        const [publicSnap, privateSnap] = await Promise.all([
          getDoc(publicRef),
          getDoc(privateRef),
        ]);

        const safeDisplayName = clampStr(
          user.displayName || user.email.split('@')[0],
          80,
          'VÉLORA Client',
        );
        const safeFullName = clampStr(
          user.displayName || user.email.split('@')[0],
          100,
          'VÉLORA Client',
        );
        const safeCurrency = BLUEPRINT_PATTERNS.currency.test(preferredCurrency)
          ? preferredCurrency
          : 'INR';

        if (!publicSnap.exists()) {
          await setDoc(publicRef, {
            ownerId: user.uid,
            displayName: safeDisplayName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!privateSnap.exists()) {
          await setDoc(privateRef, {
            ownerId: user.uid,
            fullName: safeFullName,
            email: clampStr(user.email, 254),
            phone: clampStr(user.phoneNumber ?? '', 32),
            preferredCurrency: safeCurrency,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          // Record welcome notification once on first Google sign-in
          const welcomeRef = doc(db, 'users', user.uid, 'notifications', 'welcome_account');
          await setDoc(welcomeRef, {
            ownerId: user.uid,
            type: 'welcome',
            title: 'Welcome to VÉLORA Atelier',
            bodyText:
              'Your verified Google account is now synchronized with your wardrobe bag, wishlist, saved addresses, and order history.',
            createdAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `${publicPath} | ${privatePath}`);
      }
    },
    [],
  );

  const signInWithGoogle = useCallback(
    async (preferredCurrency: CurrencyCode): Promise<FirebaseUser | null> => {
      const credential = await signInWithPopup(auth, googleProvider);
      const user = credential.user;
      if (user) {
        await ensureUserProfileDocs(user, preferredCurrency);
      }
      return user ?? null;
    },
    [ensureUserProfileDocs],
  );

  const signOutFirebase = useCallback(async () => {
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
  }, []);

  const loadCloudUserData = useCallback(async (uid: string): Promise<CloudUserData> => {
    const safeUid = sanitizeDocId(uid);
    const privateRef = doc(db, 'users', safeUid, 'private', 'info');
    const cartCol = collection(db, 'users', safeUid, 'cart');
    const wishlistCol = collection(db, 'users', safeUid, 'wishlist');
    const addressesCol = collection(db, 'users', safeUid, 'addresses');

    try {
      const [privateSnap, cartSnap, wishlistSnap, addressesSnap] = await Promise.all([
        getDoc(privateRef),
        getDocs(query(cartCol, where('ownerId', '==', safeUid), limit(50))),
        getDocs(query(wishlistCol, where('ownerId', '==', safeUid), limit(50))),
        getDocs(query(addressesCol, where('ownerId', '==', safeUid), limit(25))),
      ]);

      let privateInfo: CloudPrivateInfo | null = null;
      if (privateSnap.exists()) {
        const data = privateSnap.data();
        privateInfo = {
          fullName: String(data.fullName ?? ''),
          email: String(data.email ?? ''),
          phone: String(data.phone ?? ''),
          preferredCurrency: (String(data.preferredCurrency ?? 'INR').toUpperCase() as CurrencyCode),
        };
      }

      const cart: CartItem[] = cartSnap.docs.map((d) => {
        const data = d.data();
        return {
          productId: String(data.productId ?? ''),
          slug: String(data.slug ?? ''),
          name: String(data.name ?? ''),
          priceInr: Number(data.priceInr ?? 0),
          discountPriceInr:
            data.discountPriceInr === null || data.discountPriceInr === undefined
              ? null
              : Number(data.discountPriceInr),
          size: String(data.size ?? 'M'),
          color: String(data.color ?? 'Obsidian Black'),
          colorHex: String(data.colorHex ?? '#111111'),
          quantity: Number(data.quantity ?? 1),
          imageUrl: String(data.imageUrl ?? ''),
          focalPosition: String(data.focalPosition ?? 'center'),
          category: String(data.category ?? 'T-Shirts') as ProductCategory,
        };
      });

      const wishlist: string[] = wishlistSnap.docs
        .map((d) => String(d.data().productId ?? d.id))
        .filter(Boolean);

      const addresses: Address[] = addressesSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          label: String(data.label ?? 'Home'),
          fullName: String(data.fullName ?? ''),
          phone: String(data.phone ?? ''),
          line1: String(data.line1 ?? ''),
          line2: data.line2 ? String(data.line2) : undefined,
          city: String(data.city ?? ''),
          state: String(data.state ?? ''),
          postalCode: String(data.postalCode ?? ''),
          country: String(data.country ?? 'India'),
          isDefault: Boolean(data.isDefault),
        };
      });

      return { privateInfo, cart, wishlist, addresses };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `users/${safeUid}`);
    }
  }, []);

  const saveCloudProfile = useCallback(
    async (
      uid: string,
      updates: { fullName: string; phone: string; preferredCurrency?: CurrencyCode },
    ) => {
      const safeUid = sanitizeDocId(uid);
      const privatePath = `users/${safeUid}/private/info`;
      const privateRef = doc(db, 'users', safeUid, 'private', 'info');
      const publicRef = doc(db, 'users', safeUid, 'public', 'profile');

      const safeName = clampStr(updates.fullName, 100, 'VÉLORA Client');
      const safePhone = clampStr(updates.phone, 32);

      const payload: Record<string, unknown> = {
        fullName: safeName,
        phone: safePhone,
        updatedAt: serverTimestamp(),
      };
      if (updates.preferredCurrency && BLUEPRINT_PATTERNS.currency.test(updates.preferredCurrency)) {
        payload.preferredCurrency = updates.preferredCurrency;
      }

      try {
        await updateDoc(privateRef, payload);
        await updateDoc(publicRef, {
          displayName: clampStr(safeName, 80, 'VÉLORA Client'),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, privatePath);
      }
    },
    [],
  );

  const saveCloudCurrency = useCallback(async (uid: string, code: CurrencyCode) => {
    const safeUid = sanitizeDocId(uid);
    if (!BLUEPRINT_PATTERNS.currency.test(code)) return;
    const privatePath = `users/${safeUid}/private/info`;
    try {
      await updateDoc(doc(db, 'users', safeUid, 'private', 'info'), {
        preferredCurrency: code,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, privatePath);
    }
  }, []);

  const syncCloudCart = useCallback(async (uid: string, items: CartItem[]) => {
    const safeUid = sanitizeDocId(uid);
    const cartPath = `users/${safeUid}/cart`;
    const cartCol = collection(db, 'users', safeUid, 'cart');

    try {
      const existingSnap = await getDocs(
        query(cartCol, where('ownerId', '==', safeUid), limit(50)),
      );
      const batch = writeBatch(db);
      const desiredIds = new Set<string>();

      for (const item of items.slice(0, 40)) {
        const docId = buildCartItemDocId(item.productId, item.size, item.color);
        desiredIds.add(docId);
        const safeHex = BLUEPRINT_PATTERNS.colorHex.test(item.colorHex)
          ? item.colorHex
          : '#111111';
        const ref = doc(db, 'users', safeUid, 'cart', docId);
        batch.set(ref, {
          ownerId: safeUid,
          productId: sanitizeDocId(item.productId),
          slug: clampStr(item.slug, 160, 'piece'),
          name: clampStr(item.name, 160, 'VÉLORA Piece'),
          priceInr: clampNumber(item.priceInr, 0, 10000000),
          discountPriceInr:
            item.discountPriceInr === null || item.discountPriceInr === undefined
              ? null
              : clampNumber(item.discountPriceInr, 0, 10000000),
          size: clampStr(item.size, 32, 'M'),
          color: clampStr(item.color, 48, 'Black'),
          colorHex: safeHex,
          quantity: Math.round(clampNumber(item.quantity, 1, 10)),
          imageUrl: clampStr(item.imageUrl, 500),
          focalPosition: clampStr(item.focalPosition, 40, 'center'),
          category: clampStr(item.category, 40, 'T-Shirts'),
          updatedAt: serverTimestamp(),
        });
      }

      for (const existingDoc of existingSnap.docs) {
        if (!desiredIds.has(existingDoc.id)) {
          batch.delete(existingDoc.ref);
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, cartPath);
    }
  }, []);

  const setCloudWishlistItem = useCallback(
    async (uid: string, productId: string, saved: boolean) => {
      const safeUid = sanitizeDocId(uid);
      const safeProductId = sanitizeDocId(productId);
      const path = `users/${safeUid}/wishlist/${safeProductId}`;
      const ref = doc(db, 'users', safeUid, 'wishlist', safeProductId);

      try {
        if (saved) {
          await setDoc(ref, {
            ownerId: safeUid,
            productId: safeProductId,
            savedAt: serverTimestamp(),
          });
        } else {
          await deleteDoc(ref);
        }
      } catch (error) {
        handleFirestoreError(error, saved ? OperationType.CREATE : OperationType.DELETE, path);
      }
    },
    [],
  );

  const addCloudAddress = useCallback(
    async (uid: string, input: Omit<Address, 'id'>): Promise<Address> => {
      const safeUid = sanitizeDocId(uid);
      const addressId = sanitizeDocId(`addr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const path = `users/${safeUid}/addresses/${addressId}`;
      const payload: Record<string, unknown> = {
        ownerId: safeUid,
        label: clampStr(input.label, 40, 'Home'),
        fullName: clampStr(input.fullName, 100, 'Recipient'),
        phone: clampStr(input.phone, 32, '0000000000'),
        line1: clampStr(input.line1, 160, 'Address'),
        city: clampStr(input.city, 80, 'Mumbai'),
        state: clampStr(input.state, 80, 'Maharashtra'),
        postalCode: clampStr(input.postalCode, 16, '400001'),
        country: clampStr(input.country || 'India', 64, 'India'),
        isDefault: Boolean(input.isDefault),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.line2 && input.line2.trim()) {
        payload.line2 = clampStr(input.line2, 160);
      }
      if (String(payload.phone).length < 7) {
        throw new Error('Please enter a valid phone number.');
      }
      if (String(payload.fullName).length < 2 || String(payload.line1).length < 3) {
        throw new Error('Please fill in recipient name and street address.');
      }

      try {
        await setDoc(doc(db, 'users', safeUid, 'addresses', addressId), payload);
        return {
          id: addressId,
          label: String(payload.label),
          fullName: String(payload.fullName),
          phone: String(payload.phone),
          line1: String(payload.line1),
          line2: payload.line2 ? String(payload.line2) : undefined,
          city: String(payload.city),
          state: String(payload.state),
          postalCode: String(payload.postalCode),
          country: String(payload.country),
          isDefault: Boolean(payload.isDefault),
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [],
  );

  const deleteCloudAddress = useCallback(async (uid: string, addressId: string) => {
    const safeUid = sanitizeDocId(uid);
    const safeAddrId = sanitizeDocId(addressId);
    const path = `users/${safeUid}/addresses/${safeAddrId}`;
    try {
      await deleteDoc(doc(db, 'users', safeUid, 'addresses', safeAddrId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const saveCloudOrder = useCallback(async (uid: string, order: Order) => {
    const safeUid = sanitizeDocId(uid);
    const safeOrderId = sanitizeDocId(order.id || order.orderNumber);
    const path = `users/${safeUid}/orders/${safeOrderId}`;
    const addrPayload: Record<string, unknown> = {
      fullName: clampStr(order.shippingAddress.fullName, 100, 'Customer'),
      phone: clampStr(order.shippingAddress.phone, 32, '0000000000'),
      line1: clampStr(order.shippingAddress.line1, 160, 'Address'),
      city: clampStr(order.shippingAddress.city, 80, 'City'),
      state: clampStr(order.shippingAddress.state, 80, 'State'),
      postalCode: clampStr(order.shippingAddress.postalCode, 16, 'N/A'),
      country: clampStr(order.shippingAddress.country || 'India', 64, 'India'),
    };
    if (order.shippingAddress.line2) {
      addrPayload.line2 = clampStr(order.shippingAddress.line2, 160);
    }

    const safeOrderNumber = order.orderNumber
      .toUpperCase()
      .replace(/[^A-Z0-9-]+/g, '-')
      .slice(0, 40);

    try {
      await setDoc(doc(db, 'users', safeUid, 'orders', safeOrderId), {
        ownerId: safeUid,
        orderNumber: safeOrderNumber,
        customerName: clampStr(order.customerName, 100, 'Customer'),
        customerEmail: clampStr(order.customerEmail, 254, 'client@example.com'),
        customerPhone: clampStr(order.customerPhone, 32, '0000000000'),
        shippingAddress: addrPayload,
        deliveryMethod: order.deliveryMethod,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        paymentReference: clampStr(order.paymentReference, 120, 'REF'),
        promoCode: order.promoCode ? clampStr(order.promoCode, 40) : null,
        subtotalInr: clampNumber(order.subtotalInr, 0, 100000000),
        discountInr: clampNumber(order.discountInr, 0, 100000000),
        shippingInr: clampNumber(order.shippingInr, 0, 1000000),
        gstIncludedInr: clampNumber(order.gstIncludedInr, 0, 100000000),
        totalInr: clampNumber(order.totalInr, 0, 100000000),
        status: 'Confirmed',
        estimatedDelivery: clampStr(order.estimatedDelivery, 80, '3–5 business days'),
        trackingCode: clampStr(order.trackingCode, 64, 'PENDING'),
        items: order.items.slice(0, 40).map((item) => ({
          productId: sanitizeDocId(item.productId),
          slug: clampStr(item.slug, 160, 'piece'),
          name: clampStr(item.name, 160, 'VÉLORA Piece'),
          size: clampStr(item.size, 32, 'M'),
          color: clampStr(item.color, 48, 'Black'),
          quantity: Math.round(clampNumber(item.quantity, 1, 10)),
          unitPriceInr: clampNumber(item.unitPriceInr, 0, 10000000),
          imageUrl: clampStr(item.imageUrl, 500),
          focalPosition: clampStr(item.focalPosition, 40, 'center'),
        })),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }, []);

  const mapFirestoreOrderDoc = useCallback(
    (docId: string, data: Record<string, unknown>, fallbackOwnerId = ''): Order => {
      const toIso = (val: unknown): string => {
        if (
          val &&
          typeof val === 'object' &&
          'toDate' in val &&
          typeof (val as { toDate: () => Date }).toDate === 'function'
        ) {
          return (val as { toDate: () => Date }).toDate().toISOString();
        }
        if (typeof val === 'string') return val;
        return new Date().toISOString();
      };
      const rawAddr = (data.shippingAddress ?? {}) as Record<string, unknown>;
      return {
        id: docId,
        orderNumber: String(data.orderNumber ?? docId),
        userId: String(data.ownerId ?? fallbackOwnerId),
        customerName: String(data.customerName ?? ''),
        customerEmail: String(data.customerEmail ?? ''),
        customerPhone: String(data.customerPhone ?? ''),
        shippingAddress: {
          fullName: String(rawAddr.fullName ?? ''),
          phone: String(rawAddr.phone ?? ''),
          line1: String(rawAddr.line1 ?? ''),
          line2: rawAddr.line2 ? String(rawAddr.line2) : undefined,
          city: String(rawAddr.city ?? ''),
          state: String(rawAddr.state ?? ''),
          postalCode: String(rawAddr.postalCode ?? ''),
          country: String(rawAddr.country ?? 'India'),
        },
        deliveryMethod: (data.deliveryMethod as DeliveryMethod) || 'standard',
        paymentMethod: (data.paymentMethod as PaymentMethod) || 'razorpay',
        paymentStatus: (data.paymentStatus as Order['paymentStatus']) || 'Paid',
        paymentReference: String(data.paymentReference ?? ''),
        promoCode: data.promoCode ? String(data.promoCode) : null,
        subtotalInr: Number(data.subtotalInr ?? 0),
        discountInr: Number(data.discountInr ?? 0),
        shippingInr: Number(data.shippingInr ?? 0),
        gstIncludedInr: Number(data.gstIncludedInr ?? 0),
        totalInr: Number(data.totalInr ?? 0),
        status: (data.status as OrderStatus) || 'Confirmed',
        estimatedDelivery: String(data.estimatedDelivery ?? ''),
        trackingCode: String(data.trackingCode ?? ''),
        items: Array.isArray(data.items) ? (data.items as Order['items']) : [],
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    },
    [],
  );

  const loadCloudOrders = useCallback(async (uid: string): Promise<Order[]> => {
    const safeUid = sanitizeDocId(uid);
    const path = `users/${safeUid}/orders`;
    try {
      const snap = await getDocs(
        query(collection(db, 'users', safeUid, 'orders'), where('ownerId', '==', safeUid), limit(50)),
      );
      const orders: Order[] = snap.docs.map((d) =>
        mapFirestoreOrderDoc(d.id, d.data() as Record<string, unknown>, safeUid),
      );
      return orders.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }, [mapFirestoreOrderDoc]);

  const loadAllCloudOrders = useCallback(async (): Promise<Order[]> => {
    const path = 'orders (collectionGroup)';
    try {
      const snap = await getDocs(query(collectionGroup(db, 'orders'), limit(200)));
      const orders: Order[] = snap.docs.map((d) => {
        const parentUid = d.ref.parent.parent?.id ?? '';
        return mapFirestoreOrderDoc(d.id, d.data() as Record<string, unknown>, parentUid);
      });
      return orders.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }, [mapFirestoreOrderDoc]);

  const updateCloudOrderStatus = useCallback(
    async (ownerId: string, orderId: string, status: OrderStatus): Promise<void> => {
      const safeOwnerId = sanitizeDocId(ownerId);
      const safeOrderId = sanitizeDocId(orderId);
      const path = `users/${safeOwnerId}/orders/${safeOrderId}`;
      try {
        await updateDoc(doc(db, 'users', safeOwnerId, 'orders', safeOrderId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const toIsoTimestamp = (val: unknown): string => {
    if (
      val &&
      typeof val === 'object' &&
      'toDate' in val &&
      typeof (val as { toDate: () => Date }).toDate === 'function'
    ) {
      return (val as { toDate: () => Date }).toDate().toISOString();
    }
    if (typeof val === 'string') return val;
    return new Date().toISOString();
  };

  const subscribeNewsletterCloud = useCallback(async (uid: string, email: string) => {
    const safeUid = sanitizeDocId(uid);
    const subscriberId = sanitizeDocId(`sub_${safeUid}`);
    const path = `newsletter/${subscriberId}`;
    try {
      await setDoc(doc(db, 'newsletter', subscriberId), {
        ownerId: safeUid,
        email: clampStr(email.trim().toLowerCase(), 254, 'client@example.com'),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }, []);

  const submitContactCloud = useCallback(
    async (
      uid: string,
      input: { name: string; email: string; subject: string; message: string },
    ) => {
      const safeUid = sanitizeDocId(uid);
      const messageId = sanitizeDocId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const path = `contact_messages/${messageId}`;
      try {
        await setDoc(doc(db, 'contact_messages', messageId), {
          ownerId: safeUid,
          name: clampStr(input.name, 100, 'Client'),
          email: clampStr(input.email.trim().toLowerCase(), 254, 'client@example.com'),
          subject: clampStr(input.subject, 120, 'Concierge Inquiry'),
          message: clampStr(input.message, 2000, 'Inquiry'),
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [],
  );

  const submitReviewCloud = useCallback(
    async (
      uid: string,
      input: {
        productId: string;
        productName: string;
        authorName: string;
        authorCity: string;
        rating: number;
        title: string;
        comment: string;
        fitFeedback: 'Runs Small' | 'True to Size' | 'Runs Large';
      },
    ) => {
      const safeUid = sanitizeDocId(uid);
      const reviewId = sanitizeDocId(`rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const path = `reviews/${reviewId}`;
      try {
        await setDoc(doc(db, 'reviews', reviewId), {
          ownerId: safeUid,
          productId: sanitizeDocId(input.productId),
          productName: clampStr(input.productName, 160, 'VÉLORA Piece'),
          authorName: clampStr(input.authorName, 80, 'Verified Client'),
          authorCity: clampStr(input.authorCity, 80, 'Mumbai'),
          rating: Math.round(clampNumber(input.rating, 1, 5)),
          title: clampStr(input.title, 120, 'Client Impression'),
          comment: clampStr(input.comment, 1200, 'Refined craftsmanship.'),
          fitFeedback: input.fitFeedback,
          verifiedPurchase: false,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [],
  );

  const loadCloudReviews = useCallback(async (productId?: string): Promise<Review[]> => {
    const path = 'reviews';
    try {
      const col = collection(db, 'reviews');
      const q = productId
        ? query(col, where('productId', '==', sanitizeDocId(productId)), limit(50))
        : query(col, limit(50));
      const snap = await getDocs(q);
      const reviews: Review[] = snap.docs.map((d) => {
        const data = d.data();
        const fit = data.fitFeedback;
        return {
          id: d.id,
          productId: String(data.productId ?? ''),
          productName: String(data.productName ?? 'VÉLORA Piece'),
          authorName: String(data.authorName ?? 'Client'),
          authorCity: String(data.authorCity ?? 'Mumbai'),
          rating: Number(data.rating ?? 5),
          title: String(data.title ?? ''),
          comment: String(data.comment ?? ''),
          fitFeedback:
            fit === 'Runs Small' || fit === 'Runs Large' ? fit : 'True to Size',
          verifiedPurchase: Boolean(data.verifiedPurchase),
          createdAt: toIsoTimestamp(data.createdAt),
        };
      });
      return reviews.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }, []);

  const logUserNotification = useCallback(
    async (
      uid: string,
      input: {
        type: 'welcome' | 'order_confirmation' | 'shipping_update';
        title: string;
        bodyText: string;
        referenceId?: string;
      },
    ) => {
      const safeUid = sanitizeDocId(uid);
      const notifId = sanitizeDocId(
        `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      );
      const path = `users/${safeUid}/notifications/${notifId}`;
      const payload: Record<string, unknown> = {
        ownerId: safeUid,
        type: input.type,
        title: clampStr(input.title, 140, 'VÉLORA Update'),
        bodyText: clampStr(input.bodyText, 1000, 'Your account has been updated.'),
        createdAt: serverTimestamp(),
      };
      if (input.referenceId) {
        payload.referenceId = clampStr(input.referenceId, 64);
      }
      try {
        await setDoc(doc(db, 'users', safeUid, 'notifications', notifId), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [],
  );

  const loadUserNotifications = useCallback(async (uid: string): Promise<CloudNotification[]> => {
    const safeUid = sanitizeDocId(uid);
    const path = `users/${safeUid}/notifications`;
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', safeUid, 'notifications'),
          where('ownerId', '==', safeUid),
          limit(25),
        ),
      );
      const items: CloudNotification[] = snap.docs.map((d) => {
        const data = d.data();
        const rawType = data.type;
        return {
          id: d.id,
          type:
            rawType === 'order_confirmation' || rawType === 'shipping_update'
              ? rawType
              : 'welcome',
          title: String(data.title ?? ''),
          bodyText: String(data.bodyText ?? ''),
          referenceId: data.referenceId ? String(data.referenceId) : null,
          createdAt: toIsoTimestamp(data.createdAt),
        };
      });
      return items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }, []);

  const syncCatalogToCloud = useCallback(async (products: Product[]): Promise<number> => {
    const path = 'products';
    const items = products.slice(0, 100);
    try {
      const batch = writeBatch(db);
      for (const p of items) {
        const productId = sanitizeDocId(p.id);
        const ref = doc(db, 'products', productId);
        const primaryImage = p.images?.[0]?.url ?? '';
        batch.set(ref, {
          slug: clampStr(p.slug, 160, 'piece'),
          sku: clampStr(p.sku, 64, productId),
          name: clampStr(p.name, 160, 'VÉLORA Piece'),
          subtitle: clampStr(p.subtitle || '', 240),
          gender: p.gender === 'men' ? 'men' : 'women',
          category: clampStr(p.category, 48, 'T-Shirts'),
          priceInr: clampNumber(p.priceInr, 0, 10000000),
          discountPriceInr:
            p.discountPriceInr === null || p.discountPriceInr === undefined
              ? null
              : clampNumber(p.discountPriceInr, 0, 10000000),
          stock: Math.round(clampNumber(p.stock, 0, 1000000)),
          rating: clampNumber(p.rating, 0, 5),
          reviewCount: Math.round(clampNumber(p.reviewCount, 0, 1000000)),
          featured: Boolean(p.featured),
          imageUrl: clampStr(primaryImage, 500),
          sizes: (p.sizes || []).slice(0, 15).map((s) => clampStr(s, 32, 'M')),
          colors: (p.colors || []).slice(0, 12).map((c) => clampStr(c.name, 48, 'Black')),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return items.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, []);

  const loadCloudAdminSnapshot = useCallback(async (): Promise<CloudAdminSnapshot> => {
    try {
      const [productsSnap, reviewsSnap, contactsSnap, newsletterSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), limit(100))),
        getDocs(query(collection(db, 'reviews'), limit(50))),
        getDocs(query(collection(db, 'contact_messages'), limit(50))),
        getDocs(query(collection(db, 'newsletter'), limit(50))),
      ]);

      const contactMessages: CloudContactMessage[] = contactsSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            email: String(data.email ?? ''),
            subject: String(data.subject ?? ''),
            message: String(data.message ?? ''),
            status: (data.status === 'resolved' ? 'resolved' : 'open') as 'open' | 'resolved',
            createdAt: toIsoTimestamp(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const newsletterSubscribers: CloudNewsletterSubscriber[] = newsletterSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            email: String(data.email ?? ''),
            createdAt: toIsoTimestamp(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return {
        productCount: productsSnap.size,
        reviewCount: reviewsSnap.size,
        contactMessages,
        newsletterSubscribers,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_snapshot');
    }
  }, []);

  const resolveContactMessageCloud = useCallback(
    async (messageId: string, status: 'open' | 'resolved') => {
      const safeId = sanitizeDocId(messageId);
      const path = `contact_messages/${safeId}`;
      try {
        await updateDoc(doc(db, 'contact_messages', safeId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [],
  );

  const isFirebaseAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser.email?.toLowerCase() === FIREBASE_ADMIN_EMAIL.toLowerCase(),
  );

  const value = useMemo<FirebaseContextValue>(
    () => ({
      firebaseUser,
      authReady,
      isFirebaseAdmin,
      signInWithGoogle,
      signOutFirebase,
      loadCloudUserData,
      saveCloudProfile,
      saveCloudCurrency,
      syncCloudCart,
      setCloudWishlistItem,
      addCloudAddress,
      deleteCloudAddress,
      saveCloudOrder,
      loadCloudOrders,
      loadAllCloudOrders,
      updateCloudOrderStatus,
      subscribeNewsletterCloud,
      submitContactCloud,
      submitReviewCloud,
      loadCloudReviews,
      logUserNotification,
      loadUserNotifications,
      syncCatalogToCloud,
      loadCloudAdminSnapshot,
      resolveContactMessageCloud,
    }),
    [
      firebaseUser,
      authReady,
      isFirebaseAdmin,
      signInWithGoogle,
      signOutFirebase,
      loadCloudUserData,
      saveCloudProfile,
      saveCloudCurrency,
      syncCloudCart,
      setCloudWishlistItem,
      addCloudAddress,
      deleteCloudAddress,
      saveCloudOrder,
      loadCloudOrders,
      loadAllCloudOrders,
      updateCloudOrderStatus,
      subscribeNewsletterCloud,
      submitContactCloud,
      submitReviewCloud,
      loadCloudReviews,
      logUserNotification,
      loadUserNotifications,
      syncCatalogToCloud,
      loadCloudAdminSnapshot,
      resolveContactMessageCloud,
    ],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
