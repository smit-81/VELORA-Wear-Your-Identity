import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Database, Edit2, Lock, LogOut, Mail, Package, Plus, RefreshCw, ShoppingBag, Trash2, Users } from 'lucide-react';
import { SeoHead } from '../components/SeoHead.tsx';
import {
  type CloudAdminSnapshot,
  FIREBASE_ADMIN_EMAIL,
  useFirebase,
} from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { INITIAL_PRODUCTS } from '../data/catalog.ts';
import type { EmailLogEntry, EmailProvider, Order, OrderStatus, Product, ProductCategory, UserProfile } from '../types/index.ts';

const FIRESTORE_SCHEMA_COLLECTIONS = [
  { path: '/admins/{adminUid}', scope: 'Server-managed', desc: 'Verified admin role markers' },
  { path: '/users/{userId}/public/{docId}', scope: 'Owner / Admin', desc: 'Public display name profile' },
  { path: '/users/{userId}/private/{docId}', scope: 'Owner / Admin', desc: 'Private PII & currency preference' },
  { path: '/users/{userId}/cart/{itemId}', scope: 'Owner / Admin', desc: 'Cloud-synced shopping bag items' },
  { path: '/users/{userId}/wishlist/{productId}', scope: 'Owner / Admin', desc: 'Saved wishlist piece references' },
  { path: '/users/{userId}/addresses/{addressId}', scope: 'Owner / Admin', desc: 'Saved domestic & international addresses' },
  { path: '/users/{userId}/orders/{orderId}', scope: 'Immutable · Owner', desc: 'Placed order history records' },
  { path: '/users/{userId}/notifications/{id}', scope: 'Immutable · Owner', desc: 'Welcome & order confirmation updates' },
  { path: '/products/{productId}', scope: 'Public read · Admin write', desc: 'Master product catalog mirror' },
  { path: '/reviews/{reviewId}', scope: 'Public read · Verified create', desc: 'Customer product impressions' },
  { path: '/contact_messages/{messageId}', scope: 'Verified create · Admin read', desc: 'Client concierge inquiries' },
  { path: '/newsletter/{subscriberId}', scope: 'Verified create · Admin read', desc: 'Private dispatch subscribers' },
];

interface AdminDashboardData {
  kpis: {
    totalSalesInr: number;
    totalOrders: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
  };
  categorySales: Record<string, number>;
  orders: Order[];
  customers: (UserProfile & { orderCount: number })[];
  products: Product[];
}

