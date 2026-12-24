import React, { useState } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useStore } from '../context/StoreContext.tsx';
import {
  calculateCartTotals,
  evaluatePromoDiscount,
  getEffectivePrice,
} from '../utils/commerce.ts';

export const CartPage: React.FC = () => {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    promoCode,
    setPromoCode,
    showToast,
    formatPrice,
  } = useStore();
  const [promoInput, setPromoInput] = useState(promoCode);

  const totals = calculateCartTotals(cart, 'standard', promoCode);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = evaluatePromoDiscount(totals.subtotalInr, promoInput);
    if (!res.code) {
      showToast('Invalid promo code or minimum spend not met. Try VELORA10 or FIRST15.', 'error');
      return;
    }
    setPromoCode(res.code);
    showToast(`Promo code ${res.code} applied.`, 'success');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead title="Shopping Bag" description="Review your selected VÉLORA pieces before checkout." />

      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">VÉLORA Bag</p>
        <h1 className="mt-1 font-editorial text-4xl text-[#111111]">
          Shopping Bag ({totals.itemCount})
        </h1>
      </div>

      {cart.length === 0 ? (
        <div className="my-16 border border-black/10 bg-[#F5F5F5] px-6 py-20 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#444444]/50" />
          <h2 className="mt-4 font-editorial text-3xl text-[#111111]">Your shopping bag is empty</h2>
          <p className="mt-2 text-sm text-[#444444]">
            Discover tailored outerwear, dresses, and fine leather accessories.
          </p>
          <Link
            to="/new-arrivals"
            className="mt-6 inline-flex items-center gap-2 bg-[#111111] px-7 py-3.5 text-xs font-semibold tracking-wider uppercase text-white"
          >
            Explore New Arrivals <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-8 divide-y divide-black/10 border-t border-b border-black/10">
            {cart.map((item) => {
              const unit = getEffectivePrice(item);
              return (
                <div
                  key={`${item.productId}-${item.size}-${item.color}`}
                  className="flex gap-5 py-6"
                >
                  <Link
                    to={`/product/${item.slug}`}
                    className="h-32 w-24 shrink-0 overflow-hidden bg-[#F5F5F5]"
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
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#444444]">{item.category}</p>
                        <Link
                          to={`/product/${item.slug}`}
                          className="mt-0.5 block text-base font-medium text-[#111111] hover:underline"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-1 text-xs text-[#444444]">
                          Color: {item.color} · Size: {item.size}
                        </p>
                      </div>
                      <p className="text-base font-semibold text-[#111111] tabular-nums">
                        {formatPrice(unit * item.quantity)}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <div className="inline-flex items-center border border-black/15">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.name}`}
                          onClick={() =>
                            updateCartQuantity(
                              item.productId,
                              item.size,
                              item.color,
                              item.quantity - 1,
                            )
                          }
                          className="flex h-9 w-9 items-center justify-center hover:bg-[#F5F5F5]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-10 text-center text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.name}`}
                          onClick={() =>
                            updateCartQuantity(
                              item.productId,
                              item.size,
                              item.color,
                              item.quantity + 1,
                            )
                          }
                          className="flex h-9 w-9 items-center justify-center hover:bg-[#F5F5F5]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.size, item.color)}
                        className="inline-flex items-center gap-1.5 text-xs text-[#444444] hover:text-[#111111]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <aside className="lg:col-span-4">
            <div className="border border-black/10 bg-[#F5F5F5] p-6 sm:p-8">
              <h2 className="font-editorial text-2xl text-[#111111]">Order Summary</h2>

              <form onSubmit={handleApplyPromo} className="mt-5">
                <label htmlFor="promo-code" className="block text-xs font-medium text-[#444444]">
                  Atelier Promo Code (Try VELORA10)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="promo-code"
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Enter code"
                    className="w-full border border-black/20 bg-white px-3 py-2 text-xs uppercase focus:border-[#111111] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="border border-[#111111] bg-white px-4 text-xs font-semibold uppercase tracking-wider text-[#111111] hover:bg-[#111111] hover:text-white"
                  >
                    Apply
                  </button>
                </div>
              </form>

              <dl className="mt-6 space-y-3 border-t border-black/10 pt-5 text-sm tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-[#444444]">Subtotal</dt>
                  <dd className="font-medium text-[#111111]">{formatPrice(totals.subtotalInr)}</dd>
                </div>
                {totals.promoDiscountInr > 0 && (
                  <div className="flex justify-between text-[#111111]">
                    <dt>Discount ({totals.appliedPromoCode})</dt>
                    <dd>-{formatPrice(totals.promoDiscountInr)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[#444444]">Standard Delivery</dt>
                  <dd className="font-medium text-[#111111]">
                    {totals.shippingInr === 0 ? 'Complimentary' : formatPrice(totals.shippingInr)}
                  </dd>
                </div>
                <div className="flex justify-between text-xs text-[#444444]">
                  <dt>Estimated GST Included</dt>
                  <dd>{formatPrice(totals.gstIncludedInr)}</dd>
                </div>
                <div className="flex justify-between border-t border-black/15 pt-4 text-base font-semibold text-[#111111]">
                  <dt>Total</dt>
                  <dd>{formatPrice(totals.totalInr)}</dd>
                </div>
              </dl>

              <Link
                to="/checkout"
                className="mt-6 flex h-12 w-full items-center justify-center gap-2 bg-[#111111] text-xs font-semibold tracking-wider uppercase text-white hover:bg-[#333333]"
              >
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
