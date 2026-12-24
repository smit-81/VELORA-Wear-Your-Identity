import React, { useState } from 'react';
import { CreditCard, Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatINR } from '../utils/commerce.ts';

interface RazorpayTestModalProps {
  isOpen: boolean;
  amountInr: number;
  customerName: string;
  customerEmail: string;
  razorpayOrderId: string;
  onSuccess: (paymentReference: string) => void;
  onCancel: () => void;
}

export const RazorpayTestModal: React.FC<RazorpayTestModalProps> = ({
  isOpen,
  amountInr,
  customerName,
  customerEmail,
  razorpayOrderId,
  onSuccess,
  onCancel,
}) => {
  const { currency, formatPrice } = useStore();
  const [tab, setTab] = useState<'upi' | 'card'>('upi');
  const [upiId, setUpiId] = useState('client@okaxis');
  const [cardNumber, setCardNumber] = useState('4111 1111 1111 1111');
  const [cardExpiry, setCardExpiry] = useState('12/29');
  const [cardCvv, setCardCvv] = useState('424');
  const [processing, setProcessing] = useState(false);

  if (!isOpen) return null;

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    window.setTimeout(() => {
      const ref = `pay_rzp_test_${Date.now().toString(36).toUpperCase()}`;
      setProcessing(false);
      onSuccess(ref);
    }, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Razorpay Test Checkout"
    >
      <div className="w-full max-w-md overflow-hidden bg-white shadow-2xl border border-black/10">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#111111] px-6 py-4 text-white">
          <div>
            <p className="text-xs tracking-wider uppercase text-[#EAE4DA]">
              Razorpay Test Mode · {razorpayOrderId}
            </p>
            <p className="mt-0.5 font-editorial text-2xl">VÉLORA Atelier</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-lg font-semibold tabular-nums">{formatPrice(amountInr)}</span>
              {currency !== 'INR' && (
                <p className="text-[10px] text-[#EAE4DA] tabular-nums">
                  Settled as {formatINR(amountInr)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel Razorpay payment"
              className="text-white/70 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6">
          <p className="text-xs text-[#444444]">
            Paying as <strong className="text-[#111111]">{customerName}</strong> ({customerEmail})
          </p>

          <div className="mt-4 grid grid-cols-2 border border-black/15">
            <button
              type="button"
              onClick={() => setTab('upi')}
              className={`flex items-center justify-center gap-2 py-2.5 text-xs font-medium ${
                tab === 'upi' ? 'bg-[#111111] text-white' : 'bg-white text-[#444444]'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              UPI / QR
            </button>
            <button
              type="button"
              onClick={() => setTab('card')}
              className={`flex items-center justify-center gap-2 py-2.5 text-xs font-medium ${
                tab === 'card' ? 'bg-[#111111] text-white' : 'bg-white text-[#444444]'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              Test Card
            </button>
          </div>

          <form onSubmit={handlePay} className="mt-5 space-y-4">
            {tab === 'upi' ? (
              <div>
                <label htmlFor="rzp-upi" className="block text-xs font-medium text-[#444444]">
                  UPI ID (Test Sandbox)
                </label>
                <input
                  id="rzp-upi"
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="mt-1.5 w-full border border-black/20 px-3.5 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-[#444444]">
                  Use any test VPA such as <code className="font-mono-num">success@razorpay</code>.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="rzp-card" className="block text-xs font-medium text-[#444444]">
                    Card Number
                  </label>
                  <input
                    id="rzp-card"
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm font-mono-num focus:border-[#111111] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rzp-exp" className="block text-xs font-medium text-[#444444]">
                      Expiry
                    </label>
                    <input
                      id="rzp-exp"
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm font-mono-num focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="rzp-cvv" className="block text-xs font-medium text-[#444444]">
                      CVV
                    </label>
                    <input
                      id="rzp-cvv"
                      type="password"
                      required
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="mt-1 w-full border border-black/20 px-3.5 py-2.5 text-sm font-mono-num focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={processing}
              className="flex h-12 w-full items-center justify-center gap-2 bg-[#111111] text-xs font-medium tracking-wider uppercase text-white hover:bg-[#333333] disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              {processing ? 'Authorizing Test Payment...' : `Authorize ${formatPrice(amountInr)}`}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#444444]">
            <ShieldCheck className="h-4 w-4" />
            <span>256-bit Encrypted Sandbox · No real funds debited</span>
          </div>
        </div>
      </div>
    </div>
  );
};
