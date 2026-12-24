# VÉLORA — Luxury Contemporary Fashion E-Commerce Platform

> *Wear Your Identity.*

VÉLORA is a minimalist, full-stack luxury fashion e-commerce platform built with React 19, TypeScript, Vite, Tailwind CSS v4, Express, and Firebase (Authentication + Cloud Firestore).

## Key Features

- **Editorial Storefront & Multi-Page Experience**
  - Home editorial hero, Men & Women collections, New Arrivals, Best Sellers, Trending, Sale, Search Results, Product Listing, Product Detail, Wishlist, Cart Drawer & Shopping Bag, Customer Reviews, Order Tracking, Contact Concierge, About, FAQ, Returns & Refunds, Privacy Policy, and Terms & Conditions.
- **Dedicated Single-Photo Studio Catalog**
  - 52 curated catalog entries spanning 14 categories (Men: T-Shirts, Shirts, Jeans, Trousers, Jackets, Hoodies, Sneakers; Women: Dresses, Tops, Jeans, Trousers, Jackets, Skirts, Handbags).
  - Each product features a single dedicated 3:4 studio photograph on a unified neutral backdrop with zoom modal inspection.
- **Multi-Currency & International Checkout**
  - Full support for **INR (`₹`)** plus **22 global Dollar currencies** (`USD`, `CAD`, `AUD`, `SGD`, `NZD`, `HKD`, `TWD`, and more).
  - 5-step checkout flow with country-aware postal/state validation, adapted delivery options and ETAs for India and international destinations, Razorpay test mode simulation, UPI, Card, and Cash on Delivery.
- **Dual Authentication & Welcome Emails**
  - **Firebase Google Sign-In** with real-time Cloud Firestore synchronization for profile, currency preference, shopping bag, wishlist, saved addresses, order history, and account notifications.
  - **Express Email/Password Auth** (`scrypt` password hashing + HMAC-SHA256 session cookies) with welcome confirmation emails via Resend or SMTP (`nodemailer`), including safe preview-mode logging when email credentials are not configured.
- **Protected Atelier Admin Dashboard (`/admin`)**
  - First-run passcode claim or sign-in, sales reporting by category, low-stock alerts, product CRUD, order status management, customer list, outgoing email dispatch log, and a **Cloud Database** tab for Firestore administration and one-click catalog sync.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide Icons
- **Backend:** Node.js, Express (`server.ts`), `dotenv`, `nodemailer`
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore (12 secured collections) + local server JSON persistence (`.data/velora-store.json`)

## Firebase Firestore Schema (12 Collections)

Defined in `firebase-blueprint.json` and enforced by `firestore.rules`:

| Collection Path | Access Policy | Purpose |
| --- | --- | --- |
| `/admins/{adminUid}` | Server-managed | Verified admin role markers |
| `/users/{userId}/public/{docId}` | Owner / Admin | Public display name profile |
| `/users/{userId}/private/{docId}` | Owner / Admin | Private PII & preferred currency |
| `/users/{userId}/cart/{itemId}` | Owner / Admin | Cloud-synced shopping bag items |
| `/users/{userId}/wishlist/{productId}` | Owner / Admin | Saved wishlist pieces |
| `/users/{userId}/addresses/{addressId}` | Owner / Admin | Saved domestic & international addresses |
| `/users/{userId}/orders/{orderId}` | Immutable · Owner / Admin | Placed Google-account order history |
| `/users/{userId}/notifications/{notificationId}` | Immutable · Owner / Admin | Welcome & order confirmation updates |
| `/products/{productId}` | Public read · Admin write | Master product catalog mirror |
| `/reviews/{reviewId}` | Public read · Verified create | Customer product impressions |
| `/contact_messages/{messageId}` | Verified create · Admin read | Client concierge inquiries |
| `/newsletter/{subscriberId}` | Verified create · Admin read | Private client dispatch subscribers |

### Viewing Cloud Data

1. **In the App:** Visit `/admin` → **Cloud Database** tab → click **Connect Google Admin** (verified admin email) to view live counts, contact inquiries, newsletter subscribers, and run **Sync Catalog to Firestore**.
2. **In Firebase Console:** Open your Firestore database (`ai-studio-vlorawearyouride-90108dfe-fb82-4c47-af24-bcba58420ebd`) inside project `autonomous-harbor-5m2sj`. Customer Google-account orders are stored under `/users/{userId}/orders/{orderId}`.

> **Security Note:** Review and customize `firestore.rules` and `security_spec.md` before deploying broadly to production.

## Environment Variables

Copy `.env.example` to `.env` and fill in optional credentials as needed (never commit `.env` files or secrets):

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Optional Gemini API key |
| `APP_URL` | Hosted base URL for the application |
| `SESSION_SECRET` | Optional HMAC secret for signing session tokens |
| `ADMIN_PASSCODE` | Optional passcode for `/admin` (otherwise claim on first run) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Optional Razorpay test mode credentials |
| `EMAIL_FROM` | Sender address for welcome emails |
| `RESEND_API_KEY` | Optional Resend API key for live transactional emails |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Optional SMTP credentials if not using Resend |

## Available Scripts

```bash
npm run dev      # Start full-stack dev server (Express + Vite middleware on port 3000)
npm run build    # Build production frontend bundle to dist/
npm run start    # Run server.ts entry point
npm run lint     # Type-check with tsc --noEmit
npm run preview  # Preview built Vite bundle
npm run clean    # Remove dist/ and server.js
```

## Verification & Testing

Run the unit and security rule checks:

```bash
npx eslint firestore.rules
npx tsx --test src/utils/commerce.test.ts src/utils/shipping.test.ts src/server/email.test.ts firestore.rules.test.ts
npm run lint
npm run build
```

## Project Structure

```text
├── firebase-blueprint.json   # 12-collection Firestore schema blueprint
├── firestore.rules           # Hardened Cloud Firestore security rules
├── firestore.rules.test.ts   # Adversarial & schema rule assertions
├── security_spec.md          # Security invariants & test vectors
├── server.ts                 # Express API & Vite dev middleware entry point
├── src/
│   ├── assets/images/        # Studio product & editorial campaign photography
│   ├── components/           # Reusable UI, header, footer, product cards & modals
│   ├── context/              # StoreContext & FirebaseContext providers
│   ├── data/catalog.ts       # Product catalog seed & solo image map
│   ├── lib/firebase.ts       # Firebase app, Auth, and Firestore initialization
│   ├── pages/                # Storefront, checkout, account, auth & admin pages
│   ├── server/               # Store persistence & email dispatch utilities
│   ├── types/                # Shared TypeScript interfaces
│   └── utils/                # Commerce, currency, and international shipping helpers
└── README.md
```

## License

Private project. All rights reserved.
