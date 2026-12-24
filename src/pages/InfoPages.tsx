import React, { useState } from 'react';
import { ChevronDown, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead.tsx';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { HERO_CAMPAIGN_IMAGES } from '../data/catalog.ts';

export const ContactPage: React.FC = () => {
  const { showToast } = useStore();
  const { firebaseUser, submitContactCloud } = useFirebase();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Sizing & Styling Consultation');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        showToast(data.error || 'Could not send message.', 'error');
      } else {
        if (firebaseUser?.emailVerified) {
          try {
            await submitContactCloud(firebaseUser.uid, { name, email, subject, message });
          } catch {
            // Non-blocking cloud sync fallback
          }
        }
        showToast(data.message || 'Message received by our concierge.', 'success');
        setName('');
        setEmail('');
        setMessage('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead title="Contact Us" description="Reach VÉLORA Client Concierge for sizing, orders, and styling." />
      <div className="border-b border-black/10 pb-8">
        <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
          Client Concierge
        </p>
        <h1 className="mt-1 font-editorial text-4xl text-[#111111] sm:text-5xl">Contact Us</h1>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          <p className="text-sm leading-relaxed text-[#444444]">
            Our private client advisors assist with bespoke garment measurements, order tracking,
            and atelier appointments Monday through Saturday, 10:00 AM – 7:00 PM IST.
          </p>
          <div className="space-y-4 border-t border-black/10 pt-6 text-sm text-[#111111]">
            <p className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-[#444444]" />
              concierge@velora-atelier.in
            </p>
            <p className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-[#444444]" />
              +91 22 4890 1200
            </p>
            <p className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 text-[#444444]" />
              <span>
                VÉLORA Flagship Atelier, Kala Ghoda, Fort, Mumbai 400001
              </span>
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 border border-black/10 bg-[#F5F5F5] p-6 sm:p-10 space-y-5">
          <h2 className="font-editorial text-3xl text-[#111111]">Send an Inquiry</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cnt-name" className="block text-xs font-medium text-[#444444]">
                Your Name *
              </label>
              <input
                id="cnt-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full border border-black/20 bg-white px-4 py-3 text-sm focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cnt-email" className="block text-xs font-medium text-[#444444]">
                Email Address *
              </label>
              <input
                id="cnt-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full border border-black/20 bg-white px-4 py-3 text-sm focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cnt-sub" className="block text-xs font-medium text-[#444444]">
              Topic
            </label>
            <select
              id="cnt-sub"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full border border-black/20 bg-white px-4 py-3 text-sm focus:outline-none"
            >
              <option>Sizing & Styling Consultation</option>
              <option>Order Status & Delivery</option>
              <option>Returns & Exchanges</option>
              <option>Private Atelier Appointment</option>
            </select>
          </div>

          <div>
            <label htmlFor="cnt-msg" className="block text-xs font-medium text-[#444444]">
              Message *
            </label>
            <textarea
              id="cnt-msg"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1.5 w-full border border-black/20 bg-white px-4 py-3 text-sm focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-12 bg-[#111111] px-8 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
          >
            {submitting ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const AboutPage: React.FC = () => (
  <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16">
    <SeoHead title="About VÉLORA" description="The philosophy, textiles, and architectural tailoring behind VÉLORA." />
    <div className="max-w-3xl">
      <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">Maison VÉLORA</p>
      <h1 className="mt-2 font-editorial text-5xl font-normal text-[#111111]">
        Quiet Permanence. Architectural Form.
      </h1>
      <p className="mt-5 text-base leading-relaxed text-[#444444]">
        Founded with the belief that modern luxury resides in silhouette and material integrity
        rather than visible logos, VÉLORA designs enduring menswear, womenswear, footwear, and
        leather goods between Mumbai and Milan.
      </p>
    </div>

    <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-2">
      <img
        src={HERO_CAMPAIGN_IMAGES.topsStudio}
        alt="VÉLORA studio textiles and poplin shirts"
        referrerPolicy="no-referrer"
        className="aspect-[4/3] w-full object-cover"
      />
      <img
        src={HERO_CAMPAIGN_IMAGES.bottomsStudio}
        alt="VÉLORA selvedge denim and tailored wool trousers"
        referrerPolicy="no-referrer"
        className="aspect-[4/3] w-full object-cover"
      />
    </div>

    <div className="mt-14 grid grid-cols-1 gap-8 border-t border-black/10 pt-12 md:grid-cols-3">
      <div>
        <h2 className="font-editorial text-2xl text-[#111111]">01. Natural Fibers</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#444444]">
          We source 320GSM organic Supima cotton, Super 110s Merino wool, 22-momme Mulberry silk,
          and shuttle-loomed Japanese selvedge denim.
        </p>
      </div>
      <div>
        <h2 className="font-editorial text-2xl text-[#111111]">02. Small-Batch Precision</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#444444]">
          Each silhouette is pattern-graded in small numbered runs to eliminate overproduction while
          ensuring crisp seam construction.
        </p>
      </div>
      <div>
        <h2 className="font-editorial text-2xl text-[#111111]">03. Circular Care</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#444444]">
          Complimentary lifetime button replacement and seam repair at our Mumbai and New Delhi
          ateliers keep every piece in rotation for years.
        </p>
      </div>
    </div>
  </div>
);

export const FaqPage: React.FC = () => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const faqs = [
    {
      q: 'How long does shipping take across India?',
      a: 'Standard Atelier Delivery takes 3–5 business days and is complimentary on orders above ₹4,999. Express Air Courier arrives within 1–2 business days, and Same-Day Concierge is available in Mumbai and Delhi NCR.',
    },
    {
      q: 'What is your return and exchange policy?',
      a: 'Unworn garments with original atelier tags may be returned or exchanged within 15 days of delivery with complimentary doorstep pickup.',
    },
    {
      q: 'How should I care for VÉLORA silk and virgin wool garments?',
      a: 'Mulberry silk garments should be steamed gently or dry-cleaned; Super 110s wool outerwear and pleated trousers should be dry-cleaned once per season and aired on wide cedar hangers.',
    },
    {
      q: 'Can I browse prices in Dollars as well as Indian Rupees?',
      a: 'Yes. Use the currency selector in the navigation bar or footer to view prices in Indian Rupees (INR ₹) or any supported global Dollar currency (including USD, CAD, AUD, SGD, NZD, HKD, TWD, and more). Display prices convert from INR using indicative reference rates, and final checkout settles in INR.',
    },
    {
      q: 'Which payment methods are supported?',
      a: 'We accept Razorpay (UPI, GPay, PhonePe, Netbanking, Credit & Debit Cards) as well as Cash on Delivery across serviceable PIN codes.',
    },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8 sm:py-16">
      <SeoHead title="Frequently Asked Questions" />
      <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">Client Support</p>
      <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Frequently Asked Questions</h1>

      <div className="mt-10 divide-y divide-black/10 border-t border-b border-black/10">
        {faqs.map((item, idx) => (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIdx((prev) => (prev === idx ? null : idx))}
              className="flex w-full items-center justify-between py-5 text-left text-base font-medium text-[#111111]"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${
                  openIdx === idx ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openIdx === idx && (
              <p className="pb-5 text-sm leading-relaxed text-[#444444]">{item.a}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

const PolicyTemplate: React.FC<{
  title: string;
  updated: string;
  sections: { heading: string; body: string }[];
}> = ({ title, updated, sections }) => (
  <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8 sm:py-16">
    <SeoHead title={title} />
    <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
      Legal & Governance · Updated {updated}
    </p>
    <h1 className="mt-1 font-editorial text-4xl text-[#111111]">{title}</h1>
    <div className="mt-10 space-y-8 border-t border-black/10 pt-8">
      {sections.map((s) => (
        <section key={s.heading}>
          <h2 className="font-editorial text-2xl text-[#111111]">{s.heading}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#444444]">{s.body}</p>
        </section>
      ))}
    </div>
  </div>
);

export const PrivacyPolicyPage: React.FC = () => (
  <PolicyTemplate
    title="Privacy Policy"
    updated="December 2026"
    sections={[
      {
        heading: 'Information We Collect',
        body: 'We collect contact details, shipping addresses, and order history solely to fulfill your purchases, coordinate doorstep courier delivery, and personalize your client account.',
      },
      {
        heading: 'Credential & Payment Security',
        body: 'Account passwords are salted and cryptographically hashed on the server. Payment credentials are processed directly via PCI-DSS compliant Razorpay gateways and are never stored in plain text.',
      },
      {
        heading: 'Your Data Rights',
        body: 'You may update your profile, delete saved addresses, or request full account deletion at any time through our Client Concierge.',
      },
    ]}
  />
);

export const TermsPage: React.FC = () => (
  <PolicyTemplate
    title="Terms & Conditions"
    updated="December 2026"
    sections={[
      {
        heading: 'Orders & Pricing',
        body: 'Canonical store prices are listed in Indian Rupees (INR ₹) inclusive of applicable GST. Customers may toggle indicative price displays across Indian Rupees and global Dollar currencies; final payment authorization settles in INR. Orders are subject to stock availability and verification.',
      },
      {
        heading: 'Intellectual Property',
        body: 'All VÉLORA garment patterns, campaign imagery, typography, and brand marks remain the exclusive intellectual property of VÉLORA Atelier Pvt. Ltd.',
      },
      {
        heading: 'Governing Law',
        body: 'These terms are governed by the laws of India with exclusive jurisdiction in Mumbai, Maharashtra.',
      },
    ]}
  />
);

export const ReturnsPage: React.FC = () => (
  <PolicyTemplate
    title="Return & Refund Policy"
    updated="December 2026"
    sections={[
      {
        heading: '15-Day Atelier Return Window',
        body: 'Items in unworn, unwashed condition with original VÉLORA garment tags and dust bags attached qualify for a full refund or size exchange within 15 days of delivery.',
      },
      {
        heading: 'Complimentary Reverse Pickup',
        body: 'Once initiated via Client Concierge or My Orders, our courier partner collects the sealed parcel from your address within 48 hours at no extra fee.',
      },
      {
        heading: 'Refund Timeline',
        body: 'Prepaid UPI and card refunds are processed to the original payment method within 3–5 business days after quality inspection.',
      },
    ]}
  />
);

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto max-w-xl px-4 py-24 text-center">
    <SeoHead title="Page Not Found" />
    <p className="font-mono-num text-xs tracking-widest uppercase text-[#444444]">Error 404</p>
    <h1 className="mt-2 font-editorial text-5xl text-[#111111]">Page Not Found</h1>
    <p className="mt-3 text-sm text-[#444444]">
      The garment or atelier page you requested could not be located.
    </p>
    <div className="mt-8 flex justify-center gap-3">
      <Link
        to="/"
        className="bg-[#111111] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white"
      >
        Return Home
      </Link>
      <Link
        to="/shop"
        className="border border-black/20 px-6 py-3 text-xs font-medium uppercase tracking-wider text-[#111111]"
      >
        Browse Catalog
      </Link>
    </div>
  </div>
);
