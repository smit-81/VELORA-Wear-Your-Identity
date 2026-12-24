import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';
import {
  calculateCartTotals,
  FREE_STANDARD_SHIPPING_THRESHOLD,
  getEffectivePrice,
} from '../utils/commerce.ts';
import { ProductVisual } from './ProductVisual.tsx';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    promoCode,
    formatPrice,
  } = useStore();

  if (!isCartDrawerOpen) return null;

  const totals = calculateCartTotals(cart, 'standard', promoCode);
  const progressPct = Math.min(
    100,
    Math.round((totals.subtotalInr / FREE_STANDARD_SHIPPING_THRESHOLD) * 100),
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={() => setIsCartDrawerOpen(false)}
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 px-6 py-5">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#111111]" />
            <h2 className="font-editorial text-2xl font-medium text-[#111111]">
              Shopping Bag ({totals.itemCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="flex h-10 w-10 items-center justify-center text-[#444444] hover:text-[#111111]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Free Shipping Bar */}
        {cart.length > 0 && (
          <div className="border-b border-black/10 bg-[#F5F5F5] px-6 py-3">
            <p className="text-xs text-[#444444]">
              {totals.freeShippingRemainingInr === 0
                ? 'Complimentary Standard Atelier Delivery unlocked.'
                : `Add ${formatPrice(totals.freeShippingRemainingInr)} more for complimentary standard delivery.`}
            </p>
            <div className="mt-2 h-1 w-full bg-black/10">
              <div
                className="h-full bg-[#111111] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="h-10 w-10 text-[#444444]/40" />
              <p className="mt-4 font-editorial text-2xl text-[#111111]">Your bag is empty</p>
              <p className="mt-2 text-sm text-[#444444] max-w-xs">
                Explore our seasonal menswear and womenswear collections to build your wardrobe.
              </p>
              <Link
                to="/new-arrivals"
                onClick={() => setIsCartDrawerOpen(false)}
                className="mt-6 bg-[#111111] px-6 py-3 text-xs font-medium tracking-wider uppercase text-white hover:bg-[#333333]"
              >
                Explore New Arrivals
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-black/10">
              {cart.map((item) => {
                const unitPrice = getEffectivePrice(item);
                return (
                  <li
                    key={`${item.productId}-${item.size}-${item.color}`}
                    className="flex gap-4 py-5 first:pt-0"
                  >
                    <Link
                      to={`/product/${item.slug}`}
                      onClick={() => setIsCartDrawerOpen(false)}
                      className="h-24 w-20 shrink-0 overflow-hidden bg-[#F5F5F5]"
                    >
                      <ProductVisual
                        src={item.imageUrl}
                        alt={item.name}
                        focalPosition={item.focalPosition}
                        hoverZoom={false}
                        className="h-full w-full"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/product/${item.slug}`}
                            onClick={() => setIsCartDrawerOpen(false)}
                            className="text-sm font-medium text-[#111111] hover:underline"
                          >
                            {item.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId, item.size, item.color)}
                            aria-label={`Remove ${item.name}`}
                            className="text-[#444444] hover:text-[#111111]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-1 text-xs text-[#444444]">
                          {item.color} · Size {item.size}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center border border-black/15">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.name}`}
                            onClick={() =>
                              updateCartQuantity(
                                item.productId,
                                item.size,
                                item.color,
                                item.quantity - 1,
                              )
                            }
                            className="flex h-8 w-8 items-center justify-center text-[#111111] hover:bg-[#F5F5F5]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.name}`}
                            onClick={() =>
                              updateCartQuantity(
                                item.productId,
                                item.size,
                                item.color,
                                item.quantity + 1,
                              )
                            }
                            className="flex h-8 w-8 items-center justify-center text-[#111111] hover:bg-[#F5F5F5]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold text-[#111111] tabular-nums">
                          {formatPrice(unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Actions */}
        {cart.length > 0 && (
          <div className="border-t border-black/10 bg-white px-6 py-5 space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#444444]">Subtotal</span>
              <span className="text-base font-semibold text-[#111111] tabular-nums">
                {formatPrice(totals.subtotalInr)}
              </span>
            </div>
            <p className="text-xs text-[#444444]">
              Taxes included. Delivery options calculated at checkout.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Link
                to="/cart"
                onClick={() => setIsCartDrawerOpen(false)}
                className="flex h-11 items-center justify-center border border-[#111111] text-xs font-medium tracking-wider uppercase text-[#111111] hover:bg-[#F5F5F5]"
              >
                View Bag
              </Link>
              <Link
                to="/checkout"
                onClick={() => setIsCartDrawerOpen(false)}
                className="flex h-11 items-center justify-center bg-[#111111] text-xs font-medium tracking-wider uppercase text-white hover:bg-[#333333]"
              >
                Checkout
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
