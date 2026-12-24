import React, { useEffect, useState } from 'react';
import { ChevronDown, LogOut, Mail, MapPin, Package, Plus, RefreshCw, Trash2, Truck, User } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { OrderTrackerBar } from '../components/OrderTrackerBar.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { type CloudNotification, useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { Address, EmailLogEntry, Order, UserProfile, WelcomeEmailResult } from '../types/index.ts';
import {
  getCountryByCurrency,
  getCountryConfig,
  normalizePostalCodeForStorage,
  SHIPPING_COUNTRIES,
  validatePhone,
  validatePostalCode,
} from '../utils/commerce.ts';

const formatDeliveryMethod = (method: Order['deliveryMethod']) => {
  if (method === 'express') return 'Express Air';
  if (method === 'sameday') return 'Same-Day Concierge';
  return 'Standard Tracked';
};

const extractOrderNumberFromSubject = (subject: string): string | null => {
  const match = subject.match(/VLR-\d{4}-\d+/i);
  return match ? match[0].toUpperCase() : null;
};

const OrderInlineSummary: React.FC<{
  order: Order;
  formatPrice: (inr: number) => string;
  compact?: boolean;
}> = ({ order, formatPrice, compact = true }) => (
  <div className="mt-3 space-y-3 border-t border-black/10 pt-3">
    <OrderTrackerBar status={order.status} compact={compact} />

    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 text-[11px] text-[#444444]">
      <div>
        <span className="uppercase tracking-wider block text-[#666666]">Waybill / Tracking</span>
        <span className="font-mono-num font-semibold text-[#111111]">{order.trackingCode}</span>
      </div>
      <div>
        <span className="uppercase tracking-wider block text-[#666666]">Delivery</span>
        <span className="font-medium text-[#111111]">
          {formatDeliveryMethod(order.deliveryMethod)} · {order.estimatedDelivery}
        </span>
      </div>
      <div>
        <span className="uppercase tracking-wider block text-[#666666]">Payment</span>
        <span className="font-medium text-[#111111]">
          {order.paymentStatus} ({order.paymentMethod.toUpperCase()})
        </span>
      </div>
      <div>
        <span className="uppercase tracking-wider block text-[#666666]">Shipping To</span>
        <span className="font-medium text-[#111111]">
          {order.shippingAddress.city}, {order.shippingAddress.state}
          {order.shippingAddress.country ? `, ${order.shippingAddress.country}` : ''}
        </span>
      </div>
    </div>

    <ul className="divide-y divide-black/10 border-t border-black/10 text-xs">
      {order.items.map((item, idx) => (
        <li key={idx} className="flex justify-between gap-2 py-2">
          <span className="text-[#444444]">
            <strong className="font-medium text-[#111111]">{item.name}</strong> ({item.color},{' '}
            {item.size}) × {item.quantity}
          </span>
          <span className="font-semibold tabular-nums text-[#111111] whitespace-nowrap">
            {formatPrice(item.unitPriceInr * item.quantity)}
          </span>
        </li>
      ))}
    </ul>

    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-2.5 text-xs">
      <div className="text-[#444444] tabular-nums">
        Subtotal {formatPrice(order.subtotalInr)}
        {order.discountInr > 0 ? ` · Discount -${formatPrice(order.discountInr)}` : ''} · Shipping{' '}
        {order.shippingInr === 0 ? 'Complimentary' : formatPrice(order.shippingInr)} ·{' '}
        <strong className="text-[#111111]">Total {formatPrice(order.totalInr)}</strong>
      </div>
      <Link
        to={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
        className="inline-flex items-center gap-1.5 bg-[#111111] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
      >
        <Truck className="h-3.5 w-3.5" />
        Track Order
      </Link>
    </div>
  </div>
);

const AccountShell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { user, authLoading, signOut } = useStore();
  const location = useLocation();
  const navigate = useNavigate();

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-20 text-center text-sm text-[#444444]">
        Loading your client account...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/signin" replace />;
  }

  const navItems = [
    { label: 'Overview', to: '/account' },
    { label: 'My Orders', to: '/account/orders' },
    { label: 'My Profile', to: '/account/profile' },
    { label: 'Saved Addresses', to: '/account/addresses' },
    { label: 'Wishlist', to: '/wishlist' },
  ];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 sm:py-14">
      <SeoHead title={title} />
      <div className="border-b border-black/10 pb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
            Client Portal
          </p>
          <h1 className="mt-1 font-editorial text-4xl text-[#111111]">{title}</h1>
        </div>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            navigate('/');
          }}
          className="inline-flex h-10 items-center gap-2 border border-black/20 px-4 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111] self-start sm:self-auto"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav className="flex flex-row gap-2 overflow-x-auto pb-2 lg:flex-col lg:space-y-1">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-4 py-2.5 text-sm whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#111111] font-medium text-white'
                      : 'bg-[#F5F5F5] text-[#444444] hover:text-[#111111]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="lg:col-span-9">{children}</div>
      </div>
    </div>
  );
};

