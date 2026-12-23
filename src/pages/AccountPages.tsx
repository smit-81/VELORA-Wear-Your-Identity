import React, { useEffect, useState } from 'react';
import { LogOut, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { Address, Order, UserProfile } from '../types/index.ts';
import { formatINR } from '../utils/commerce.ts';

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
  const { user, addresses, wishlist, apiFetch } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch('/api/orders');
        if (res.ok) {
          const data = (await res.json()) as { orders: Order[] };
          setOrders(data.orders || []);
        }
      } catch {
        // Empty
      }
    })();
  }, [apiFetch]);

  return (
    <AccountShell title="My Account">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="border border-black/10 bg-[#F5F5F5] p-6">
          <User className="h-5 w-5 text-[#111111]" />
          <p className="mt-3 text-xs uppercase tracking-wider text-[#444444]">Client Profile</p>
          <p className="mt-1 text-lg font-semibold text-[#111111]">{user?.fullName}</p>
          <p className="text-xs text-[#444444]">{user?.email}</p>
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

      {orders.length > 0 && (
        <div className="mt-10 border border-black/10 p-6">
          <h2 className="font-editorial text-2xl text-[#111111]">Most Recent Order</h2>
          <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center text-sm">
            <div>
              <p className="font-mono-num font-semibold text-[#111111]">{orders[0].orderNumber}</p>
              <p className="text-xs text-[#444444]">
                Status: {orders[0].status} · {orders[0].items.length} pieces
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-semibold tabular-nums">{formatINR(orders[0].totalInr)}</span>
              <Link
                to={`/track-order?order=${encodeURIComponent(orders[0].orderNumber)}`}
                className="border border-[#111111] px-4 py-2 text-xs font-medium uppercase tracking-wider"
              >
                Track
              </Link>
            </div>
          </div>
        </div>
      )}
    </AccountShell>
  );
};

export const AccountOrdersPage: React.FC = () => {
  const { apiFetch } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch('/api/orders');
        if (res.ok) {
          const data = (await res.json()) as { orders: Order[] };
          setOrders(data.orders || []);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [apiFetch]);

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
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="border border-black/15 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-4">
                <div>
                  <p className="font-mono-num text-base font-semibold text-[#111111]">
                    {order.orderNumber}
                  </p>
                  <p className="text-xs text-[#444444]">
                    Placed on {new Date(order.createdAt).toLocaleDateString('en-IN')} ·{' '}
                    {order.paymentStatus}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold text-[#111111]">{order.status}</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatINR(order.totalInr)}
                  </span>
                  <Link
                    to={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
                    className="bg-[#111111] px-4 py-2 text-xs font-medium uppercase tracking-wider text-white"
                  >
                    Track Order
                  </Link>
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-[#444444]">
                {order.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between">
                    <span>
                      {item.name} ({item.color}, {item.size}) × {item.quantity}
                    </span>
                    <span className="tabular-nums text-[#111111]">
                      {formatINR(item.unitPriceInr * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </AccountShell>
  );
};

export const AccountProfilePage: React.FC = () => {
  const { user, setAuthSession, apiFetch, showToast } = useStore();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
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
      </div>
    </AccountShell>
  );
};

export const AccountAddressesPage: React.FC = () => {
  const { user, addresses, setAddresses, apiFetch, showToast } = useStore();
  const [label, setLabel] = useState('Home');
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label,
          fullName,
          phone,
          line1,
          city,
          state: stateName,
          postalCode,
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
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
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
              placeholder="State"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full border border-black/20 bg-white px-3 py-2 text-sm focus:outline-none"
            />
          </div>
          <input
            type="text"
            required
            maxLength={6}
            placeholder="PIN Code (6 digits)"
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
