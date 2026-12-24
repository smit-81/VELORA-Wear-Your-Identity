import React, { useCallback, useEffect, useState } from 'react';
import { Search, Truck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { OrderTrackerBar } from '../components/OrderTrackerBar.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { OrderItem, OrderStatus } from '../types/index.ts';

interface TrackedOrder {
  orderNumber: string;
  status: OrderStatus;
  estimatedDelivery: string;
  trackingCode: string;
  deliveryMethod: string;
  paymentMethod?: string;
  paymentStatus: string;
  subtotalInr?: number;
  discountInr?: number;
  shippingInr?: number;
  totalInr: number;
  shippingCity: string;
  shippingState: string;
  shippingCountry?: string;
  items: OrderItem[];
  createdAt: string;
}

const formatDeliveryLabel = (method: string) => {
  if (method === 'express') return 'Express Air';
  if (method === 'sameday') return 'Same-Day Concierge';
  return 'Standard Tracked';
};

export const OrderTrackingPage: React.FC = () => {
  const { formatPrice, user, authSource } = useStore();
  const { loadCloudOrders } = useFirebase();
  const [searchParams] = useSearchParams();
  const initialNum = searchParams.get('order') || 'VLR-2026-1042';
  const [query, setQuery] = useState(initialNum);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const lookupOrder = useCallback(
    async (orderNum: string) => {
      const clean = orderNum.trim();
      if (!clean) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`);
        const data = (await res.json()) as { order?: TrackedOrder; error?: string };
        if (res.ok && data.order) {
          setOrder(data.order);
          return;
        }
        // Fallback to signed-in Google user's Firestore order history if server store was reset
        if (authSource === 'google' && user) {
          try {
            const cloudOrders = await loadCloudOrders(user.id);
            const match = cloudOrders.find(
              (o) =>
                o.orderNumber.toUpperCase() === clean.toUpperCase() ||
                o.id === clean ||
                o.trackingCode.toUpperCase() === clean.toUpperCase(),
            );
            if (match) {
              setOrder({
                orderNumber: match.orderNumber,
                status: match.status,
                estimatedDelivery: match.estimatedDelivery,
                trackingCode: match.trackingCode,
                deliveryMethod: match.deliveryMethod,
                paymentMethod: match.paymentMethod,
                paymentStatus: match.paymentStatus,
                subtotalInr: match.subtotalInr,
                discountInr: match.discountInr,
                shippingInr: match.shippingInr,
                totalInr: match.totalInr,
                shippingCity: match.shippingAddress.city,
                shippingState: match.shippingAddress.state,
                shippingCountry: match.shippingAddress.country,
                items: match.items,
                createdAt: match.createdAt,
              });
              return;
            }
          } catch {
            // Ignore fallback error and show API error below
          }
        }
        setOrder(null);
        setError(data.error || 'Order not found.');
      } catch {
        setError('Unable to reach order tracking service.');
      } finally {
        setLoading(false);
      }
    },
    [authSource, loadCloudOrders, user],
  );

  useEffect(() => {
    void lookupOrder(initialNum);
  }, [initialNum, lookupOrder]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupOrder(query);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead title="Track Order" description="Track your VÉLORA shipment status in real time." />

      <div className="border-b border-black/10 pb-8">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
          Client Concierge Logistics
        </p>
        <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Track Your Order</h1>
        <p className="mt-2 text-sm text-[#444444]">
          Enter your VÉLORA Order ID (for example <code className="font-mono-num">VLR-2026-1042</code>) to view live dispatch status and full order details.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex max-w-lg gap-2">
          <label htmlFor="track-input" className="sr-only">
            Order Number
          </label>
          <input
            id="track-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. VLR-2026-1042"
            className="flex-1 border border-black/25 px-4 py-3 text-sm font-mono-num uppercase focus:border-[#111111] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 bg-[#111111] px-6 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
          >
            <Search className="h-4 w-4" />
            {loading ? 'Checking...' : 'Track'}
          </button>
        </form>
      </div>

      {error && (
        <div className="mt-8 border border-red-200 bg-red-50 p-5 text-sm text-red-900">
          {error}
        </div>
      )}

      {order && (
        <div className="mt-10 border border-black/15 bg-white p-6 sm:p-10 space-y-8">
          <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs text-[#444444] uppercase tracking-wider">Order Reference</p>
              <h2 className="mt-1 font-mono-num text-2xl font-semibold text-[#111111]">
                {order.orderNumber}
              </h2>
              <p className="mt-1 text-xs text-[#444444]">
                Placed {new Date(order.createdAt).toLocaleDateString('en-IN')} · Destination:{' '}
                {order.shippingCity}, {order.shippingState}
                {order.shippingCountry ? `, ${order.shippingCountry}` : ''} · Waybill:{' '}
                <span className="font-mono-num text-[#111111]">{order.trackingCode}</span>
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-[#444444] uppercase tracking-wider">Current Stage</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-base font-semibold text-[#111111]">
                <Truck className="h-4 w-4" />
                {order.status}
              </p>
              <p className="mt-1 text-xs text-[#444444]">
                {formatDeliveryLabel(order.deliveryMethod)} · {order.estimatedDelivery}
              </p>
            </div>
          </div>

          <OrderTrackerBar status={order.status} />

          <div className="border-t border-black/10 pt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
              Shipment Contents & Details
            </h3>
            <ul className="mt-3 divide-y divide-black/10">
              {order.items.map((item, idx) => (
                <li key={idx} className="flex justify-between py-3 text-sm">
                  <span>
                    {item.name} ({item.color}, Size {item.size}) × {item.quantity}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatPrice(item.unitPriceInr * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1.5 border-t border-black/10 pt-4 text-xs tabular-nums">
              {typeof order.subtotalInr === 'number' && (
                <div className="flex justify-between text-[#444444]">
                  <dt>Subtotal</dt>
                  <dd className="text-[#111111]">{formatPrice(order.subtotalInr)}</dd>
                </div>
              )}
              {typeof order.discountInr === 'number' && order.discountInr > 0 && (
                <div className="flex justify-between text-[#444444]">
                  <dt>Discount</dt>
                  <dd className="text-[#111111]">-{formatPrice(order.discountInr)}</dd>
                </div>
              )}
              {typeof order.shippingInr === 'number' && (
                <div className="flex justify-between text-[#444444]">
                  <dt>Shipping</dt>
                  <dd className="text-[#111111]">
                    {order.shippingInr === 0 ? 'Complimentary' : formatPrice(order.shippingInr)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between border-t border-black/10 pt-3 text-sm font-semibold text-[#111111]">
                <dt>
                  Order Total ({order.paymentStatus}
                  {order.paymentMethod ? ` · ${order.paymentMethod.toUpperCase()}` : ''})
                </dt>
                <dd>{formatPrice(order.totalInr)}</dd>
              </div>
            </dl>
            {user && (
              <div className="mt-6">
                <Link
                  to="/account/orders"
                  className="inline-block border border-[#111111] px-4 py-2 text-xs font-medium uppercase tracking-wider text-[#111111] hover:bg-[#111111] hover:text-white transition-colors"
                >
                  View All Orders in My Account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
