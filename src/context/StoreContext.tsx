import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_PRODUCTS } from '../data/catalog.ts';
import type { Address, CartItem, Product, UserProfile } from '../types/index.ts';
import {
  type CurrencyCode,
  DEFAULT_CURRENCY,
  formatCurrencyAmount,
  isValidCurrencyCode,
} from '../utils/currency.ts';
import { useFirebase } from './FirebaseContext.tsx';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}

interface StoreContextValue {
  products: Product[];
  productsLoading: boolean;
  refreshProducts: () => Promise<void>;
  user: UserProfile | null;
  authSource: 'express' | 'google' | null;
  authLoading: boolean;
  authToken: string | null;
  addresses: Address[];
  setAddresses: React.Dispatch<React.SetStateAction<Address[]>>;
  cart: CartItem[];
  wishlist: string[];
  promoCode: string;
  setPromoCode: (code: string) => void;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  addToCart: (product: Product, size: string, colorName: string, quantity?: number) => void;
  updateCartQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  removeFromCart: (productId: string, size: string, color: string) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string, productName?: string) => void;
  isInWishlist: (productId: string) => boolean;
  setAuthSession: (payload: {
    user: UserProfile | null;
    token?: string | null;
    addresses?: Address[];
    cart?: CartItem[];
    wishlist?: string[];
  }) => void;
  signOut: () => Promise<void>;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  formatPrice: (amountInr: number) => string;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const GUEST_CART_KEY = 'velora_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'velora_guest_wishlist_v1';
