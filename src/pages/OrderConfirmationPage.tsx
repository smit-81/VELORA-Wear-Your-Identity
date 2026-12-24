import React, { useEffect, useState } from 'react';
import { CheckCircle2, PackageCheck, Truck } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { OrderTrackerBar } from '../components/OrderTrackerBar.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { Order } from '../types/index.ts';

export const OrderConfirmationPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const { formatPrice } = useStore();
  const location = useLocation();
  const locationState = location.state as {
    order?: Order;
    orderEmail?: { status: string; provider: string; message: string } | null;
  } | null;
  const stateOrder = locationState?.order ?? null;
  const orderEmail = locationState?.orderEmail ?? null;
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

        {orderEmail && (
          <div
            className={`mt-5 border px-4 py-3 text-xs ${
              orderEmail.status === 'sent'
                ? 'border-black/15 bg-white text-[#111111]'
                : 'border-amber-300 bg-amber-50 text-amber-950'
            }`}
          >
            {orderEmail.status === 'sent'
              ? `Order details and tracking link have been emailed to ${order?.customerEmail || 'your inbox'}.`
              : `Email delivery status (${orderEmail.status.toUpperCase()}): ${orderEmail.message}`}
          </div>
        )}

        {order && (
          <div className="mt-8 space-y-6 border-t border-black/10 pt-6">
            <div>
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-[#444444]">
                Order Tracker
              </p>
              <OrderTrackerBar status={order.status || 'Confirmed'} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs border-t border-black/10 pt-5">
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Waybill / Tracking</p>
                <p className="mt-1 font-mono-num font-semibold text-[#111111]">
                  {order.trackingCode || 'Pending'}
                </p>
              </div>
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Status</p>
                <p className="mt-1 font-semibold text-[#111111]">{order.status || 'Confirmed'}</p>
              </div>
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Payment</p>
                <p className="mt-1 font-semibold text-[#111111]">
                  {order.paymentStatus || 'Paid'}
                  {order.paymentMethod ? ` (${order.paymentMethod.toUpperCase()})` : ''}
                </p>
                {order.paymentReference && (
                  <p className="mt-0.5 font-mono-num text-[11px] text-[#444444] truncate">
                    Ref: {order.paymentReference}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[#444444] uppercase tracking-wider">Estimated Arrival</p>
                <p className="mt-1 font-semibold text-[#111111]">{order.estimatedDelivery}</p>
              </div>
            </div>

            {order.shippingAddress && (
              <div className="border border-black/10 bg-white p-4 text-xs text-[#444444]">
                <p className="font-semibold uppercase tracking-wider text-[#111111]">
                  Shipping Details
                </p>
                <p className="mt-1.5 text-[#111111] font-medium">
                  {order.shippingAddress.fullName || order.customerName}
                </p>
                <p>
                  {order.shippingAddress.line1}
                  {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''}
                </p>
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                  {order.shippingAddress.postalCode}, {order.shippingAddress.country || 'India'}
                </p>
                {order.customerPhone && <p className="mt-1">Phone: {order.customerPhone}</p>}
              </div>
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
              <dl className="space-y-2 border-t border-black/15 pt-4 text-xs tabular-nums">
                {typeof order.subtotalInr === 'number' && (
                  <div className="flex justify-between text-[#444444]">
                    <dt>Subtotal</dt>
                    <dd className="text-[#111111]">{formatPrice(order.subtotalInr)}</dd>
                  </div>
                )}
                {typeof order.discountInr === 'number' && order.discountInr > 0 && (
                  <div className="flex justify-between text-[#444444]">
                    <dt>Discount{order.promoCode ? ` (${order.promoCode})` : ''}</dt>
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
                {typeof order.gstIncludedInr === 'number' && (
                  <div className="flex justify-between text-[#444444]">
                    <dt>GST Included</dt>
                    <dd>{formatPrice(order.gstIncludedInr)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-black/15 pt-3 text-base font-semibold text-[#111111]">
                  <dt>Total Amount</dt>
                  <dd>{formatPrice(order.totalInr)}</dd>
                </div>
              </dl>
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
            to="/account/orders"
            className="inline-flex h-11 items-center gap-2 border border-black/20 bg-white px-6 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111]"
          >
            View in My Account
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
