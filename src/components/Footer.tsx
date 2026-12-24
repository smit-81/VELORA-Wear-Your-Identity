import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { validateEmail } from '../utils/commerce.ts';
import { CurrencySelector } from './CurrencySelector.tsx';

export const Footer: React.FC = () => {
  const { showToast } = useStore();
  const { firebaseUser, subscribeNewsletterCloud } = useFirebase();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEmail(email)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        showToast(data.error || 'Could not subscribe right now.', 'error');
      } else {
        if (firebaseUser?.emailVerified) {
          try {
            await subscribeNewsletterCloud(firebaseUser.uid, email);
          } catch {
            // Non-blocking cloud sync fallback
          }
        }
        showToast(data.message || 'Subscribed to VÉLORA dispatch.', 'success');
        setEmail('');
      }
    } catch {
      showToast('Network error while subscribing.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-black/10 bg-[#111111] text-white">
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Brand + Newsletter */}
          <div className="lg:col-span-5">
            <Link to="/" className="font-editorial text-3xl tracking-[0.22em] text-white">
              VÉLORA
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/75">
              Wear Your Identity. Architectural tailoring, natural Italian and Japanese textiles,
              and quiet permanence for the modern wardrobe.
            </p>

            <form onSubmit={handleSubscribe} className="mt-8 max-w-md">
              <label htmlFor="footer-newsletter" className="block text-xs font-medium tracking-wider uppercase text-white/70">
                Private Client Dispatch
              </label>
              <div className="mt-2.5 flex border-b border-white/30 focus-within:border-white">
                <input
                  id="footer-newsletter"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full bg-transparent py-3 text-sm text-white placeholder:text-white/45 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  aria-label="Subscribe to newsletter"
                  className="flex items-center gap-1.5 px-3 text-xs font-medium tracking-wider uppercase text-white hover:text-[#EAE4DA] disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting ? 'Joining...' : 'Join'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-xs text-white/50">
                Receive early access to seasonal lookbooks and private atelier releases.
              </p>
            </form>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div>
              <h3 className="text-xs font-semibold tracking-wider uppercase text-white/60">
                Collections
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-white/80">
                <li><Link to="/new-arrivals" className="hover:text-white">New Arrivals</Link></li>
                <li><Link to="/men" className="hover:text-white">Men Collection</Link></li>
                <li><Link to="/women" className="hover:text-white">Women Collection</Link></li>
                <li><Link to="/best-sellers" className="hover:text-white">Best Sellers</Link></li>
                <li><Link to="/trending" className="hover:text-white">Trending Now</Link></li>
                <li><Link to="/sale" className="hover:text-white">Seasonal Sale</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-wider uppercase text-white/60">
                Client Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-white/80">
                <li><Link to="/track-order" className="hover:text-white">Track Your Order</Link></li>
                <li><Link to="/account" className="hover:text-white">My Account</Link></li>
                <li><Link to="/returns" className="hover:text-white">Returns & Refunds</Link></li>
                <li><Link to="/faq" className="hover:text-white">Frequently Asked Questions</Link></li>
                <li><Link to="/reviews" className="hover:text-white">Client Reviews</Link></li>
                <li><Link to="/contact" className="hover:text-white">Contact Concierge</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-wider uppercase text-white/60">
                Maison VÉLORA
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-white/80">
                <li><Link to="/about" className="hover:text-white">Our Atelier Story</Link></li>
                <li><Link to="/privacy-policy" className="hover:text-white">Privacy Policy</Link></li>
                <li><Link to="/terms" className="hover:text-white">Terms & Conditions</Link></li>
                <li><Link to="/admin" className="hover:text-white">Atelier Admin</Link></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-8 text-xs text-white/55 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} VÉLORA Atelier Pvt. Ltd. All rights reserved. Mumbai · New Delhi · Bengaluru</p>
          <CurrencySelector variant="footer" />
        </div>
      </div>
    </footer>
  );
};
