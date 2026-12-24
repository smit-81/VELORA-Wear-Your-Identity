import React, { useEffect, useState } from 'react';
import { Check, Package, Search, Truck } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { OrderItem, OrderStatus } from '../types/index.ts';

interface TrackedOrder {
  orderNumber: string;
  status: OrderStatus;
  estimatedDelivery: string;
  trackingCode: string;
  deliveryMethod: string;
  paymentStatus: string;
  totalInr: number;
  shippingCity: string;
  shippingState: string;
  shippingCountry?: string;
  items: OrderItem[];
  createdAt: string;
}

const TIMELINE_STEPS: OrderStatus[] = [
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const OrderTrackingPage: React.FC = () => {
  const { formatPrice } = useStore();
  const [searchParams] = useSearchParams();
  const initialNum = searchParams.get('order') || 'VLR-2026-1042';
  const [query, setQuery] = useState(initialNum);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const lookupOrder = async (orderNum: string) => {
    const clean = orderNum.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`);
      const data = (await res.json()) as { order?: TrackedOrder; error?: string };
      if (!res.ok || !data.order) {
        setOrder(null);
        setError(data.error || 'Order not found.');
      } else {
        setOrder(data.order);
      }
    } catch {
      setError('Unable to reach order tracking service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void lookupOrder(initialNum);
  }, [initialNum]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupOrder(query);
  };

  const activeIndex = order ? TIMELINE_STEPS.indexOf(order.status) : -1;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead title="Track Order" description="Track your VÉLORA shipment status in real time." />

      <div className="border-b border-black/10 pb-8">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
          Client Concierge Logistics
        </p>
        <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Track Your Order</h1>
        <p className="mt-2 text-sm text-[#444444]">
          Enter your VÉLORA Order ID (for example <code className="font-mono-num">VLR-2026-1042</code>) to view live dispatch status.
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
                Destination: {order.shippingCity}, {order.shippingState}
                {order.shippingCountry ? `, ${order.shippingCountry}` : ''} · Waybill:{' '}
                <span className="font-mono-num">{order.trackingCode}</span>
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-[#444444] uppercase tracking-wider">Current Stage</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-base font-semibold text-[#111111]">
                <Truck className="h-4 w-4" />
                {order.status}
              </p>
              <p className="mt-1 text-xs text-[#444444]">{order.estimatedDelivery}</p>
            </div>
          </div>

          {order.status === 'Cancelled' ? (
            <div className="border border-black/15 bg-[#F5F5F5] p-4 text-sm text-[#444444]">
              This order has been cancelled. Contact Client Concierge for assistance.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
              {TIMELINE_STEPS.map((stage, idx) => {
                const done = idx <= activeIndex;
                return (
                  <div
                    key={stage}
                    className={`border-t-2 pt-3 ${
                      done ? 'border-[#111111] text-[#111111]' : 'border-black/15 text-[#444444]/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {done ? <Check className="h-3.5 w-3.5" /> : <Package className="h-3.5 w-3.5" />}
                      <span>{stage}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-black/10 pt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
              Shipment Contents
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
            <div className="mt-4 flex justify-between border-t border-black/10 pt-4 text-sm font-semibold tabular-nums">
              <span>Order Total ({order.paymentStatus})</span>
              <span>{formatPrice(order.totalInr)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
