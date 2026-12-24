import React, { useEffect, useState } from 'react';
import { CheckCircle2, PackageCheck, Truck } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { Order } from '../types/index.ts';

export const OrderConfirmationPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const { formatPrice } = useStore();
  const location = useLocation();
  const stateOrder = (location.state as { order?: Order } | null)?.order ?? null;
  const [order, setOrder] = useState<Partial<Order> | null>(stateOrder);
  const [loading, setLoading] = useState(!stateOrder);

  useEffect(() => {
    if (stateOrder || !orderId) return;
    (async () => {
      try {
        const res = await fetch(`/api/orders/track/${encodeURIComponent(orderId)}`);
        if (res.ok) {
          const data = (await res.json()) as { order: Partial<Order> };
          setOrder(data.order);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [orderId, stateOrder]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <p className="text-sm text-[#444444]">Loading your order confirmation...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-8 sm:py-20">
      <SeoHead title={`Order ${orderId} Confirmed`} />

      <div className="border border-black/15 bg-[#F5F5F5] p-8 sm:p-12">
        <div className="flex items-center gap-3 text-[#111111]">
          <CheckCircle2 className="h-7 w-7" />
          <p className="text-xs font-semibold uppercase tracking-[0.2em]">Order Confirmed</p>
        </div>

        <h1 className="mt-4 font-editorial text-4xl text-[#111111]">
          Thank you for your VÉLORA order.
        </h1>
        <p className="mt-3 text-sm text-[#444444]">
          Your order <span className="font-mono-num font-semibold text-[#111111]">{orderId}</span> has
          been confirmed and queued for atelier inspection and dispatch.
        </p>

        {order && (
          <div className="mt-8 space-y-6 border-t border-black/10 pt-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Status</p>
                <p className="mt-1 font-semibold text-[#111111]">{order.status || 'Confirmed'}</p>
              </div>
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Payment</p>
                <p className="mt-1 font-semibold text-[#111111]">
                  {order.paymentStatus || 'Paid'} ({order.paymentMethod?.toUpperCase()})
                </p>
              </div>
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Estimated Arrival</p>
                <p className="mt-1 font-semibold text-[#111111]">{order.estimatedDelivery}</p>
              </div>
            </div>

            {order.shippingAddress && (
              <p className="text-xs text-[#444444]">
                Shipping to:{' '}
                <span className="font-medium text-[#111111]">
                  {order.shippingAddress.city}, {order.shippingAddress.state} ({order.shippingAddress.country || 'India'})
                </span>
              </p>
            )}

            {order.items && order.items.length > 0 && (
              <div className="border-t border-black/10 pt-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
                  Items Ordered
                </h2>
                <ul className="mt-3 divide-y divide-black/10">
                  {order.items.map((item, i) => (
                    <li key={i} className="flex justify-between py-3 text-sm">
                      <div>
                        <p className="font-medium text-[#111111]">{item.name}</p>
                        <p className="text-xs text-[#444444]">
                          {item.color} · Size {item.size} · Qty {item.quantity}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatPrice(item.unitPriceInr * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {typeof order.totalInr === 'number' && (
              <div className="flex justify-between border-t border-black/15 pt-4 text-base font-semibold text-[#111111] tabular-nums">
                <span>Total Amount</span>
                <span>{formatPrice(order.totalInr)}</span>
              </div>
            )}
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to={`/track-order?order=${encodeURIComponent(orderId || '')}`}
            className="inline-flex h-11 items-center gap-2 bg-[#111111] px-6 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
          >
            <Truck className="h-4 w-4" />
            Track Order Status
          </Link>
          <Link
            to="/shop"
            className="inline-flex h-11 items-center gap-2 border border-black/20 bg-white px-6 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111]"
          >
            <PackageCheck className="h-4 w-4" />
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
};