export const AccountDashboardPage: React.FC = () => {
  const { user, authSource, addresses, wishlist, apiFetch, formatPrice, showToast } = useStore();
  const { loadCloudOrders, loadUserNotifications } = useFirebase();
  const [orders, setOrders] = useState<Order[]>([]);
  const [cloudNotifications, setCloudNotifications] = useState<CloudNotification[]>([]);
  const [messages, setMessages] = useState<EmailLogEntry[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (authSource === 'google' && user) {
      let active = true;
      (async () => {
        try {
          const [cloudOrders, notifs] = await Promise.all([
            loadCloudOrders(user.id),
            loadUserNotifications(user.id),
          ]);
          if (active) {
            setOrders(cloudOrders);
            setCloudNotifications(notifs);
          }
        } catch {
          // Empty
        }
      })();
      return () => {
        active = false;
      };
    }
    if (authSource !== 'express') return;
    (async () => {
      try {
        const [ordersRes, msgsRes] = await Promise.all([
          apiFetch('/api/orders'),
          apiFetch('/api/account/messages'),
        ]);
        if (ordersRes.ok) {
          const data = (await ordersRes.json()) as { orders: Order[] };
          setOrders(data.orders || []);
        }
        if (msgsRes.ok) {
          const msgData = (await msgsRes.json()) as {
            messages: EmailLogEntry[];
            providerStatus?: { configured: boolean };
          };
          setMessages(msgData.messages || []);
          setEmailConfigured(Boolean(msgData.providerStatus?.configured));
        }
      } catch {
        // Empty
      }
    })();
  }, [apiFetch, authSource, loadCloudOrders, loadUserNotifications, user]);

  const latestMessage = messages[0] ?? null;

  const handleResendWelcome = async () => {
    setResending(true);
    try {
      const res = await apiFetch('/api/account/resend-welcome', { method: 'POST' });
      const data = (await res.json()) as {
        welcomeEmail?: WelcomeEmailResult;
        messageEntry?: EmailLogEntry;
        error?: string;
      };
      if (!res.ok) {
        showToast(data.error || 'Could not resend welcome email right now.', 'error');
        return;
      }
      if (data.messageEntry) {
        setMessages((prev) => [data.messageEntry!, ...prev]);
      }
      if (data.welcomeEmail?.status === 'sent') {
        showToast(`Welcome email sent to ${user?.email}.`, 'success');
      } else if (data.welcomeEmail?.status === 'failed') {
        showToast('Delivery failed. Check server email settings.', 'error');
      } else {
        showToast('Welcome email generated in preview mode.', 'neutral');
      }
    } catch {
      showToast('Network error while resending email.', 'error');
    } finally {
      setResending(false);
    }
  };

  return (
    <AccountShell title="My Account">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="border border-black/10 bg-[#F5F5F5] p-6">
          <User className="h-5 w-5 text-[#111111]" />
          <p className="mt-3 text-xs uppercase tracking-wider text-[#444444]">Client Profile</p>
          <p className="mt-1 text-lg font-semibold text-[#111111]">{user?.fullName}</p>
          <p className="text-xs text-[#444444]">{user?.email}</p>
          {authSource === 'google' && (
            <p className="mt-2 text-[11px] font-medium uppercase tracking-wider text-[#111111]">
              Google Account · Cloud Sync Active
            </p>
          )}
          <Link to="/account/profile" className="mt-4 inline-block text-xs font-semibold underline">
            Edit Profile
          </Link>
        </div>

        <div className="border border-black/10 bg-[#F5F5F5] p-6">
          <Package className="h-5 w-5 text-[#111111]" />
          <p className="mt-3 text-xs uppercase tracking-wider text-[#444444]">Orders Placed</p>
          <p className="mt-1 text-2xl font-semibold text-[#111111] tabular-nums">{orders.length}</p>
          <Link to="/account/orders" className="mt-4 inline-block text-xs font-semibold underline">
            View Order History
          </Link>
        </div>

        <div className="border border-black/10 bg-[#F5F5F5] p-6">
          <MapPin className="h-5 w-5 text-[#111111]" />
          <p className="mt-3 text-xs uppercase tracking-wider text-[#444444]">
            Saved Addresses · Wishlist
          </p>
          <p className="mt-1 text-lg font-semibold text-[#111111] tabular-nums">
            {addresses.length} Addresses · {wishlist.length} Saved
          </p>
          <Link to="/account/addresses" className="mt-4 inline-block text-xs font-semibold underline">
            Manage Addresses
          </Link>
        </div>
      </div>

      {/* Welcome / Account Confirmation Email Card */}
      {authSource === 'google' ? (
        <div className="mt-10 border border-black/10 bg-white p-6">
          <div className="flex items-start gap-3">
            <Mail className="mt-1 h-5 w-5 text-[#111111] shrink-0" />
            <div className="w-full">
              <h2 className="font-editorial text-2xl text-[#111111]">Cloud Wardrobe Sync</h2>
              <p className="mt-1 text-xs text-[#444444]">
                Signed in with verified Google account{' '}
                <span className="font-medium text-[#111111]">{user?.email}</span>. Your shopping bag,
                wishlist, saved addresses, order history, and preferred currency automatically stay
                synchronized.
              </p>

              {cloudNotifications.length > 0 && (
                <div className="mt-5 border-t border-black/10 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#444444]">
                    Recent Account Updates
                  </p>
                  <ul className="mt-3 space-y-3">
                    {cloudNotifications.slice(0, 5).map((ntf) => {
                      const matchedOrder = ntf.referenceId
                        ? orders.find(
                            (o) =>
                              o.orderNumber.toUpperCase() === ntf.referenceId!.toUpperCase() ||
                              o.id === ntf.referenceId,
                          )
                        : undefined;
                      const isOrderNotif =
                        ntf.type === 'order_confirmation' || ntf.type === 'shipping_update';
                      return (
                        <li key={ntf.id} className="border border-black/10 bg-[#F5F5F5] p-4 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#111111]">{ntf.title}</span>
                            <span className="text-[11px] text-[#444444]">
                              {new Date(ntf.createdAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <p className="mt-1 text-[#444444] leading-relaxed">{ntf.bodyText}</p>
                          {matchedOrder ? (
                            <OrderInlineSummary order={matchedOrder} formatPrice={formatPrice} compact />
                          ) : (
                            isOrderNotif &&
                            ntf.referenceId && (
                              <Link
                                to={`/track-order?order=${encodeURIComponent(ntf.referenceId)}`}
                                className="mt-3 inline-flex items-center gap-1.5 bg-[#111111] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
                              >
                                <Truck className="h-3.5 w-3.5" />
                                Track Order {ntf.referenceId}
                              </Link>
                            )
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
      <div className="mt-10 border border-black/10 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
            <Mail className="mt-1 h-5 w-5 text-[#111111] shrink-0" />
            <div>
              <h2 className="font-editorial text-2xl text-[#111111]">Account Confirmation Email</h2>
              <p className="mt-1 text-xs text-[#444444]">
                Registered address: <span className="font-medium text-[#111111]">{user?.email}</span>
              </p>
              {latestMessage ? (
                <p className="mt-2 text-xs text-[#444444]">
                  Status:{' '}
                  <span className="font-semibold text-[#111111]">
                    {latestMessage.status === 'sent'
                      ? `Delivered (${latestMessage.provider.toUpperCase()})`
                      : latestMessage.status === 'failed'
                      ? 'Delivery Failed'
                      : 'Prepared (Live email not configured)'}
                  </span>{' '}
                  · {new Date(latestMessage.createdAt).toLocaleString('en-IN')}
                </p>
              ) : (
                <p className="mt-2 text-xs text-[#444444]">
                  No welcome confirmation email recorded yet.
                </p>
              )}
              {!emailConfigured && (
                <p className="mt-2 text-xs text-[#444444] bg-[#F5F5F5] border border-black/10 px-3 py-2 max-w-xl">
                  To deliver emails directly to customer inboxes, configure{' '}
                  <span className="font-mono-num">RESEND_API_KEY</span> or SMTP credentials (
                  <span className="font-mono-num">SMTP_HOST</span>,{' '}
                  <span className="font-mono-num">SMTP_USER</span>,{' '}
                  <span className="font-mono-num">SMTP_PASS</span>) in server secrets.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {latestMessage && (
              <button
                type="button"
                onClick={() => setPreviewOpen((v) => !v)}
                className="inline-flex h-10 items-center gap-1.5 border border-black/20 px-4 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111]"
              >
                {previewOpen ? 'Hide Message' : 'View Message'}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${previewOpen ? 'rotate-180' : ''}`}
                />
              </button>
            )}
            <button
              type="button"
              disabled={resending}
              onClick={handleResendWelcome}
              className="inline-flex h-10 items-center gap-1.5 bg-[#111111] px-4 text-xs font-medium uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              {resending ? 'Sending...' : 'Resend Welcome Email'}
            </button>
          </div>
        </div>

        {latestMessage && previewOpen && (
          <div className="mt-5 border-t border-black/10 pt-5">
            <div className="border border-black/15 bg-[#F5F5F5] p-5 space-y-3">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-[#444444] border-b border-black/10 pb-3">
                <span>
                  Subject: <strong className="text-[#111111]">{latestMessage.subject}</strong>
                </span>
                <span>To: {latestMessage.toEmail}</span>
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[#111111]">
                {latestMessage.bodyText}
              </p>
            </div>
          </div>
        )}

        {messages.length > 0 && (
          <div className="mt-5 border-t border-black/10 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#444444]">
              Recent Account & Order Notifications
            </p>
            <ul className="mt-3 space-y-3">
              {messages.slice(0, 5).map((msg) => {
                const refNum =
                  msg.type === 'order_confirmation'
                    ? extractOrderNumberFromSubject(msg.subject)
                    : null;
                const matchedOrder = refNum
                  ? orders.find((o) => o.orderNumber.toUpperCase() === refNum)
                  : undefined;
                return (
                  <li key={msg.id} className="border border-black/10 bg-[#F5F5F5] p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#111111]">{msg.subject}</span>
                      <span className="text-[11px] text-[#444444]">
                        {msg.status.toUpperCase()} · {new Date(msg.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-1 text-[#444444]">{msg.previewText}</p>
                    {matchedOrder ? (
                      <OrderInlineSummary order={matchedOrder} formatPrice={formatPrice} compact />
                    ) : (
                      refNum && (
                        <Link
                          to={`/track-order?order=${encodeURIComponent(refNum)}`}
                          className="mt-3 inline-flex items-center gap-1.5 bg-[#111111] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          Track Order {refNum}
                        </Link>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
      )}

      {orders.length > 0 && (
        <div className="mt-10 border border-black/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl text-[#111111]">Most Recent Order</h2>
              <p className="mt-0.5 text-xs text-[#444444]">
                <span className="font-mono-num font-semibold text-[#111111]">
                  {orders[0].orderNumber}
                </span>{' '}
                · Placed {new Date(orders[0].createdAt).toLocaleDateString('en-IN')} ·{' '}
                {orders[0].items.length} piece(s)
              </p>
            </div>
            <Link
              to="/account/orders"
              className="border border-black/20 px-3.5 py-2 text-[11px] font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111]"
            >
              View All Orders
            </Link>
          </div>
          <OrderInlineSummary order={orders[0]} formatPrice={formatPrice} compact={false} />
        </div>
      )}
    </AccountShell>
  );
};

export const AccountOrdersPage: React.FC = () => {
  const { user, authSource, apiFetch, formatPrice } = useStore();
  const { loadCloudOrders } = useFirebase();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(Boolean(authSource));

  useEffect(() => {
    let active = true;
    if (authSource === 'google' && user) {
      setLoading(true);
      (async () => {
        try {
          const cloudOrders = await loadCloudOrders(user.id);
          if (active) setOrders(cloudOrders);
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }
    if (authSource !== 'express') {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const res = await apiFetch('/api/orders');
        if (res.ok) {
          const data = (await res.json()) as { orders: Order[] };
          if (active) setOrders(data.orders || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [apiFetch, authSource, loadCloudOrders, user]);

  return (
    <AccountShell title="My Orders">
      {loading ? (
        <p className="text-sm text-[#444444]">Loading orders...</p>
      ) : orders.length === 0 ? (
        <div className="border border-black/10 bg-[#F5F5F5] p-10 text-center">
          <p className="font-editorial text-2xl text-[#111111]">No orders placed yet</p>
          <p className="mt-2 text-sm text-[#444444]">
            Your order history and live tracking links will appear here once you complete a purchase.
          </p>
          <Link
            to="/shop"
            className="mt-5 inline-block bg-[#111111] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white"
          >
            Explore Catalog
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => (
            <div key={order.id} className="border border-black/15 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-3">
                <div>
                  <p className="font-mono-num text-base font-semibold text-[#111111]">
                    {order.orderNumber}
                  </p>
                  <p className="text-xs text-[#444444]">
                    Placed on {new Date(order.createdAt).toLocaleDateString('en-IN')} ·{' '}
                    {order.paymentStatus}
                    {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#111111]">
                    <Truck className="h-3.5 w-3.5" />
                    {order.status}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-[#111111]">
                    {formatPrice(order.totalInr)}
                  </span>
                </div>
              </div>

              <div className="border-t border-black/10 pt-3 text-xs text-[#444444]">
                <span className="font-medium text-[#111111]">Delivering to:</span>{' '}
                {order.shippingAddress.fullName}, {order.shippingAddress.line1}
                {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''},{' '}
                {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                {order.shippingAddress.postalCode}, {order.shippingAddress.country || 'India'}
              </div>

              <OrderInlineSummary order={order} formatPrice={formatPrice} compact />
            </div>
          ))}
        </div>
      )}
    </AccountShell>
  );
};

export const AccountProfilePage: React.FC = () => {
  const { user, authSource, currency, setAuthSession, apiFetch, showToast } = useStore();
  const { saveCloudProfile } = useFirebase();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone);
    }
  }, [user]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      if (authSource === 'google' && user) {
        await saveCloudProfile(user.id, { fullName, phone, preferredCurrency: currency });
        setAuthSession({
          user: { ...user, fullName: fullName.trim(), phone: phone.trim() },
        });
        showToast('Cloud profile updated.', 'success');
        return;
      }
      const res = await apiFetch('/api/account/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName, phone }),
      });
      const data = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !data.user) {
        showToast(data.error || 'Could not update profile.', 'error');
      } else {
        setAuthSession({ user: data.user });
        showToast('Profile information updated.', 'success');
      }
    } catch {
      showToast('Could not save profile changes.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      const res = await apiFetch('/api/account/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        showToast(data.error || 'Could not update password.', 'error');
      } else {
        showToast(data.message || 'Password updated.', 'success');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <AccountShell title="My Profile">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <form onSubmit={handleProfileSave} className="border border-black/10 p-6 space-y-4">
          <h2 className="font-editorial text-2xl text-[#111111]">Personal Details</h2>
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-[#444444]">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-email" className="block text-xs font-medium text-[#444444]">
              Email Address
            </label>
            <input
              id="prof-email"
              type="email"
              disabled
              value={user?.email || ''}
              className="mt-1 w-full border border-black/10 bg-[#F5F5F5] px-3.5 py-2.5 text-sm text-[#444444]"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-medium text-[#444444]">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="h-11 bg-[#111111] px-6 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {authSource === 'google' ? (
          <div className="border border-black/10 bg-[#F5F5F5] p-6 space-y-3">
            <h2 className="font-editorial text-2xl text-[#111111]">Account Security</h2>
            <p className="text-sm text-[#444444]">
              Your account is authenticated through Google Sign-In. Manage your password and
              two-step verification directly from your Google Account security settings.
            </p>
          </div>
        ) : (
        <form onSubmit={handlePasswordChange} className="border border-black/10 p-6 space-y-4">
          <h2 className="font-editorial text-2xl text-[#111111]">Change Password</h2>
          <div>
            <label htmlFor="pw-cur" className="block text-xs font-medium text-[#444444]">
              Current Password
            </label>
            <input
              id="pw-cur"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-xs font-medium text-[#444444]">
              New Password
            </label>
            <input
              id="pw-new"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="pw-conf" className="block text-xs font-medium text-[#444444]">
              Confirm New Password
            </label>
            <input
              id="pw-conf"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingPw}
            className="h-11 bg-[#111111] px-6 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
          >
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
        )}
      </div>
    </AccountShell>
  );
};

export const AccountAddressesPage: React.FC = () => {
  const { user, authSource, currency, addresses, setAddresses, apiFetch, showToast } = useStore();
  const { addCloudAddress, deleteCloudAddress } = useFirebase();
  const [label, setLabel] = useState('Home');
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState(() => getCountryByCurrency(currency).name);
  const [saving, setSaving] = useState(false);

  const countryConfig = getCountryConfig(country);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePhone(phone)) {
      showToast('Please enter a valid phone number.', 'error');
      return;
    }
    const postalCheck = validatePostalCode(postalCode, countryConfig.name);
    if (!postalCheck.valid) {
      showToast(postalCheck.message, 'error');
      return;
    }
    const normalizedPostal = normalizePostalCodeForStorage(postalCode, countryConfig.name);
    setSaving(true);
    try {
      if (authSource === 'google' && user) {
        const created = await addCloudAddress(user.id, {
          label,
          fullName,
          phone,
          line1,
          city,
          state: stateName,
          postalCode: normalizedPostal,
          country: countryConfig.name,
          isDefault: addresses.length === 0,
        });
        setAddresses((prev) => [...prev, created]);
        setLine1('');
        setCity('');
        setStateName('');
        setPostalCode('');
        showToast('Address saved to your cloud account.', 'success');
        return;
      }
      const res = await apiFetch('/api/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label,
          fullName,
          phone,
          line1,
          city,
          state: stateName,
          postalCode: normalizedPostal,
          country: countryConfig.name,
          isDefault: true,
        }),
      });
      const data = (await res.json()) as { addresses?: Address[]; error?: string };
      if (!res.ok || !data.addresses) {
        showToast(data.error || 'Could not save address.', 'error');
      } else {
        setAddresses(data.addresses);
        setLine1('');
        setCity('');
        setStateName('');
        setPostalCode('');
        showToast('Address added to your profile.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save address.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (authSource === 'google' && user) {
      try {
        await deleteCloudAddress(user.id, id);
        setAddresses((prev) => prev.filter((a) => a.id !== id));
        showToast('Address removed.');
      } catch {
        showToast('Could not remove address.', 'error');
      }
      return;
    }
    const res = await apiFetch(`/api/account/addresses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = (await res.json()) as { addresses: Address[] };
      setAddresses(data.addresses);
      showToast('Address removed.');
    }
  };

  return (
    <AccountShell title="Saved Addresses">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          {addresses.length === 0 ? (
            <div className="border border-black/10 bg-[#F5F5F5] p-8 text-sm text-[#444444]">
              You have no saved delivery addresses yet. Add one using the form to speed up checkout.
            </div>
          ) : (
            addresses.map((addr) => (
              <div
                key={addr.id}
                className="flex items-start justify-between border border-black/15 p-5"
              >
                <div className="text-sm">
                  <p className="font-semibold text-[#111111]">
                    {addr.label} {addr.isDefault && '· Default'}
                  </p>
                  <p className="mt-1 text-[#111111]">{addr.fullName}</p>
                  <p className="text-[#444444]">{addr.line1}</p>
                  <p className="text-[#444444]">
                    {addr.city}, {addr.state} — {addr.postalCode}
                  </p>
                  <p className="text-xs text-[#444444]">{addr.country || 'India'}</p>
                  <p className="mt-1 text-xs text-[#444444]">{addr.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(addr.id)}
                  aria-label={`Delete ${addr.label} address`}
                  className="text-[#444444] hover:text-[#111111]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddAddress} className="lg:col-span-5 border border-black/10 bg-[#F5F5F5] p-6 space-y-3.5">
          <h2 className="font-editorial text-2xl text-[#111111] flex items-center gap-2">
            <Plus className="h-4 w-4" /> Add Address
          </h2>
          <select
            aria-label="Country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
          >
            {SHIPPING_COUNTRIES.map((c) => (
              <option key={c.code} value={c.name}>
                {c.name} ({c.currency})
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Label (Home, Office)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Recipient Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
          />
          <input
            type="tel"
            required
            placeholder="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Street Address"
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
            className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder={countryConfig.stateLabel}
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
            />
          </div>
          <input
            type="text"
            required={countryConfig.postalRequired}
            maxLength={16}
            placeholder={`${countryConfig.postalLabel} (${countryConfig.postalPlaceholder})`}
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            className="w-full border border-black/20 bg-white px-3 py-2 text-sm font-mono-num focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-11 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
          >
            {saving ? 'Saving...' : 'Save Address'}
          </button>
        </form>
      </div>
    </AccountShell>
  );
};