export const AdminDashboardPage: React.FC = () => {
  const { refreshProducts, showToast, formatPrice, currency } = useStore();
  const {
    firebaseUser,
    isFirebaseAdmin,
    signInWithGoogle,
    syncCatalogToCloud,
    loadCloudAdminSnapshot,
    resolveContactMessageCloud,
  } = useFirebase();
  const [statusLoading, setStatusLoading] = useState(true);
  const [claimed, setClaimed] = useState(false);
  const [isAuthed, setIsAuthed] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'customers' | 'emails' | 'database'>('overview');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [emailData, setEmailData] = useState<{
    providerStatus: { configured: boolean; provider: EmailProvider; fromAddress: string };
    emails: EmailLogEntry[];
  } | null>(null);
  const [cloudSnapshot, setCloudSnapshot] = useState<CloudAdminSnapshot | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncingCatalog, setSyncingCatalog] = useState(false);

  // Add/Edit Product form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSubtitle, setProdSubtitle] = useState('');
  const [prodGender, setProdGender] = useState<'men' | 'women'>('women');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Dresses');
  const [prodPrice, setProdPrice] = useState('5999');
  const [prodDiscount, setProdDiscount] = useState('');
  const [prodStock, setProdStock] = useState('25');

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (adminToken) headers.set('Authorization', `Bearer ${adminToken}`);
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers, credentials: 'include' });
    },
    [adminToken],
  );

  const loadDashboard = useCallback(async () => {
    const [res, mailRes] = await Promise.all([
      adminFetch('/api/admin/dashboard'),
      adminFetch('/api/admin/emails'),
    ]);
    if (res.ok) {
      const payload = (await res.json()) as AdminDashboardData;
      setData(payload);
    }
    if (mailRes.ok) {
      const mailPayload = (await mailRes.json()) as {
        providerStatus: { configured: boolean; provider: EmailProvider; fromAddress: string };
        emails: EmailLogEntry[];
      };
      setEmailData(mailPayload);
    }
  }, [adminFetch]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/bootstrap-status', { credentials: 'include' });
        if (res.ok) {
          const st = (await res.json()) as { claimed: boolean; isAuthenticated: boolean };
          setClaimed(st.claimed);
          setIsAuthed(st.isAuthenticated);
          if (st.isAuthenticated) {
            await loadDashboard();
          }
        }
      } finally {
        setStatusLoading(false);
      }
    })();
  }, [loadDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = claimed ? '/api/admin/login' : '/api/admin/claim';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ passcode }),
    });
    const payload = (await res.json()) as { token?: string; error?: string };
    if (!res.ok || !payload.token) {
      setAuthError(payload.error || 'Admin authorization failed.');
      return;
    }
    setAdminToken(payload.token);
    setClaimed(true);
    setIsAuthed(true);
    setPasscode('');
    showToast('Atelier Admin Console unlocked.', 'success');
  };

  useEffect(() => {
    if (isAuthed) {
      void loadDashboard();
    }
  }, [isAuthed, loadDashboard]);

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: prodName,
      subtitle: prodSubtitle,
      gender: prodGender,
      category: prodCategory,
      priceInr: Number(prodPrice),
      discountPriceInr: prodDiscount ? Number(prodDiscount) : null,
      stock: Number(prodStock),
    };
    const url = editingId ? `/api/admin/products/${editingId}` : '/api/admin/products';
    const method = editingId ? 'PUT' : 'POST';
    const res = await adminFetch(url, { method, body: JSON.stringify(body) });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      showToast(err.error || 'Failed to save product.', 'error');
      return;
    }
    showToast(editingId ? 'Product updated.' : 'Product added to catalog.', 'success');
    setEditingId(null);
    setProdName('');
    setProdSubtitle('');
    setProdPrice('5999');
    setProdDiscount('');
    setProdStock('25');
    await loadDashboard();
    await refreshProducts();
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await adminFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Product removed from catalog.');
      await loadDashboard();
      await refreshProducts();
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    const res = await adminFetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Order status updated to ${status}.`, 'success');
      await loadDashboard();
    }
  };

  const handleLogout = async () => {
    await adminFetch('/api/admin/logout', { method: 'POST' });
    setIsAuthed(false);
    setAdminToken(null);
    setData(null);
  };

  const refreshCloudSnapshot = useCallback(async () => {
    if (!isFirebaseAdmin) return;
    setCloudLoading(true);
    try {
      const snap = await loadCloudAdminSnapshot();
      setCloudSnapshot(snap);
    } catch {
      showToast('Could not load cloud database snapshot.', 'error');
    } finally {
      setCloudLoading(false);
    }
  }, [isFirebaseAdmin, loadCloudAdminSnapshot, showToast]);

  useEffect(() => {
    if (isAuthed && tab === 'database' && isFirebaseAdmin) {
      void refreshCloudSnapshot();
    }
  }, [isAuthed, tab, isFirebaseAdmin, refreshCloudSnapshot]);

  const handleSyncCatalog = async () => {
    setSyncingCatalog(true);
    try {
      const count = await syncCatalogToCloud(data?.products || INITIAL_PRODUCTS);
      showToast(`Synced ${count} catalog pieces to Firestore.`, 'success');
      await refreshCloudSnapshot();
    } catch {
      showToast('Catalog sync requires verified admin Google access.', 'error');
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleToggleMessageStatus = async (id: string, current: 'open' | 'resolved') => {
    const next = current === 'open' ? 'resolved' : 'open';
    try {
      await resolveContactMessageCloud(id, next);
      setCloudSnapshot((prev) =>
        prev
          ? {
              ...prev,
              contactMessages: prev.contactMessages.map((m) =>
                m.id === id ? { ...m, status: next } : m,
              ),
            }
          : prev,
      );
      showToast(`Inquiry marked as ${next}.`, 'success');
    } catch {
      showToast('Failed to update inquiry status.', 'error');
    }
  };

  if (statusLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center text-sm text-[#444444]">
        Verifying admin console access...
      </div>
    );
  }

  if (!isAuthed) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <SeoHead title="Admin Console" />
        <div className="border border-black/15 bg-[#F5F5F5] p-8">
          <Lock className="h-6 w-6 text-[#111111]" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#444444]">
            Role-Based Protected Area
          </p>
          <h1 className="mt-1 font-editorial text-3xl text-[#111111]">
            {claimed ? 'Atelier Admin Sign In' : 'Claim First-Run Admin Access'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#444444]">
            {claimed
              ? 'Enter your atelier admin passcode to manage products, inventory, orders, and sales analytics.'
              : 'Set an admin passcode (6+ characters) to initialize and lock role-based admin access for this VÉLORA store.'}
          </p>

          {authError && (
            <div className="mt-4 border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-pass" className="block text-xs font-medium text-[#444444]">
                Admin Passcode
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                minLength={6}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Minimum 6 characters"
                className="mt-1.5 w-full border border-black/20 bg-white px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-11 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
            >
              {claimed ? 'Unlock Admin Console' : 'Claim & Unlock Console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const maxCatSale = data
    ? Math.max(1, ...Object.values(data.categorySales))
    : 1;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 sm:py-14">
      <SeoHead title="Admin Dashboard" />

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
            VÉLORA Operations
          </p>
          <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Admin Dashboard</h1>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex h-10 items-center gap-2 border border-black/20 px-4 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Lock Console
        </button>
      </div>

      {/* KPI Strip */}
      {data && (
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="border border-black/10 bg-[#F5F5F5] p-5">
            <p className="text-xs uppercase tracking-wider text-[#444444]">Total Sales</p>
            <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
              {formatPrice(data.kpis.totalSalesInr)}
            </p>
          </div>
          <div className="border border-black/10 bg-[#F5F5F5] p-5">
            <p className="text-xs uppercase tracking-wider text-[#444444]">Total Orders</p>
            <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
              {data.kpis.totalOrders}
            </p>
          </div>
          <div className="border border-black/10 bg-[#F5F5F5] p-5">
            <p className="text-xs uppercase tracking-wider text-[#444444]">Total Customers</p>
            <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
              {data.kpis.totalCustomers}
            </p>
          </div>
          <div className="border border-black/10 bg-[#F5F5F5] p-5">
            <p className="text-xs uppercase tracking-wider text-[#444444]">Catalog Pieces</p>
            <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
              {data.kpis.totalProducts}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-black/10 pb-4">
        {[
          { id: 'overview', label: 'Sales Reports', icon: BarChart3 },
          { id: 'products', label: 'Products & Inventory', icon: ShoppingBag },
          { id: 'orders', label: 'Orders', icon: Package },
          { id: 'customers', label: 'Customers', icon: Users },
          { id: 'emails', label: 'Email Dispatch', icon: Mail },
          { id: 'database', label: 'Cloud Database', icon: Database },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium uppercase tracking-wider transition-colors ${
                tab === item.id
                  ? 'bg-[#111111] text-white'
                  : 'bg-[#F5F5F5] text-[#444444] hover:text-[#111111]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {data && tab === 'overview' && (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 border border-black/10 p-6">
            <h2 className="font-editorial text-2xl text-[#111111]">Revenue by Category</h2>
            <div className="mt-6 space-y-4">
              {Object.entries(data.categorySales).map(([cat, amount]) => {
                const widthPct = Math.max(8, Math.round((amount / maxCatSale) * 100));
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-[#111111]">{cat}</span>
                      <span className="tabular-nums text-[#444444]">{formatPrice(amount)}</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full bg-[#F5F5F5]">
                      <div className="h-full bg-[#111111]" style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 border border-black/10 p-6">
            <h2 className="font-editorial text-2xl text-[#111111]">Low Stock Watch</h2>
            <p className="mt-1 text-xs text-[#444444]">
              Pieces with fewer than 12 units remaining
            </p>
            <ul className="mt-4 divide-y divide-black/10 text-sm">
              {data.products
                .filter((p) => p.stock < 12)
                .slice(0, 6)
                .map((p) => (
                  <li key={p.id} className="flex justify-between py-2.5">
                    <span className="truncate pr-3 text-[#111111]">{p.name}</span>
                    <span className="font-mono-num text-xs font-semibold text-[#111111]">
                      {p.stock} left
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}

      {data && tab === 'products' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProduct}
            className="lg:col-span-4 border border-black/10 bg-[#F5F5F5] p-6 space-y-4 self-start"
          >
            <h2 className="font-editorial text-2xl text-[#111111] flex items-center gap-2">
              <Plus className="h-4 w-4" />
              {editingId ? 'Edit Product' : 'Add New Product'}
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#444444]">Product Name *</label>
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Merino Tailored Coat"
                className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#444444]">Subtitle</label>
              <input
                type="text"
                value={prodSubtitle}
                onChange={(e) => setProdSubtitle(e.target.value)}
                placeholder="100% Virgin Wool"
                className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#444444]">Department</label>
                <select
                  value={prodGender}
                  onChange={(e) => setProdGender(e.target.value as 'men' | 'women')}
                  className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
                >
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#444444]">Category</label>
                <select
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                  className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
                >
                  {[
                    'T-Shirts',
                    'Shirts',
                    'Jeans',
                    'Trousers',
                    'Jackets',
                    'Hoodies',
                    'Sneakers',
                    'Dresses',
                    'Tops',
                    'Skirts',
                    'Handbags',
                  ].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#444444]">Price (₹ INR)</label>
                <input
                  type="number"
                  required
                  min={100}
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#444444]">Sale Price</label>
                <input
                  type="number"
                  min={0}
                  value={prodDiscount}
                  onChange={(e) => setProdDiscount(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#444444]">Stock</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  className="mt-1 w-full border border-black/20 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="h-11 flex-1 bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
              >
                {editingId ? 'Update Product' : 'Add Product'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setProdName('');
                    setProdSubtitle('');
                  }}
                  className="h-11 border border-black/20 bg-white px-4 text-xs"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 overflow-x-auto border border-black/10">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/15 bg-[#F5F5F5] text-[#444444] uppercase">
                <tr>
                  <th className="p-3.5">SKU</th>
                  <th className="p-3.5">Product</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Price</th>
                  <th className="p-3.5">Stock</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.products.map((p) => (
                  <tr key={p.id}>
                    <td className="p-3.5 font-mono-num text-[#444444]">{p.sku}</td>
                    <td className="p-3.5 font-medium text-[#111111]">{p.name}</td>
                    <td className="p-3.5 text-[#444444]">
                      {p.gender} · {p.category}
                    </td>
                    <td className="p-3.5 tabular-nums font-medium">{formatPrice(p.priceInr)}</td>
                    <td className="p-3.5 tabular-nums">{p.stock}</td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        aria-label={`Edit ${p.name}`}
                        onClick={() => {
                          setEditingId(p.id);
                          setProdName(p.name);
                          setProdSubtitle(p.subtitle);
                          setProdGender(p.gender);
                          setProdCategory(p.category);
                          setProdPrice(String(p.priceInr));
                          setProdDiscount(p.discountPriceInr ? String(p.discountPriceInr) : '');
                          setProdStock(String(p.stock));
                        }}
                        className="mr-3 text-[#444444] hover:text-[#111111]"
                      >
                        <Edit2 className="inline h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${p.name}`}
                        onClick={() => handleDeleteProduct(p.id)}
                        className="text-[#444444] hover:text-red-700"
                      >
                        <Trash2 className="inline h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && tab === 'orders' && (
        <div className="mt-8 overflow-x-auto border border-black/10">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-black/15 bg-[#F5F5F5] text-[#444444] uppercase">
              <tr>
                <th className="p-4">Order ID</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Items</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Total</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {data.orders.map((order) => (
                <tr key={order.id}>
                  <td className="p-4 font-mono-num font-semibold text-[#111111]">
                    {order.orderNumber}
                  </td>
                  <td className="p-4">
                    <p className="font-medium text-[#111111]">{order.customerName}</p>
                    <p className="text-[#444444]">{order.customerEmail}</p>
                  </td>
                  <td className="p-4 tabular-nums">{order.items.length} pcs</td>
                  <td className="p-4">{order.paymentStatus}</td>
                  <td className="p-4 font-semibold tabular-nums">{formatPrice(order.totalInr)}</td>
                  <td className="p-4">
                    <select
                      aria-label={`Status for ${order.orderNumber}`}
                      value={order.status}
                      onChange={(e) =>
                        handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                      }
                      className="border border-black/20 bg-white px-2.5 py-1.5 text-xs focus:outline-none"
                    >
                      {[
                        'Confirmed',
                        'Packed',
                        'Shipped',
                        'Out for Delivery',
                        'Delivered',
                        'Cancelled',
                      ].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'customers' && (
        <div className="mt-8 overflow-x-auto border border-black/10">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-black/15 bg-[#F5F5F5] text-[#444444] uppercase">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Phone</th>
                <th className="p-4">Orders</th>
                <th className="p-4">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {data.customers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#444444]">
                    Registered customer accounts will appear here as clients sign up.
                  </td>
                </tr>
              ) : (
                data.customers.map((c) => (
                  <tr key={c.id}>
                    <td className="p-4 font-medium text-[#111111]">{c.fullName}</td>
                    <td className="p-4 text-[#444444]">{c.email}</td>
                    <td className="p-4 text-[#444444]">{c.phone}</td>
                    <td className="p-4 tabular-nums">{c.orderCount}</td>
                    <td className="p-4 text-[#444444]">
                      {new Date(c.createdAt).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'emails' && (
        <div className="mt-8 space-y-6">
          <div className="border border-black/10 bg-[#F5F5F5] p-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
                Outgoing Email Provider
              </p>
              <p className="mt-1 text-sm font-medium text-[#111111]">
                {emailData?.providerStatus.configured
                  ? `Active (${emailData.providerStatus.provider.toUpperCase()}) · From: ${emailData.providerStatus.fromAddress}`
                  : 'Preview Mode — Live inbox delivery requires RESEND_API_KEY or SMTP secrets'}
              </p>
            </div>
            <span className="inline-block border border-black/20 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#111111] self-start sm:self-auto">
              {emailData?.providerStatus.configured ? 'Live' : 'Preview'}
            </span>
          </div>

          <div className="overflow-x-auto border border-black/10">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/15 bg-[#F5F5F5] text-[#444444] uppercase">
                <tr>
                  <th className="p-4">Recipient</th>
                  <th className="p-4">Subject</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Provider</th>
                  <th className="p-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {!emailData || emailData.emails.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#444444]">
                      Welcome emails will appear here whenever a customer creates an account.
                    </td>
                  </tr>
                ) : (
                  emailData.emails.map((mail) => (
                    <tr key={mail.id}>
                      <td className="p-4">
                        <p className="font-medium text-[#111111]">{mail.toName}</p>
                        <p className="text-[#444444]">{mail.toEmail}</p>
                      </td>
                      <td className="p-4 text-[#111111]">{mail.subject}</td>
                      <td className="p-4 font-semibold uppercase">
                        {mail.status}
                      </td>
                      <td className="p-4 uppercase text-[#444444]">{mail.provider}</td>
                      <td className="p-4 text-[#444444]">
                        {new Date(mail.createdAt).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'database' && (
        <div className="mt-8 space-y-8">
          {/* Firebase Admin Auth & Catalog Sync Bar */}
          <div className="border border-black/10 bg-[#F5F5F5] p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
                Firestore Cloud Database · 12 Collections
              </p>
              <p className="mt-1 text-sm font-medium text-[#111111]">
                {isFirebaseAdmin
                  ? `Connected as verified admin (${firebaseUser?.email})`
                  : `Sign in with Google admin (${FIREBASE_ADMIN_EMAIL}) to sync catalog and inspect client inquiries`}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {!isFirebaseAdmin ? (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await signInWithGoogle(currency);
                    } catch {
                      showToast('Google sign-in was cancelled or blocked.', 'error');
                    }
                  }}
                  className="inline-flex h-10 items-center gap-2 bg-[#111111] px-5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
                >
                  <Database className="h-3.5 w-3.5" />
                  Connect Google Admin
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cloudLoading}
                    onClick={() => void refreshCloudSnapshot()}
                    className="inline-flex h-10 items-center gap-2 border border-black/20 bg-white px-4 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${cloudLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    disabled={syncingCatalog}
                    onClick={() => void handleSyncCatalog()}
                    className="inline-flex h-10 items-center gap-2 bg-[#111111] px-5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {syncingCatalog ? 'Syncing Catalog...' : 'Sync Catalog to Firestore'}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Live Counts when Firebase Admin is connected */}
          {isFirebaseAdmin && cloudSnapshot && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="border border-black/10 p-5">
                <p className="text-xs uppercase tracking-wider text-[#444444]">Cloud Products</p>
                <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
                  {cloudSnapshot.productCount}
                </p>
              </div>
              <div className="border border-black/10 p-5">
                <p className="text-xs uppercase tracking-wider text-[#444444]">Cloud Reviews</p>
                <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
                  {cloudSnapshot.reviewCount}
                </p>
              </div>
              <div className="border border-black/10 p-5">
                <p className="text-xs uppercase tracking-wider text-[#444444]">Concierge Inquiries</p>
                <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
                  {cloudSnapshot.contactMessages.length}
                </p>
              </div>
              <div className="border border-black/10 p-5">
                <p className="text-xs uppercase tracking-wider text-[#444444]">Newsletter Subscribers</p>
                <p className="mt-2 font-editorial text-3xl text-[#111111] tabular-nums">
                  {cloudSnapshot.newsletterSubscribers.length}
                </p>
              </div>
            </div>
          )}

          {/* Live Inquiries & Newsletter Preview */}
          {isFirebaseAdmin && cloudSnapshot && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8 border border-black/10 overflow-x-auto">
                <div className="border-b border-black/10 bg-[#F5F5F5] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Cloud Contact Inquiries
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/10 text-[#444444] uppercase">
                    <tr>
                      <th className="p-3.5">Client</th>
                      <th className="p-3.5">Topic & Message</th>
                      <th className="p-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/10">
                    {cloudSnapshot.contactMessages.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-6 text-center text-[#444444]">
                          No cloud contact inquiries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      cloudSnapshot.contactMessages.map((msg) => (
                        <tr key={msg.id}>
                          <td className="p-3.5 align-top">
                            <p className="font-medium text-[#111111]">{msg.name}</p>
                            <p className="text-[#444444]">{msg.email}</p>
                          </td>
                          <td className="p-3.5 align-top">
                            <p className="font-medium text-[#111111]">{msg.subject}</p>
                            <p className="mt-0.5 text-[#444444] line-clamp-2">{msg.message}</p>
                          </td>
                          <td className="p-3.5 align-top whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void handleToggleMessageStatus(msg.id, msg.status)}
                              className={`border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${
                                msg.status === 'resolved'
                                  ? 'border-black/20 bg-[#F5F5F5] text-[#444444]'
                                  : 'border-[#111111] bg-[#111111] text-white'
                              }`}
                            >
                              {msg.status}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-4 border border-black/10">
                <div className="border-b border-black/10 bg-[#F5F5F5] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#111111]">
                  Cloud Newsletter Dispatch
                </div>
                <ul className="divide-y divide-black/10 text-xs">
                  {cloudSnapshot.newsletterSubscribers.length === 0 ? (
                    <li className="p-6 text-center text-[#444444]">
                      No verified cloud subscribers yet.
                    </li>
                  ) : (
                    cloudSnapshot.newsletterSubscribers.map((sub) => (
                      <li key={sub.id} className="flex items-center justify-between gap-2 p-3.5">
                        <span className="truncate font-medium text-[#111111]">{sub.email}</span>
                        <span className="text-[#444444] whitespace-nowrap">
                          {new Date(sub.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          )}

          {/* 12-Collection Blueprint Table */}
          <div className="overflow-x-auto border border-black/10">
            <div className="border-b border-black/10 bg-[#F5F5F5] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#111111]">
              Active Firestore Collection Blueprint
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 text-[#444444] uppercase">
                <tr>
                  <th className="p-3.5">Collection Path</th>
                  <th className="p-3.5">Access Policy</th>
                  <th className="p-3.5">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {FIRESTORE_SCHEMA_COLLECTIONS.map((col) => (
                  <tr key={col.path}>
                    <td className="p-3.5 font-mono text-[11px] font-medium text-[#111111]">
                      {col.path}
                    </td>
                    <td className="p-3.5 text-[#444444] whitespace-nowrap">{col.scope}</td>
                    <td className="p-3.5 text-[#444444]">{col.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