const CURRENCY_KEY = 'velora_currency_v1';

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    firebaseUser,
    authReady,
    signOutFirebase,
    loadCloudUserData,
    saveCloudCurrency,
    syncCloudCart,
    setCloudWishlistItem,
  } = useFirebase();
  const hydratedFirebaseUidRef = useRef<string | null>(null);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [productsLoading, setProductsLoading] = useState(true);
  const [expressUser, setExpressUser] = useState<UserProfile | null>(null);
  const [googleProfile, setGoogleProfile] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [expressAuthLoading, setExpressAuthLoading] = useState(true);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [cart, setCart] = useState<CartItem[]>(() => readStorageJson<CartItem[]>(GUEST_CART_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() =>
    readStorageJson<string[]>(GUEST_WISHLIST_KEY, []),
  );
  const [promoCode, setPromoCode] = useState('');
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_KEY);
      if (isValidCurrencyCode(saved)) return saved.toUpperCase() as CurrencyCode;
    } catch {
      // Ignore storage access errors
    }
    return DEFAULT_CURRENCY;
  });

  const user = expressUser ?? googleProfile;
  const authSource: 'express' | 'google' | null = expressUser
    ? 'express'
    : googleProfile
      ? 'google'
      : null;
  const authLoading = expressAuthLoading || !authReady;

  const setCurrency = useCallback(
    (code: CurrencyCode) => {
      if (!isValidCurrencyCode(code)) return;
      const normalized = code.toUpperCase() as CurrencyCode;
      setCurrencyState(normalized);
      try {
        localStorage.setItem(CURRENCY_KEY, normalized);
      } catch {
        // Ignore storage quota issues
      }
      if (firebaseUser?.emailVerified) {
        void saveCloudCurrency(firebaseUser.uid, normalized).catch(() => {
          // Non-blocking background sync
        });
      }
    },
    [firebaseUser, saveCloudCurrency],
  );

  const formatPrice = useCallback(
    (amountInr: number) => formatCurrencyAmount(amountInr, currency),
    [currency],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'neutral') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast],
  );

  const apiFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (authToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      if (!headers.has('X-Requested-With')) {
        headers.set('X-Requested-With', 'XMLHttpRequest');
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers, credentials: 'include' });
    },
    [authToken],
  );

  const refreshProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products');
      if (res.ok) {
        const data = (await res.json()) as { products: Product[] };
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
      }
    } catch {
      // Keep bundled catalog fallback if offline
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  // Hydrate user session from HttpOnly cookie on initial load
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { credentials: 'include' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          user: UserProfile | null;
          token?: string;
          addresses?: Address[];
          cart?: CartItem[];
          wishlist?: string[];
        };
        if (active && data.user) {
          setExpressUser(data.user);
          if (data.token) setAuthToken(data.token);
          if (Array.isArray(data.addresses)) setAddresses(data.addresses);
          if (Array.isArray(data.cart) && data.cart.length > 0) {
            setCart(data.cart);
          }
          if (Array.isArray(data.wishlist) && data.wishlist.length > 0) {
            setWishlist(data.wishlist);
          }
        }
      } catch {
        // Guest session
      } finally {
        if (active) setExpressAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Hydrate Google/Firestore cloud account data once per verified UID transition
  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      hydratedFirebaseUidRef.current = null;
      setGoogleProfile(null);
      return;
    }
    if (hydratedFirebaseUidRef.current === firebaseUser.uid) return;
    hydratedFirebaseUidRef.current = firebaseUser.uid;

    let active = true;
    (async () => {
      const baseProfile: UserProfile = {
        id: firebaseUser.uid,
        fullName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'VÉLORA Client',
        email: firebaseUser.email || '',
        phone: firebaseUser.phoneNumber || '',
        role: 'customer',
        createdAt: firebaseUser.metadata.creationTime || new Date().toISOString(),
      };
      if (active) setGoogleProfile(baseProfile);

      try {
        const cloud = await loadCloudUserData(firebaseUser.uid);
        if (!active) return;

        if (cloud.privateInfo) {
          setGoogleProfile({
            ...baseProfile,
            fullName: cloud.privateInfo.fullName || baseProfile.fullName,
            email: cloud.privateInfo.email || baseProfile.email,
            phone: cloud.privateInfo.phone || baseProfile.phone,
          });
          if (isValidCurrencyCode(cloud.privateInfo.preferredCurrency)) {
            const normalized = cloud.privateInfo.preferredCurrency.toUpperCase() as CurrencyCode;
            setCurrencyState(normalized);
            try {
              localStorage.setItem(CURRENCY_KEY, normalized);
            } catch {
              // Ignore storage issues
            }
          }
        }

        if (!expressUser) {
          if (cloud.addresses.length > 0) {
            setAddresses(cloud.addresses);
          }
          if (cloud.cart.length > 0) {
            setCart((prev) => (prev.length > 0 ? prev : cloud.cart));
          }
          if (cloud.wishlist.length > 0) {
            setWishlist((prev) => Array.from(new Set([...prev, ...cloud.wishlist])));
          }
        }
      } catch {
        // Keep basic Google session usable if cloud read fails temporarily
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, expressUser, firebaseUser, loadCloudUserData]);

  // Persist guest cart/wishlist locally
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // Ignore storage quota issues
    }
  }, [wishlist]);

  const syncCartRemote = useCallback(
    async (nextCart: CartItem[]) => {
      if (expressUser) {
        try {
          await apiFetch('/api/cart', {
            method: 'PUT',
            body: JSON.stringify({ items: nextCart }),
          });
        } catch {
          // Non-blocking sync
        }
      }
      if (firebaseUser?.emailVerified) {
        try {
          await syncCloudCart(firebaseUser.uid, nextCart);
        } catch {
          // Non-blocking sync
        }
      }
    },
    [apiFetch, expressUser, firebaseUser, syncCloudCart],
  );

  const syncWishlistRemote = useCallback(
    async (nextWishlist: string[], changedProductId?: string, saved?: boolean) => {
      if (expressUser) {
        try {
          await apiFetch('/api/wishlist', {
            method: 'PUT',
            body: JSON.stringify({ productIds: nextWishlist }),
          });
        } catch {
          // Non-blocking sync
        }
      }
      if (firebaseUser?.emailVerified && changedProductId !== undefined && saved !== undefined) {
        try {
          await setCloudWishlistItem(firebaseUser.uid, changedProductId, saved);
        } catch {
          // Non-blocking sync
        }
      }
    },
    [apiFetch, expressUser, firebaseUser, setCloudWishlistItem],
  );

  const addToCart = useCallback(
    (product: Product, size: string, colorName: string, quantity = 1) => {
      const matchedColor =
        product.colors.find((c) => c.name === colorName) ??
        product.colors[0] ?? { name: 'Obsidian Black', hex: '#111111' };
      const primaryImage = product.images[0] ?? {
        url: '',
        focalPosition: 'center',
        label: 'Studio',
      };

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (i) =>
            i.productId === product.id &&
            i.size === size &&
            i.color === matchedColor.name,
        );
        let next: CartItem[];
        if (existingIdx >= 0) {
          next = prev.map((item, idx) =>
            idx === existingIdx
              ? { ...item, quantity: Math.min(10, item.quantity + quantity) }
              : item,
          );
        } else {
          next = [
            ...prev,
            {
              productId: product.id,
              slug: product.slug,
              name: product.name,
              priceInr: product.priceInr,
              discountPriceInr: product.discountPriceInr,
              size,
              color: matchedColor.name,
              colorHex: matchedColor.hex,
              quantity: Math.max(1, Math.min(10, quantity)),
              imageUrl: primaryImage.url,
              focalPosition: primaryImage.focalPosition,
              category: product.category,
            },
          ];
        }
        void syncCartRemote(next);
        return next;
      });
      setIsCartDrawerOpen(true);
      showToast(`Added ${product.name} (${size}) to your bag`, 'success');
    },
    [showToast, syncCartRemote],
  );

  const updateCartQuantity = useCallback(
    (productId: string, size: string, color: string, quantity: number) => {
      setCart((prev) => {
        const next =
          quantity <= 0
            ? prev.filter(
                (i) => !(i.productId === productId && i.size === size && i.color === color),
              )
            : prev.map((i) =>
                i.productId === productId && i.size === size && i.color === color
                  ? { ...i, quantity: Math.min(10, quantity) }
                  : i,
              );
        void syncCartRemote(next);
        return next;
      });
    },
    [syncCartRemote],
  );

  const removeFromCart = useCallback(
    (productId: string, size: string, color: string) => {
      setCart((prev) => {
        const next = prev.filter(
          (i) => !(i.productId === productId && i.size === size && i.color === color),
        );
        void syncCartRemote(next);
        return next;
      });
      showToast('Item removed from bag');
    },
    [showToast, syncCartRemote],
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setPromoCode('');
    void syncCartRemote([]);
  }, [syncCartRemote]);

  const toggleWishlist = useCallback(
    (productId: string, productName?: string) => {
      setWishlist((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        void syncWishlistRemote(next, productId, !exists);
        showToast(
          exists
            ? `Removed ${productName ?? 'piece'} from wishlist`
            : `Saved ${productName ?? 'piece'} to wishlist`,
          exists ? 'neutral' : 'success',
        );
        return next;
      });
    },
    [showToast, syncWishlistRemote],
  );

  const isInWishlist = useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist],
  );

  const setAuthSession = useCallback(
    (payload: {
      user: UserProfile | null;
      token?: string | null;
      addresses?: Address[];
      cart?: CartItem[];
      wishlist?: string[];
    }) => {
      if (authSource === 'google' && payload.user && !payload.token) {
        setGoogleProfile(payload.user);
        return;
      }
      setExpressUser(payload.user);
      if (payload.token !== undefined) setAuthToken(payload.token);
      if (payload.addresses) setAddresses(payload.addresses);
      if (payload.user) {
        // Merge guest cart/wishlist with account state
        if (payload.cart && payload.cart.length > 0 && cart.length === 0) {
          setCart(payload.cart);
        } else if (cart.length > 0) {
          void apiFetch('/api/cart', {
            method: 'PUT',
            body: JSON.stringify({ items: cart }),
          });
        }
        if (payload.wishlist && payload.wishlist.length > 0) {
          const mergedWishlist = Array.from(new Set([...wishlist, ...payload.wishlist]));
          setWishlist(mergedWishlist);
        }
      }
    },
    [apiFetch, authSource, cart, wishlist],
  );

  const signOut = useCallback(async () => {
    try {
      await apiFetch('/api/auth/signout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    try {
      await signOutFirebase();
    } catch {
      // Clear local state regardless
    }
    hydratedFirebaseUidRef.current = null;
    setExpressUser(null);
    setGoogleProfile(null);
    setAuthToken(null);
    setAddresses([]);
    showToast('Signed out of your VÉLORA account');
  }, [apiFetch, showToast, signOutFirebase]);

  const value = useMemo<StoreContextValue>(
    () => ({
      products,
      productsLoading,
      refreshProducts,
      user,
      authSource,
      authLoading,
      authToken,
      addresses,
      setAddresses,
      cart,
      wishlist,
      promoCode,
      setPromoCode,
      isCartDrawerOpen,
      setIsCartDrawerOpen,
      isSearchOpen,
      setIsSearchOpen,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isInWishlist,
      setAuthSession,
      signOut,
      apiFetch,
      toasts,
      showToast,
      dismissToast,
      currency,
      setCurrency,
      formatPrice,
    }),
    [
      products,
      productsLoading,
      refreshProducts,
      user,
      authSource,
      authLoading,
      authToken,
      addresses,
      cart,
      wishlist,
      promoCode,
      isCartDrawerOpen,
      isSearchOpen,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isInWishlist,
      setAuthSession,
      signOut,
      apiFetch,
      toasts,
      showToast,
      dismissToast,
      currency,
      setCurrency,
      formatPrice,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
