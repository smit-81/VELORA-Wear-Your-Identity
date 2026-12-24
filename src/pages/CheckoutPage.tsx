import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CreditCard, Lock, ShieldCheck, Smartphone, Truck, Wallet } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ProductVisual } from '../components/ProductVisual.tsx';
import { RazorpayTestModal } from '../components/RazorpayTestModal.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { DeliveryMethod, Order, PaymentMethod } from '../types/index.ts';
import {
  calculateCartTotals,
  DELIVERY_RATES,
  formatINR,
  getAvailableDeliveryMethods,
  getCountryByCurrency,
  getCountryConfig,
  getDeliveryEta,
  getEffectivePrice,
  normalizePostalCodeForStorage,
  SHIPPING_COUNTRIES,
  validateEmail,
  validatePhone,
  validatePostalCode,
} from '../utils/commerce.ts';

const STEPS = [
  'Customer Info',
  'Shipping Address',
  'Delivery Method',
  'Payment Method',
  'Order Review',
];

export const CheckoutPage: React.FC = () => {
  const { cart, promoCode, user, authSource, addresses, clearCart, showToast, apiFetch, currency, formatPrice } =
    useStore();
  const { saveCloudOrder, logUserNotification } = useFirebase();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');

  const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const [country, setCountry] = useState(
    () => defaultAddr?.country || getCountryByCurrency(currency).name,
  );
  const [line1, setLine1] = useState(defaultAddr?.line1 || '');
  const [line2, setLine2] = useState(defaultAddr?.line2 || '');
  const [city, setCity] = useState(defaultAddr?.city || '');
  const [stateName, setStateName] = useState(defaultAddr?.state || '');
  const [postalCode, setPostalCode] = useState(defaultAddr?.postalCode || '');

  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('standard');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('razorpay');
  const [upiHandle, setUpiHandle] = useState('');
  const [cardLast4, setCardLast4] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [razorpayOpen, setRazorpayOpen] = useState(false);
  const [razorpayOrderId, setRazorpayOrderId] = useState('');

  const countryConfig = getCountryConfig(country);
  const availableMethods = getAvailableDeliveryMethods(countryConfig.name);

  useEffect(() => {
    if (user) {
      setCustomerName((v) => v || user.fullName);
      setCustomerEmail((v) => v || user.email);
      setCustomerPhone((v) => v || user.phone);
    }
    if (defaultAddr && !line1) {
      setCountry(defaultAddr.country || getCountryByCurrency(currency).name);
      setLine1(defaultAddr.line1);
      setLine2(defaultAddr.line2 || '');
      setCity(defaultAddr.city);
      setStateName(defaultAddr.state);
      setPostalCode(defaultAddr.postalCode);
    }
  }, [user, defaultAddr, line1, currency]);

  useEffect(() => {
    if (!availableMethods.includes(deliveryMethod)) {
      setDeliveryMethod('standard');
    }
  }, [availableMethods, deliveryMethod]);

  const totals = calculateCartTotals(cart, deliveryMethod, promoCode);

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <SeoHead title="Checkout" />
        <h1 className="font-editorial text-4xl text-[#111111]">Your shopping bag is empty</h1>
        <p className="mt-3 text-sm text-[#444444]">
          Add items to your bag before proceeding to checkout.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-block bg-[#111111] px-7 py-3.5 text-xs font-semibold uppercase tracking-wider text-white"
        >
          Browse Collection
        </Link>
      </div>
    );
  }

  const handleNextStep = () => {
    if (step === 1) {
      if (customerName.trim().length < 2) {
        showToast('Please enter your full name.', 'error');
        return;
      }
      if (!validateEmail(customerEmail)) {
        showToast('Please enter a valid email address.', 'error');
        return;
      }
      if (!validatePhone(customerPhone)) {
        showToast('Please enter a valid mobile number (7–15 digits).', 'error');
        return;
      }
    }
    if (step === 2) {
      if (!line1.trim() || !city.trim() || !stateName.trim()) {
        showToast(`Please enter your street address, city, and ${countryConfig.stateLabel.toLowerCase()}.`, 'error');
        return;
      }
      const postalCheck = validatePostalCode(postalCode, countryConfig.name);
      if (!postalCheck.valid) {
        showToast(postalCheck.message, 'error');
        return;
      }
    }
    if (step === 4) {
      if (paymentMethod === 'upi' && upiHandle.trim() && !upiHandle.includes('@')) {
        showToast('Please enter a valid UPI ID (e.g. name@bank) or leave blank for Razorpay modal.', 'error');
        return;
      }
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const finalizeOrder = async (paymentRef?: string) => {
    setSubmitting(true);
    const normalizedPostal = normalizePostalCodeForStorage(postalCode, countryConfig.name);
    try {
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress: {
            fullName: customerName,
            phone: customerPhone,
            line1,
            line2,
            city,
            state: stateName,
            postalCode: normalizedPostal,
            country: countryConfig.name,
          },
          deliveryMethod,
          paymentMethod,
          paymentReference: paymentRef,
          promoCode,
          items: cart.map((item) => ({
            productId: item.productId,
            size: item.size,
            color: item.color,
            quantity: item.quantity,
          })),
        }),
      });
      const data = (await res.json()) as {
        order?: Order;
        orderEmail?: { status: string; provider: string; message: string } | null;
        error?: string;
      };
      if (!res.ok || !data.order) {
        showToast(data.error || 'Could not place order.', 'error');
        return;
      }
      if (authSource === 'google' && user) {
        try {
          const placedOrder = data.order;
          const itemsSummary = placedOrder.items
            .map((i) => `${i.name} (${i.color}, ${i.size}) ×${i.quantity}`)
            .join(', ');
          const destination = `${placedOrder.shippingAddress.city}, ${placedOrder.shippingAddress.state}`;
          const notifBody = [
            `Status: ${placedOrder.status} · Waybill: ${placedOrder.trackingCode}`,
            `Items: ${itemsSummary}`,
            `Total: ₹${Math.round(placedOrder.totalInr).toLocaleString('en-IN')} (${placedOrder.paymentStatus} · ${placedOrder.paymentMethod.toUpperCase()})`,
            `Delivering to ${destination} · ETA: ${placedOrder.estimatedDelivery}`,
          ]
            .join(' | ')
            .slice(0, 980);
          await saveCloudOrder(user.id, placedOrder);
          await logUserNotification(user.id, {
            type: 'order_confirmation',
            title: `Order Confirmed · ${placedOrder.orderNumber}`,
            bodyText: notifBody,
            referenceId: placedOrder.orderNumber,
          });
        } catch {
          showToast('Order placed, though cloud history sync was delayed.', 'neutral');
        }
      }
      clearCart();
      navigate(`/order-confirmation/${data.order.orderNumber}`, {
        state: { order: data.order, orderEmail: data.orderEmail ?? null },
      });
    } catch {
      showToast('Network error placing order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (paymentMethod === 'cod') {
      await finalizeOrder('COD-DUE-ON-DELIVERY');
      return;
    }

    if (paymentMethod === 'razorpay' || paymentMethod === 'upi' || paymentMethod === 'card') {
      setSubmitting(true);
      try {
        const res = await fetch('/api/payments/razorpay-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amountInr: totals.totalInr }),
        });
        const data = (await res.json()) as { razorpayOrderId?: string; error?: string };
        if (!res.ok || !data.razorpayOrderId) {
          showToast(data.error || 'Could not initialize payment session.', 'error');
          return;
        }
        setRazorpayOrderId(data.razorpayOrderId);
        setRazorpayOpen(true);
      } catch {
        showToast('Could not reach payment gateway.', 'error');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 sm:py-14">
      <SeoHead title="Checkout" description="Complete your VÉLORA order securely." />

      {/* Header + 5-Step Progress */}
      <div className="border-b border-black/10 pb-8">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
          Secure Atelier Checkout
        </p>
        <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Checkout</h1>

        <ol className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {STEPS.map((label, index) => {
            const stepNum = index + 1;
            const active = step === stepNum;
            const completed = step > stepNum;
            return (
              <li
                key={label}
                className={`border-t-2 pt-2.5 text-xs transition-colors ${
                  active
                    ? 'border-[#111111] font-semibold text-[#111111]'
                    : completed
                    ? 'border-[#111111]/60 text-[#111111]'
                    : 'border-black/10 text-[#444444]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="tabular-nums">0{stepNum}.</span>
                  <span>{label}</span>
                  {completed && <Check className="h-3.5 w-3.5" />}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        {/* Left: Step Forms */}
        <div className="lg:col-span-7">
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="font-editorial text-3xl text-[#111111]">1. Customer Information</h2>
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#444444]">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="chk-email" className="block text-xs font-medium text-[#444444]">
                    Email Address *
                  </label>
                  <input
                    id="chk-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="client@example.in"
                    className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="chk-phone" className="block text-xs font-medium text-[#444444]">
                    Mobile Number *
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="font-editorial text-3xl text-[#111111]">2. Shipping Address</h2>
              {addresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
                    Saved Addresses
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setCountry(addr.country || 'India');
                          setLine1(addr.line1);
                          setLine2(addr.line2 || '');
                          setCity(addr.city);
                          setStateName(addr.state);
                          setPostalCode(addr.postalCode);
                        }}
                        className="border border-black/15 p-3 text-left text-xs hover:border-[#111111]"
                      >
                        <p className="font-semibold text-[#111111]">{addr.label}</p>
                        <p className="mt-1 text-[#444444]">
                          {addr.line1}, {addr.city} — {addr.postalCode}
                        </p>
                        <p className="text-[11px] text-[#444444]">{addr.country || 'India'}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="chk-country" className="block text-xs font-medium text-[#444444]">
                  Country / Region *
                </label>
                <select
                  id="chk-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="mt-1.5 w-full border border-black/20 bg-white px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                >
                  {SHIPPING_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>
                      {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="chk-line1" className="block text-xs font-medium text-[#444444]">
                  Street Address / Building *
                </label>
                <input
                  id="chk-line1"
                  type="text"
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                  placeholder={countryConfig.isDomestic ? '14 Pali Hill Residences, Bandra West' : '350 Fifth Avenue, Suite 402'}
                  className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="chk-line2" className="block text-xs font-medium text-[#444444]">
                  Apartment / Landmark (Optional)
                </label>
                <input
                  id="chk-line2"
                  type="text"
                  value={line2}
                  onChange={(e) => setLine2(e.target.value)}
                  placeholder="Floor, unit, or landmark"
                  className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-[#444444]">
                    City *
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={countryConfig.isDomestic ? 'Mumbai' : 'City'}
                    className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="chk-state" className="block text-xs font-medium text-[#444444]">
                    {countryConfig.stateLabel} *
                  </label>
                  <input
                    id="chk-state"
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder={countryConfig.statePlaceholder}
                    className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="chk-pin" className="block text-xs font-medium text-[#444444]">
                    {countryConfig.postalLabel}{countryConfig.postalRequired ? ' *' : ''}
                  </label>
                  <input
                    id="chk-pin"
                    type="text"
                    maxLength={16}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder={countryConfig.postalPlaceholder}
                    className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm font-mono-num focus:border-[#111111] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="font-editorial text-3xl text-[#111111]">3. Delivery Method</h2>
              {!countryConfig.isDomestic && (
                <p className="text-xs text-[#444444]">
                  Shipping internationally to <span className="font-medium text-[#111111]">{countryConfig.name}</span>. Same-Day Concierge is available within Mumbai &amp; Delhi NCR only.
                </p>
              )}
              {availableMethods.map((method) => {
                const rate = DELIVERY_RATES[method];
                const isFreeStandard =
                  method === 'standard' && totals.freeShippingRemainingInr === 0;
                return (
                  <label
                    key={method}
                    className={`flex cursor-pointer items-center justify-between border p-5 transition-colors ${
                      deliveryMethod === method
                        ? 'border-[#111111] bg-[#F5F5F5]'
                        : 'border-black/15 hover:border-black/40'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <input
                        type="radio"
                        name="deliveryMethod"
                        checked={deliveryMethod === method}
                        onChange={() => setDeliveryMethod(method)}
                        className="mt-1 accent-[#111111]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#111111]">
                          {countryConfig.isDomestic
                            ? rate.label
                            : method === 'express'
                              ? 'International Air Express'
                              : 'Tracked International Standard'}
                        </p>
                        <p className="mt-0.5 text-xs text-[#444444]">
                          Estimated arrival: {getDeliveryEta(method, countryConfig.name)}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-[#111111] tabular-nums">
                      {isFreeStandard ? 'Complimentary' : formatPrice(rate.fee)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="font-editorial text-3xl text-[#111111]">4. Payment Method</h2>
              <p className="text-xs text-[#444444]">
                Online payments run in Razorpay Test Mode — zero real funds are charged.
              </p>

              {[
                {
                  id: 'razorpay' as PaymentMethod,
                  title: 'Razorpay Checkout (UPI / Cards / Netbanking)',
                  desc: 'Instant test-mode authorization via Razorpay gateway.',
                  icon: ShieldCheck,
                },
                {
                  id: 'upi' as PaymentMethod,
                  title: 'UPI Direct (GPay, PhonePe, BHIM)',
                  desc: 'Pay seamlessly using any registered UPI handle.',
                  icon: Smartphone,
                },
                {
                  id: 'card' as PaymentMethod,
                  title: 'Debit / Credit Card',
                  desc: 'Visa, Mastercard, RuPay & Amex supported.',
                  icon: CreditCard,
                },
                {
                  id: 'cod' as PaymentMethod,
                  title: 'Cash on Delivery (COD)',
                  desc: 'Pay via cash or UPI scan upon doorstep delivery.',
                  icon: Wallet,
                },
              ].map((opt) => {
                const Icon = opt.icon;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-start gap-4 border p-5 transition-colors ${
                      paymentMethod === opt.id
                        ? 'border-[#111111] bg-[#F5F5F5]'
                        : 'border-black/15 hover:border-black/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === opt.id}
                      onChange={() => setPaymentMethod(opt.id)}
                      className="mt-1 accent-[#111111]"
                    />
                    <Icon className="mt-0.5 h-5 w-5 text-[#111111] shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-[#111111]">{opt.title}</p>
                      <p className="mt-0.5 text-xs text-[#444444]">{opt.desc}</p>
                    </div>
                  </label>
                );
              })}

              {paymentMethod === 'upi' && (
                <div className="border border-black/15 p-4">
                  <label htmlFor="upi-handle" className="block text-xs font-medium text-[#444444]">
                    Preferred UPI ID (Optional)
                  </label>
                  <input
                    id="upi-handle"
                    type="text"
                    value={upiHandle}
                    onChange={(e) => setUpiHandle(e.target.value)}
                    placeholder="yourname@okaxis"
                    className="mt-1.5 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:outline-none"
                  />
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="border border-black/15 p-4">
                  <label htmlFor="card-hint" className="block text-xs font-medium text-[#444444]">
                    Cardholder Note / Last 4 Digits (Card details entered securely in Razorpay window)
                  </label>
                  <input
                    id="card-hint"
                    type="text"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="1111"
                    className="mt-1.5 w-full border border-black/20 px-3.5 py-2.5 text-sm font-mono-num focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <h2 className="font-editorial text-3xl text-[#111111]">5. Review & Place Order</h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border border-black/10 p-5 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
                    Deliver To
                  </p>
                  <p className="mt-2 font-semibold text-[#111111]">{customerName}</p>
                  <p className="mt-1 text-[#444444]">{line1}</p>
                  {line2 && <p className="text-[#444444]">{line2}</p>}
                  <p className="text-[#444444]">
                    {city}, {stateName} — {normalizePostalCodeForStorage(postalCode, countryConfig.name)}
                  </p>
                  <p className="text-[#444444]">{countryConfig.name}</p>
                  <p className="mt-2 text-xs text-[#444444]">
                    {customerEmail} · {customerPhone}
                  </p>
                </div>

                <div className="border border-black/10 p-5 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#444444]">
                    Shipping & Payment
                  </p>
                  <p className="mt-2 flex items-center gap-2 font-semibold text-[#111111]">
                    <Truck className="h-4 w-4" />
                    {countryConfig.isDomestic
                      ? DELIVERY_RATES[deliveryMethod].label
                      : deliveryMethod === 'express'
                        ? 'International Air Express'
                        : 'Tracked International Standard'}
                  </p>
                  <p className="mt-1 text-xs text-[#444444]">
                    ETA: {getDeliveryEta(deliveryMethod, countryConfig.name)}
                  </p>
                  <p className="mt-2 text-[#444444]">
                    Payment:{' '}
                    <span className="font-medium text-[#111111] uppercase">{paymentMethod}</span>
                  </p>
                </div>
              </div>

              <div className="border border-black/10 divide-y divide-black/10">
                {cart.map((item) => (
                  <div
                    key={`${item.productId}-${item.size}-${item.color}`}
                    className="flex items-center justify-between gap-4 p-4 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#111111]">{item.name}</p>
                      <p className="text-xs text-[#444444]">
                        {item.color} · Size {item.size} · Qty {item.quantity}
                      </p>
                    </div>
                    <p className="font-semibold tabular-nums">
                      {formatPrice(getEffectivePrice(item) * item.quantity)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step Navigation Buttons */}
          <div className="mt-8 flex items-center justify-between border-t border-black/10 pt-6">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="inline-flex h-11 items-center gap-2 border border-black/20 px-5 text-xs font-medium uppercase tracking-wider text-[#111111] hover:border-[#111111]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            ) : (
              <Link
                to="/cart"
                className="inline-flex h-11 items-center gap-2 border border-black/20 px-5 text-xs font-medium uppercase tracking-wider text-[#111111]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Return to Bag
              </Link>
            )}

            {step < 5 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex h-11 items-center gap-2 bg-[#111111] px-7 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handlePlaceOrder}
                className="inline-flex h-12 items-center gap-2 bg-[#111111] px-8 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
              >
                <Lock className="h-3.5 w-3.5" />
                {submitting
                  ? 'Processing...'
                  : paymentMethod === 'cod'
                  ? `Place COD Order (${formatPrice(totals.totalInr)})`
                  : `Pay & Place Order (${formatPrice(totals.totalInr)})`}
              </button>
            )}
          </div>
        </div>

        {/* Right: Bag Summary */}
        <aside className="lg:col-span-5">
          <div className="border border-black/10 bg-[#F5F5F5] p-6 sm:p-8">
            <h2 className="font-editorial text-2xl text-[#111111]">
              In Your Bag ({totals.itemCount})
            </h2>

            <ul className="mt-5 divide-y divide-black/10 max-h-80 overflow-y-auto pr-1">
              {cart.map((item) => (
                <li
                  key={`${item.productId}-${item.size}-${item.color}`}
                  className="flex items-center gap-3.5 py-3.5 first:pt-0"
                >
                  <div className="h-16 w-12 shrink-0 overflow-hidden bg-white">
                    <ProductVisual
                      src={item.imageUrl}
                      alt={item.name}
                      focalPosition={item.focalPosition}
                      hoverZoom={false}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-[#111111] truncate">{item.name}</p>
                    <p className="text-xs text-[#444444]">
                      {item.size} · {item.color} · ×{item.quantity}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#111111] tabular-nums">
                    {formatPrice(getEffectivePrice(item) * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="mt-5 space-y-2.5 border-t border-black/10 pt-5 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#444444]">Subtotal</dt>
                <dd className="text-[#111111]">{formatPrice(totals.subtotalInr)}</dd>
              </div>
              {totals.promoDiscountInr > 0 && (
                <div className="flex justify-between text-[#111111]">
                  <dt>Promo ({totals.appliedPromoCode})</dt>
                  <dd>-{formatPrice(totals.promoDiscountInr)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#444444]">Shipping</dt>
                <dd className="text-[#111111]">
                  {totals.shippingInr === 0 ? 'Complimentary' : formatPrice(totals.shippingInr)}
                </dd>
              </div>
              <div className="flex justify-between text-xs text-[#444444]">
                <dt>GST Included</dt>
                <dd>{formatPrice(totals.gstIncludedInr)}</dd>
              </div>
              <div className="flex justify-between border-t border-black/15 pt-4 text-base font-semibold text-[#111111]">
                <dt>Total Payable</dt>
                <dd>{formatPrice(totals.totalInr)}</dd>
              </div>
              {currency !== 'INR' && (
                <p className="pt-1 text-[11px] text-[#444444]">
                  Indicative display in {currency}. Payment settles at {formatINR(totals.totalInr)}.
                </p>
              )}
            </dl>
          </div>
        </aside>
      </div>

      <RazorpayTestModal
        isOpen={razorpayOpen}
        amountInr={totals.totalInr}
        customerName={customerName}
        customerEmail={customerEmail}
        razorpayOrderId={razorpayOrderId}
        onCancel={() => setRazorpayOpen(false)}
        onSuccess={(paymentRef) => {
          setRazorpayOpen(false);
          void finalizeOrder(paymentRef);
        }}
      />
    </div>
  );
};
