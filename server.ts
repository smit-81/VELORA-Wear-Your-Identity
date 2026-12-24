import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  getStore,
  hashPassword,
  sanitizeUser,
  saveStore,
  verifyPassword,
  type StoredUser,
} from './src/server/store.ts';
import {
  DEFAULT_SMTP_USER,
  dispatchOrderConfirmationEmail,
  dispatchOtpEmail,
  dispatchSignInEmail,
  dispatchWelcomeEmail,
  getAdminSmtpDiagnostics,
  getEmailProviderStatus,
  normalizeSmtpUser,
} from './src/server/email.ts';
import {
  OTP_TTL_MS,
  normalizeOtpCode,
  otpManager,
  type OtpPurpose,
} from './src/server/otp.ts';
import { getSoloProductImage } from './src/data/catalog.ts';
import type { CartItem, DeliveryMethod, Order, PaymentMethod, Product } from './src/types/index.ts';
import {
  calculateCartTotals,
  getAvailableDeliveryMethods,
  getCountryConfig,
  getDeliveryEta,
  getEffectivePrice,
  isSupportedCountry,
  normalizePostalCodeForStorage,
  validateEmail,
  validatePasswordStrength,
  validatePhone,
  validatePostalCode,
} from './src/utils/commerce.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface TokenPayload {
  sub: string;
  role: 'customer' | 'admin';
  exp: number;
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface EmailTicketPayload {
  email: string;
  typ: 'signup_verified';
  exp: number;
}

function signEmailVerifiedToken(email: string): string {
  const payload: EmailTicketPayload = {
    email: email.trim().toLowerCase(),
    typ: 'signup_verified',
    exp: Date.now() + 15 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyEmailVerifiedToken(token: string, expectedEmail: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as EmailTicketPayload;
    return (
      parsed.typ === 'signup_verified' &&
      typeof parsed.exp === 'number' &&
      Date.now() <= parsed.exp &&
      parsed.email === expectedEmail.trim().toLowerCase()
    );
  } catch {
    return false;
  }
}

function isOtpPurpose(value: unknown): value is OtpPurpose {
  return value === 'signup' || value === 'signin' || value === 'reset';
}

function deriveNameFromEmail(email: string): string {
  const prefix = email.split('@')[0] || '';
  const cleaned = prefix
    .replace(/[._+\-]+/g, ' ')
    .replace(/\d+/g, ' ')
    .trim()
    .slice(0, 60);
  if (!cleaned) return 'VÉLORA Client';
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function setSessionCookie(res: Response, req: Request, cookieName: string, token: string, maxAgeSec: number) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
    isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax',
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: Response, req: Request, cookieName: string) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${cookieName}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax',
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

function extractToken(req: Request, cookieName: string): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[cookieName] ?? null;
}

function verifyMutationOrigin(req: Request): boolean {
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

interface AuthedRequest extends Request {
  user?: StoredUser;
  isAdmin?: boolean;
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifyMutationOrigin(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const token = extractToken(req, 'velora_session');
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'customer') {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const store = getStore();
  const user = store.users.find((u) => u.id === payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  req.user = user;
  next();
}

function optionalUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = extractToken(req, 'velora_session');
  if (token) {
    const payload = verifyToken(token);
    if (payload && payload.role === 'customer') {
      const store = getStore();
      req.user = store.users.find((u) => u.id === payload.sub);
    }
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifyMutationOrigin(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const token = extractToken(req, 'velora_admin_session');
  if (!token) {
    res.status(401).json({ error: 'Admin authorization required' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    clearSessionCookie(res, req, 'velora_admin_session');
    res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
    return;
  }
  if (payload.role !== 'admin') {
    res.status(403).json({ error: 'Admin access denied' });
    return;
  }
  req.isAdmin = true;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', brand: 'VELORA' });
  });

  // ===================== PRODUCTS & REVIEWS =====================
  app.get('/api/products', (_req, res) => {
    const store = getStore();
    res.json({ products: store.products });
  });

  app.get('/api/products/:slug', (req, res) => {
    const store = getStore();
    const product = store.products.find(
      (p) => p.slug === req.params.slug || p.id === req.params.slug,
    );
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const reviews = store.reviews.filter((r) => r.productId === product.id);
    const related = store.products
      .filter((p) => p.id !== product.id && p.gender === product.gender)
      .slice(0, 4);
    res.json({ product, reviews, related });
  });

  app.get('/api/reviews', (req, res) => {
    const store = getStore();
    const productId = typeof req.query.productId === 'string' ? req.query.productId : null;
    const reviews = productId
      ? store.reviews.filter((r) => r.productId === productId)
      : store.reviews;
    res.json({ reviews });
  });

  app.post('/api/reviews', optionalUser, (req: AuthedRequest, res) => {
    const { productId, authorName, authorCity, rating, title, comment, fitFeedback } = req.body ?? {};
    const store = getStore();
    const product = store.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const cleanName = String(authorName ?? req.user?.fullName ?? '').trim();
    const cleanTitle = String(title ?? '').trim();
    const cleanComment = String(comment ?? '').trim();
    const numericRating = Number(rating);

    if (!cleanName || !cleanTitle || !cleanComment || numericRating < 1 || numericRating > 5) {
      res.status(400).json({ error: 'Please complete your name, rating (1-5), title, and review.' });
      return;
    }

    const newReview = {
      id: `rev_${crypto.randomUUID().slice(0, 8)}`,
      productId: product.id,
      productName: product.name,
      userId: req.user?.id,
      authorName: cleanName.slice(0, 80),
      authorCity: String(authorCity ?? 'Mumbai').trim().slice(0, 60) || 'Mumbai',
      rating: Math.round(numericRating),
      title: cleanTitle.slice(0, 120),
      comment: cleanComment.slice(0, 1000),
      verifiedPurchase: Boolean(req.user),
      fitFeedback:
        fitFeedback === 'Runs Small' || fitFeedback === 'Runs Large'
          ? fitFeedback
          : ('True to Size' as const),
      createdAt: new Date().toISOString(),
    };

    store.reviews.unshift(newReview);
    const productReviews = store.reviews.filter((r) => r.productId === product.id);
    const avg =
      productReviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, productReviews.length);
    product.rating = Number(avg.toFixed(1));
    product.reviewCount += 1;
    saveStore();

    res.status(201).json({ review: newReview });
  });

  // ===================== AUTHENTICATION =====================
  app.post('/api/auth/otp/request', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const { email, purpose, fullName } = req.body ?? {};
    const cleanEmail = String(email ?? '').trim().toLowerCase();

    if (!validateEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!isOtpPurpose(purpose)) {
      res.status(400).json({ error: 'Invalid OTP verification purpose.' });
      return;
    }

    const store = getStore();
    const existingUser = store.users.find((u) => u.email === cleanEmail);

    if (purpose === 'signup' && existingUser) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    // Avoid revealing whether an email exists on password reset requests
    if (purpose === 'reset' && !existingUser) {
      res.json({
        message: 'If an account matches this email, a 6-digit verification code has been sent.',
        status: 'sent',
        cooldownSeconds: 30,
        expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      });
      return;
    }

    const challenge = otpManager.createChallenge(purpose, cleanEmail);
    if (!challenge.ok) {
      res.status(429).json({
        error: challenge.message,
        reason: challenge.reason,
        retryAfterSeconds: challenge.retryAfterSeconds,
      });
      return;
    }

    const recipientName =
      existingUser?.fullName ||
      String(fullName ?? '').trim().slice(0, 80) ||
      deriveNameFromEmail(cleanEmail);

    const { logEntry, result } = await dispatchOtpEmail({
      userId: existingUser?.id,
      fullName: recipientName,
      email: cleanEmail,
      code: challenge.code,
      purpose,
      expiresMinutes: Math.round(OTP_TTL_MS / 60_000),
    });
    store.emailLogs.unshift(logEntry);
    if (store.emailLogs.length > 500) {
      store.emailLogs = store.emailLogs.slice(0, 500);
    }
    saveStore();

    if (result.status === 'failed') {
      otpManager.clearChallenge(purpose, cleanEmail);
      res.status(502).json({
        error: result.message || 'Could not deliver the OTP email right now. Please try again.',
      });
      return;
    }

    const responseMessage =
      result.status === 'preview'
        ? 'No live email sender is configured yet. Please configure Gmail SMTP in Secrets to deliver OTP emails.'
        : purpose === 'reset'
          ? 'If an account matches this email, a 6-digit verification code has been sent.'
          : `A 6-digit verification code has been sent to ${cleanEmail}.`;

    res.json({
      message: responseMessage,
      status: result.status,
      provider: result.provider,
      cooldownSeconds: challenge.cooldownSeconds,
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    });
  });

  app.post('/api/auth/otp/verify', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const { email, code, purpose, rememberMe } = req.body ?? {};
    const cleanEmail = String(email ?? '').trim().toLowerCase();

    if (!validateEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!isOtpPurpose(purpose)) {
      res.status(400).json({ error: 'Invalid OTP verification purpose.' });
      return;
    }
    if (purpose === 'reset') {
      res.status(400).json({
        error: 'Submit your 6-digit reset code together with your new password to complete recovery.',
      });
      return;
    }

    const cleanCode = normalizeOtpCode(code);
    if (cleanCode.length !== 6) {
      res.status(400).json({ error: 'Please enter the complete 6-digit verification code.' });
      return;
    }

    const check = otpManager.verifyChallenge(purpose, cleanEmail, cleanCode);
    if (!check.ok) {
      res.status(400).json({
        error: check.message,
        reason: check.reason,
        remainingAttempts: check.remainingAttempts,
      });
      return;
    }

    if (purpose === 'signup') {
      res.json({
        verified: true,
        emailVerifiedToken: signEmailVerifiedToken(cleanEmail),
      });
      return;
    }

    const store = getStore();
    let user = store.users.find((u) => u.email === cleanEmail);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = {
        id: `usr_${crypto.randomUUID().slice(0, 10)}`,
        fullName: deriveNameFromEmail(cleanEmail),
        email: cleanEmail,
        phone: '',
        role: 'customer',
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        addresses: [],
        cart: [],
        wishlist: [],
        createdAt: new Date().toISOString(),
      };
      store.users.push(user);
      saveStore();
    }

    const maxAgeSec = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
    const token = signToken({
      sub: user.id,
      role: 'customer',
      exp: Date.now() + maxAgeSec * 1000,
    });
    setSessionCookie(res, req, 'velora_session', token, maxAgeSec);

    res.json({
      verified: true,
      isNewUser,
      user: sanitizeUser(user),
      token,
      addresses: user.addresses,
      cart: user.cart,
      wishlist: user.wishlist,
    });
  });

  app.post('/api/auth/signup', async (req, res) => {
    const {
      fullName,
      email,
      phone,
      password,
      confirmPassword,
      acceptTerms,
      emailVerifiedToken,
    } = req.body ?? {};
    const cleanName = String(fullName ?? '').trim();
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const cleanPhone = String(phone ?? '').trim();
    const rawPassword = String(password ?? '');

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!validateEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!validatePhone(cleanPhone)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' });
      return;
    }
    const pwCheck = validatePasswordStrength(rawPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.message });
      return;
    }
    if (rawPassword !== String(confirmPassword ?? '')) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }
    if (!acceptTerms) {
      res.status(400).json({ error: 'Please accept the Terms & Conditions to create an account.' });
      return;
    }
    if (!verifyEmailVerifiedToken(String(emailVerifiedToken ?? ''), cleanEmail)) {
      res.status(400).json({
        error: 'Please verify your email address with the 6-digit OTP first.',
      });
      return;
    }

    const store = getStore();
    if (store.users.some((u) => u.email === cleanEmail || u.phone === cleanPhone)) {
      res.status(409).json({ error: 'An account with this email or phone already exists.' });
      return;
    }

    const newUser: StoredUser = {
      id: `usr_${crypto.randomUUID().slice(0, 10)}`,
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'customer',
      passwordHash: hashPassword(rawPassword),
      addresses: [],
      cart: [],
      wishlist: [],
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);

    const { logEntry, result: welcomeEmail } = await dispatchWelcomeEmail({
      userId: newUser.id,
      fullName: newUser.fullName,
      email: newUser.email,
      appUrl: process.env.APP_URL,
    });
    store.emailLogs.unshift(logEntry);
    if (store.emailLogs.length > 500) {
      store.emailLogs = store.emailLogs.slice(0, 500);
    }
    saveStore();

    const token = signToken({
      sub: newUser.id,
      role: 'customer',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });
    setSessionCookie(res, req, 'velora_session', token, 7 * 24 * 60 * 60);
    res.status(201).json({
      user: sanitizeUser(newUser),
      token,
      addresses: newUser.addresses,
      cart: newUser.cart,
      wishlist: newUser.wishlist,
      welcomeEmail,
    });
  });

  app.post('/api/auth/signin', async (req, res) => {
    const { identifier, password, rememberMe } = req.body ?? {};
    const cleanId = String(identifier ?? '').trim().toLowerCase();
    const rawPassword = String(password ?? '');

    if (!cleanId || !rawPassword) {
      res.status(400).json({ error: 'Please enter your email/phone and password.' });
      return;
    }

    const store = getStore();
    const normalizedPhone = cleanId.replace(/[\s\-()+]/g, '');
    const user = store.users.find(
      (u) =>
        u.email === cleanId ||
        u.phone.replace(/[\s\-()+]/g, '') === normalizedPhone,
    );

    if (!user || !verifyPassword(rawPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email/phone or password.' });
      return;
    }

    const maxAgeSec = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
    const token = signToken({
      sub: user.id,
      role: 'customer',
      exp: Date.now() + maxAgeSec * 1000,
    });
    setSessionCookie(res, req, 'velora_session', token, maxAgeSec);

    try {
      const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
      const { logEntry } = await dispatchSignInEmail({
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        appUrl: process.env.APP_URL || origin,
      });
      store.emailLogs.unshift(logEntry);
      if (store.emailLogs.length > 500) {
        store.emailLogs = store.emailLogs.slice(0, 500);
      }
      saveStore();
    } catch {
      // Non-blocking email alert
    }

    res.json({
      user: sanitizeUser(user),
      token,
      addresses: user.addresses,
      cart: user.cart,
      wishlist: user.wishlist,
    });
  });

  // Rate-limit Google sign-in alert emails per UID (1 per 60s)
  const googleNotifyCooldown = new Map<string, number>();
  let cachedFirebaseApiKey: string | null = null;
  function getFirebaseApiKey(): string | null {
    if (cachedFirebaseApiKey !== null) return cachedFirebaseApiKey;
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
        cachedFirebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
        return cachedFirebaseApiKey;
      }
    } catch {
      // Ignore
    }
    return null;
  }

  app.post('/api/auth/google-signin-notify', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
    if (!idToken) {
      res.status(401).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    const apiKey = getFirebaseApiKey();
    if (!apiKey) {
      res.status(500).json({ error: 'Firebase configuration unavailable.' });
      return;
    }

    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        },
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: 'Invalid Firebase ID token.' });
        return;
      }
      const lookupData = (await lookupRes.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
        }>;
      };
      const verified = lookupData.users?.[0];
      if (!verified?.localId || !verified.email || !verified.emailVerified) {
        res.status(403).json({ error: 'Verified Google email required.' });
        return;
      }

      const lastSent = googleNotifyCooldown.get(verified.localId) ?? 0;
      if (Date.now() - lastSent < 60_000) {
        res.json({ skipped: true, message: 'Sign-in email already sent recently.' });
        return;
      }
      googleNotifyCooldown.set(verified.localId, Date.now());

      const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
      const { logEntry, result } = await dispatchSignInEmail({
        userId: verified.localId,
        fullName: verified.displayName || verified.email.split('@')[0],
        email: verified.email,
        appUrl: process.env.APP_URL || origin,
      });
      const store = getStore();
      store.emailLogs.unshift(logEntry);
      if (store.emailLogs.length > 500) {
        store.emailLogs = store.emailLogs.slice(0, 500);
      }
      saveStore();
      res.json({ email: result });
    } catch {
      res.status(502).json({ error: 'Could not verify Google sign-in token.' });
    }
  });

  app.post('/api/auth/signout', (req, res) => {
    clearSessionCookie(res, req, 'velora_session');
    res.json({ success: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractToken(req, 'velora_session');
    if (!token) {
      res.json({ user: null });
      return;
    }
    const payload = verifyToken(token);
    if (!payload || payload.role !== 'customer') {
      res.json({ user: null });
      return;
    }
    const store = getStore();
    const user = store.users.find((u) => u.id === payload.sub);
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({
      user: sanitizeUser(user),
      token,
      addresses: user.addresses,
      cart: user.cart,
      wishlist: user.wishlist,
    });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const cleanEmail = String(req.body?.email ?? '').trim().toLowerCase();
    if (!validateEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const store = getStore();
    const user = store.users.find((u) => u.email === cleanEmail);
    if (!user) {
      res.json({
        message: 'If an account matches this email, a 6-digit verification code has been sent.',
        cooldownSeconds: 30,
      });
      return;
    }

    const challenge = otpManager.createChallenge('reset', cleanEmail);
    if (!challenge.ok) {
      res.status(429).json({
        error: challenge.message,
        reason: challenge.reason,
        retryAfterSeconds: challenge.retryAfterSeconds,
      });
      return;
    }

    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;

    const { logEntry, result } = await dispatchOtpEmail({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      code: challenge.code,
      purpose: 'reset',
      expiresMinutes: Math.round(OTP_TTL_MS / 60_000),
    });
    store.emailLogs.unshift(logEntry);
    if (store.emailLogs.length > 500) {
      store.emailLogs = store.emailLogs.slice(0, 500);
    }
    saveStore();

    if (result.status === 'failed') {
      otpManager.clearChallenge('reset', cleanEmail);
      res.status(502).json({
        error: result.message || 'Could not send password reset code right now. Please try again.',
      });
      return;
    }

    res.json({
      message:
        result.status === 'preview'
          ? 'No live email sender is configured yet. Please configure Gmail SMTP in Secrets to send reset codes.'
          : 'If an account matches this email, a 6-digit verification code has been sent.',
      status: result.status,
      provider: result.provider,
      cooldownSeconds: challenge.cooldownSeconds,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    if (!verifyMutationOrigin(req)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const { email, code, newPassword, confirmPassword } = req.body ?? {};
    const cleanEmail = String(email ?? '').trim().toLowerCase();
    const rawCode = String(code ?? '').trim();
    const rawPw = String(newPassword ?? '');

    if (!validateEmail(cleanEmail) || !rawCode) {
      res.status(400).json({ error: 'Email and 6-digit OTP verification code are required.' });
      return;
    }
    const pwCheck = validatePasswordStrength(rawPw);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.message });
      return;
    }
    if (rawPw !== String(confirmPassword ?? '')) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const store = getStore();
    const user = store.users.find((u) => u.email === cleanEmail);
    const otpCheck = otpManager.verifyChallenge('reset', cleanEmail, rawCode);

    let verifiedLegacy = false;
    if (!otpCheck.ok && otpCheck.reason === 'missing' && user?.resetTokenHash && user.resetTokenExpiresAt) {
      if (Date.now() <= user.resetTokenExpiresAt) {
        const expectedBuf = Buffer.from(user.resetTokenHash, 'hex');
        const actualBuf = Buffer.from(
          crypto.createHash('sha256').update(rawCode.toUpperCase()).digest('hex'),
          'hex',
        );
        if (
          expectedBuf.length === actualBuf.length &&
          crypto.timingSafeEqual(expectedBuf, actualBuf)
        ) {
          verifiedLegacy = true;
        }
      }
    }

    if (!user || (!otpCheck.ok && !verifiedLegacy)) {
      res.status(400).json({
        error: !otpCheck.ok ? otpCheck.message : 'Invalid or expired reset verification code.',
      });
      return;
    }

    user.passwordHash = hashPassword(rawPw);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    saveStore();
    res.json({ message: 'Your password has been updated. You can now sign in.' });
  });

  // ===================== USER ACCOUNT & CART/WISHLIST =====================
  app.put('/api/account/profile', requireUser, (req: AuthedRequest, res) => {
    const user = req.user!;
    const fullName = String(req.body?.fullName ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!validatePhone(phone)) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }

    user.fullName = fullName;
    user.phone = phone;
    saveStore();
    res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/account/messages', requireUser, (req: AuthedRequest, res) => {
    const store = getStore();
    const userId = req.user!.id;
    const messages = store.emailLogs.filter((entry) => entry.userId === userId).slice(0, 20);
    const provider = getEmailProviderStatus();
    res.json({
      messages,
      providerStatus: {
        configured: provider.configured,
        provider: provider.provider,
      },
    });
  });

  app.post('/api/account/resend-welcome', requireUser, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const store = getStore();
    const latest = store.emailLogs.find((entry) => entry.userId === user.id && entry.type === 'welcome');
    if (latest) {
      const elapsedMs = Date.now() - new Date(latest.createdAt).getTime();
      if (elapsedMs < 60_000) {
        const waitSec = Math.ceil((60_000 - elapsedMs) / 1000);
        res.status(429).json({
          error: `Please wait ${waitSec} seconds before resending your welcome email.`,
        });
        return;
      }
    }

    const { logEntry, result: welcomeEmail } = await dispatchWelcomeEmail({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      appUrl: process.env.APP_URL,
    });
    store.emailLogs.unshift(logEntry);
    if (store.emailLogs.length > 500) {
      store.emailLogs = store.emailLogs.slice(0, 500);
    }
    saveStore();

    res.json({ welcomeEmail, messageEntry: logEntry });
  });

  app.put('/api/account/password', requireUser, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
    if (!verifyPassword(String(currentPassword ?? ''), user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const pwCheck = validatePasswordStrength(String(newPassword ?? ''));
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.message });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New passwords do not match.' });
      return;
    }
    user.passwordHash = hashPassword(String(newPassword));
    saveStore();
    res.json({ message: 'Password updated successfully.' });
  });

  app.get('/api/account/addresses', requireUser, (req: AuthedRequest, res) => {
    res.json({ addresses: req.user!.addresses });
  });

  app.post('/api/account/addresses', requireUser, (req: AuthedRequest, res) => {
    const user = req.user!;
    const { label, fullName, phone, line1, line2, city, state, postalCode, country, isDefault } =
      req.body ?? {};
    const requestedCountry = country ? String(country).trim() : 'India';
    if (!isSupportedCountry(requestedCountry)) {
      res.status(400).json({ error: 'Selected country is not currently supported for shipping.' });
      return;
    }
    const countryConfig = getCountryConfig(requestedCountry);
    if (!fullName || !phone || !line1 || !city || !state) {
      res.status(400).json({ error: 'Please complete all required address fields.' });
      return;
    }
    if (!validatePhone(String(phone))) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }
    const postalCheck = validatePostalCode(String(postalCode ?? ''), countryConfig.name);
    if (!postalCheck.valid) {
      res.status(400).json({ error: postalCheck.message });
      return;
    }
    if (isDefault) {
      for (const addr of user.addresses) addr.isDefault = false;
    }
    const newAddr = {
      id: `addr_${crypto.randomUUID().slice(0, 8)}`,
      label: String(label ?? 'Home').trim().slice(0, 40) || 'Home',
      fullName: String(fullName).trim(),
      phone: String(phone).trim(),
      line1: String(line1).trim(),
      line2: line2 ? String(line2).trim() : '',
      city: String(city).trim(),
      state: String(state).trim(),
      postalCode: normalizePostalCodeForStorage(String(postalCode ?? ''), countryConfig.name),
      country: countryConfig.name,
      isDefault: Boolean(isDefault) || user.addresses.length === 0,
    };
    user.addresses.push(newAddr);
    saveStore();
    res.status(201).json({ addresses: user.addresses });
  });

  app.delete('/api/account/addresses/:id', requireUser, (req: AuthedRequest, res) => {
    const user = req.user!;
    user.addresses = user.addresses.filter((a) => a.id !== req.params.id);
    if (user.addresses.length > 0 && !user.addresses.some((a) => a.isDefault)) {
      user.addresses[0].isDefault = true;
    }
    saveStore();
    res.json({ addresses: user.addresses });
  });

  app.put('/api/cart', requireUser, (req: AuthedRequest, res) => {
    const items = Array.isArray(req.body?.items) ? (req.body.items as CartItem[]) : [];
    req.user!.cart = items.slice(0, 50);
    saveStore();
    res.json({ cart: req.user!.cart });
  });

  app.put('/api/wishlist', requireUser, (req: AuthedRequest, res) => {
    const productIds = Array.isArray(req.body?.productIds)
      ? (req.body.productIds as unknown[]).map(String)
      : [];
    req.user!.wishlist = Array.from(new Set(productIds)).slice(0, 100);
    saveStore();
    res.json({ wishlist: req.user!.wishlist });
  });

  // ===================== CHECKOUT, RAZORPAY TEST & ORDERS =====================
  app.post('/api/payments/razorpay-order', (req, res) => {
    const amountInr = Number(req.body?.amountInr ?? 0);
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_velora_sandbox';
    const orderId = `order_VLR${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    res.json({
      mode: 'test',
      keyId: razorpayKeyId,
      razorpayOrderId: orderId,
      amountPaise: Math.round(amountInr * 100),
      currency: 'INR',
    });
  });

  app.post('/api/orders', optionalUser, async (req: AuthedRequest, res) => {
    const {
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      deliveryMethod,
      paymentMethod,
      paymentReference,
      promoCode,
      items,
    } = req.body ?? {};

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }
    if (!customerName || !validateEmail(String(customerEmail ?? '')) || !validatePhone(String(customerPhone ?? ''))) {
      res.status(400).json({ error: 'Please provide valid customer contact information.' });
      return;
    }
    if (!shippingAddress?.line1 || !shippingAddress?.city || !shippingAddress?.state) {
      res.status(400).json({ error: 'Please complete your shipping address.' });
      return;
    }
    const requestedCountry = shippingAddress?.country
      ? String(shippingAddress.country).trim()
      : 'India';
    if (!isSupportedCountry(requestedCountry)) {
      res.status(400).json({ error: 'Selected shipping country is not supported.' });
      return;
    }
    const countryConfig = getCountryConfig(requestedCountry);
    const postalCheck = validatePostalCode(
      String(shippingAddress.postalCode ?? ''),
      countryConfig.name,
    );
    if (!postalCheck.valid) {
      res.status(400).json({ error: postalCheck.message });
      return;
    }
    const normalizedPostal = normalizePostalCodeForStorage(
      String(shippingAddress.postalCode ?? ''),
      countryConfig.name,
    );

    const allowedMethods = getAvailableDeliveryMethods(countryConfig.name);
    const rawMethod: DeliveryMethod =
      deliveryMethod === 'express' || deliveryMethod === 'sameday' ? deliveryMethod : 'standard';
    const method: DeliveryMethod = allowedMethods.includes(rawMethod) ? rawMethod : 'standard';
    const payMethod: PaymentMethod =
      paymentMethod === 'upi' ||
      paymentMethod === 'card' ||
      paymentMethod === 'cod' ||
      paymentMethod === 'razorpay'
        ? paymentMethod
        : 'razorpay';

    const store = getStore();
    const resolvedItems: Order['items'] = [];
    const calcInput: { priceInr: number; discountPriceInr: number | null; quantity: number }[] = [];

    for (const rawItem of items) {
      const product = store.products.find((p) => p.id === rawItem.productId);
      if (!product) {
        res.status(400).json({ error: 'One or more products in your bag are no longer available.' });
        return;
      }
      const qty = Math.max(1, Math.min(10, Math.floor(Number(rawItem.quantity) || 1)));
      if (product.stock < qty) {
        res.status(400).json({ error: `Insufficient stock for ${product.name}.` });
        return;
      }
      const unitPrice = getEffectivePrice(product);
      calcInput.push({
        priceInr: product.priceInr,
        discountPriceInr: product.discountPriceInr,
        quantity: qty,
      });
      resolvedItems.push({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        size: String(rawItem.size || product.sizes[0] || 'M'),
        color: String(rawItem.color || product.colors[0]?.name || 'Obsidian Black'),
        quantity: qty,
        unitPriceInr: unitPrice,
        imageUrl: product.images[0]?.url || '',
        focalPosition: product.images[0]?.focalPosition || 'center',
      });
    }

    // Decrement inventory
    for (const item of resolvedItems) {
      const product = store.products.find((p) => p.id === item.productId);
      if (product) product.stock = Math.max(0, product.stock - item.quantity);
    }

    const totals = calculateCartTotals(calcInput, method, promoCode);
    const randomNum = 1050 + store.orders.length + Math.floor(Math.random() * 80);
    const orderNumber = `VLR-2026-${randomNum}`;
    const now = new Date().toISOString();

    const newOrder: Order = {
      id: `ord_${crypto.randomUUID().slice(0, 10)}`,
      orderNumber,
      userId: req.user?.id ?? null,
      customerName: String(customerName).trim(),
      customerEmail: String(customerEmail).trim().toLowerCase(),
      customerPhone: String(customerPhone).trim(),
      shippingAddress: {
        fullName: String(shippingAddress.fullName || customerName).trim(),
        phone: String(shippingAddress.phone || customerPhone).trim(),
        line1: String(shippingAddress.line1).trim(),
        line2: shippingAddress.line2 ? String(shippingAddress.line2).trim() : '',
        city: String(shippingAddress.city).trim(),
        state: String(shippingAddress.state).trim(),
        postalCode: normalizedPostal,
        country: countryConfig.name,
      },
      deliveryMethod: method,
      paymentMethod: payMethod,
      paymentStatus: payMethod === 'cod' ? 'Pending COD' : 'Paid',
      paymentReference:
        payMethod === 'cod'
          ? 'COD-DUE-ON-DELIVERY'
          : String(paymentReference || `pay_VLR${crypto.randomBytes(4).toString('hex')}`),
      promoCode: totals.appliedPromoCode,
      subtotalInr: totals.subtotalInr,
      discountInr: totals.promoDiscountInr,
      shippingInr: totals.shippingInr,
      gstIncludedInr: totals.gstIncludedInr,
      totalInr: totals.totalInr,
      status: 'Confirmed',
      estimatedDelivery: getDeliveryEta(method, countryConfig.name),
      trackingCode: countryConfig.isDomestic
        ? `BD-IN-${Math.floor(10000000 + Math.random() * 89999999)}`
        : `VLR-${countryConfig.code}-${Math.floor(10000000 + Math.random() * 89999999)}`,
      items: resolvedItems,
      createdAt: now,
      updatedAt: now,
    };

    store.orders.unshift(newOrder);
    if (req.user) {
      req.user.cart = [];
    }

    let orderEmail: { status: string; provider: string; message: string } | null = null;
    try {
      const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
      const { logEntry, result } = await dispatchOrderConfirmationEmail({
        order: newOrder,
        appUrl: process.env.APP_URL || origin,
      });
      orderEmail = result;
      store.emailLogs.unshift(logEntry);
      if (store.emailLogs.length > 500) {
        store.emailLogs = store.emailLogs.slice(0, 500);
      }
    } catch {
      orderEmail = {
        status: 'failed',
        provider: 'none',
        message: 'Could not dispatch order confirmation email.',
      };
    }

    saveStore();
    res.status(201).json({ order: newOrder, orderEmail });
  });

  app.get('/api/orders', requireUser, (req: AuthedRequest, res) => {
    const store = getStore();
    const userOrders = store.orders.filter(
      (o) => o.userId === req.user!.id || o.customerEmail === req.user!.email,
    );
    res.json({ orders: userOrders });
  });

  app.get('/api/orders/track/:orderNumber', (req, res) => {
    const store = getStore();
    const queryNum = req.params.orderNumber.trim().toUpperCase();
    const order = store.orders.find(
      (o) => o.orderNumber.toUpperCase() === queryNum || o.id === req.params.orderNumber,
    );
    if (!order) {
      res.status(404).json({ error: `No order found matching "${req.params.orderNumber}".` });
      return;
    }
    res.json({
      order: {
        orderNumber: order.orderNumber,
        status: order.status,
        estimatedDelivery: order.estimatedDelivery,
        trackingCode: order.trackingCode,
        deliveryMethod: order.deliveryMethod,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        subtotalInr: order.subtotalInr,
        discountInr: order.discountInr,
        shippingInr: order.shippingInr,
        totalInr: order.totalInr,
        shippingCity: order.shippingAddress.city,
        shippingState: order.shippingAddress.state,
        shippingCountry: order.shippingAddress.country,
        items: order.items,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
    });
  });

  // ===================== NEWSLETTER & CONTACT =====================
  app.post('/api/newsletter', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!validateEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const store = getStore();
    if (!store.newsletterEmails.includes(email)) {
      store.newsletterEmails.push(email);
      saveStore();
    }
    res.json({ message: 'Welcome to VÉLORA Private Client Dispatch.' });
  });

  app.post('/api/contact', (req, res) => {
    const { name, email, subject, message } = req.body ?? {};
    if (!name || !validateEmail(String(email ?? '')) || !message) {
      res.status(400).json({ error: 'Please complete your name, valid email, and message.' });
      return;
    }
    const store = getStore();
    store.contacts.unshift({
      id: `msg_${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      subject: String(subject ?? 'Client Inquiry').trim(),
      message: String(message).trim(),
      createdAt: new Date().toISOString(),
    });
    saveStore();
    res.status(201).json({ message: 'Your inquiry has been received by our Client Concierge.' });
  });

  // ===================== ADMIN AUTH & DASHBOARD =====================
  app.get('/api/admin/bootstrap-status', (req, res) => {
    const store = getStore();
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const claimed = envPasscodeSet || Boolean(store.adminCredentialHash);

    const token = extractToken(req, 'velora_admin_session');
    const payload = token ? verifyToken(token) : null;
    const isAuthenticated = Boolean(payload && payload.role === 'admin');
    if (!isAuthenticated && req.headers.cookie?.includes('velora_admin_session=')) {
      clearSessionCookie(res, req, 'velora_admin_session');
    }

    res.json({
      claimed,
      envConfigured: envPasscodeSet,
      isAuthenticated,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const store = getStore();
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (envPasscodeSet || store.adminCredentialHash) {
      res.status(409).json({ error: 'Admin access has already been configured. Please sign in.' });
      return;
    }
    const passcode = String(req.body?.passcode ?? '');
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
      return;
    }
    store.adminCredentialHash = hashPassword(passcode);
    saveStore();

    const token = signToken({
      sub: 'admin',
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    setSessionCookie(res, req, 'velora_admin_session', token, 12 * 60 * 60);
    res.status(201).json({ token, message: 'Admin console claimed and unlocked.' });
  });

  app.post('/api/admin/login', (req, res) => {
    const store = getStore();
    const passcode = String(req.body?.passcode ?? '');
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    let valid = false;
    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (store.adminCredentialHash) {
      valid = verifyPassword(passcode, store.adminCredentialHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }

    const token = signToken({
      sub: 'admin',
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    setSessionCookie(res, req, 'velora_admin_session', token, 12 * 60 * 60);
    res.json({ token });
  });

  app.post('/api/admin/logout', (req, res) => {
    clearSessionCookie(res, req, 'velora_admin_session');
    res.json({ success: true });
  });

  app.get('/api/admin/emails', requireAdmin, (_req, res) => {
    const store = getStore();
    const providerStatus = getEmailProviderStatus();
    const smtpDiagnostics = getAdminSmtpDiagnostics();
    res.json({
      providerStatus,
      smtpDiagnostics,
      emails: store.emailLogs.slice(0, 100),
    });
  });

  app.post('/api/admin/emails/test', requireAdmin, async (req, res) => {
    const rawTarget = normalizeSmtpUser(
      String(req.body?.toEmail || process.env.SMTP_USER || DEFAULT_SMTP_USER),
      DEFAULT_SMTP_USER,
    );
    if (!validateEmail(rawTarget)) {
      res.status(400).json({ error: 'Please enter a valid recipient email address.' });
      return;
    }
    const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
    const { logEntry, result } = await dispatchSignInEmail({
      userId: 'admin_test',
      fullName: 'VÉLORA Admin Test',
      email: rawTarget,
      appUrl: process.env.APP_URL || origin,
    });
    const store = getStore();
    store.emailLogs.unshift(logEntry);
    if (store.emailLogs.length > 500) {
      store.emailLogs = store.emailLogs.slice(0, 500);
    }
    saveStore();
    res.json({ result, logEntry, providerStatus: getEmailProviderStatus() });
  });

  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
    const store = getStore();
    const totalSalesInr = store.orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + o.totalInr, 0);

    const categorySales: Record<string, number> = {};
    for (const order of store.orders) {
      for (const item of order.items) {
        const prod = store.products.find((p) => p.id === item.productId);
        const cat = prod?.category || 'Atelier';
        categorySales[cat] = (categorySales[cat] || 0) + item.unitPriceInr * item.quantity;
      }
    }

    res.json({
      kpis: {
        totalSalesInr,
        totalOrders: store.orders.length,
        totalCustomers: store.users.length + 1,
        totalProducts: store.products.length,
        lowStockCount: store.products.filter((p) => p.stock < 12).length,
      },
      categorySales,
      orders: store.orders,
      customers: store.users.map((u) => ({
        ...sanitizeUser(u),
        orderCount: store.orders.filter((o) => o.userId === u.id || o.customerEmail === u.email).length,
      })),
      products: store.products,
    });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    const name = String(body.name ?? '').trim();
    const priceInr = Number(body.priceInr);
    if (!name || !Number.isFinite(priceInr) || priceInr <= 0) {
      res.status(400).json({ error: 'Product name and valid INR price are required.' });
      return;
    }

    const store = getStore();
    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const gender = body.gender === 'men' ? 'men' : 'women';
    const category = body.category || (gender === 'men' ? 'T-Shirts' : 'Dresses');
    const defaultImg = getSoloProductImage(gender, category);

    const newProduct: Product = {
      id: `prod_${crypto.randomUUID().slice(0, 6)}`,
      slug: `${slugBase}-${Date.now().toString().slice(-4)}`,
      sku: String(body.sku || `VLR-${Date.now().toString().slice(-5)}`),
      name,
      subtitle: String(body.subtitle || 'Atelier limited seasonal release'),
      description: String(body.description || 'Crafted in our contemporary minimalist studio.'),
      materialAndCare: String(body.materialAndCare || '100% Organic Cotton. Cold gentle wash.'),
      gender,
      category,
      collectionTags: Array.isArray(body.collectionTags) ? body.collectionTags : ['new-arrivals'],
      priceInr: Math.round(priceInr),
      discountPriceInr:
        body.discountPriceInr && Number(body.discountPriceInr) > 0
          ? Math.round(Number(body.discountPriceInr))
          : null,
      sizes: Array.isArray(body.sizes) && body.sizes.length ? body.sizes : ['XS', 'S', 'M', 'L', 'XL'],
      colors:
        Array.isArray(body.colors) && body.colors.length
          ? body.colors
          : [{ name: 'Obsidian Black', hex: '#111111' }],
      images: [
        {
          url: String(body.imageUrl || defaultImg),
          focalPosition: '50% 25%',
          zoomScale: 1,
          label: 'Studio View',
        },
      ],
      rating: 5.0,
      reviewCount: 0,
      stock: Math.max(0, Math.floor(Number(body.stock ?? 20))),
      featured: Boolean(body.featured),
      createdAt: new Date().toISOString(),
    };

    store.products.unshift(newProduct);
    saveStore();
    res.status(201).json({ product: newProduct });
  });

  app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
    const store = getStore();
    const product = store.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const body = req.body ?? {};
    if (body.name) product.name = String(body.name).trim();
    if (body.subtitle) product.subtitle = String(body.subtitle).trim();
    if (body.description) product.description = String(body.description).trim();
    if (body.category) product.category = body.category;
    if (body.gender === 'men' || body.gender === 'women') product.gender = body.gender;
    if (Number.isFinite(Number(body.priceInr)) && Number(body.priceInr) > 0) {
      product.priceInr = Math.round(Number(body.priceInr));
    }
    if (body.discountPriceInr !== undefined) {
      product.discountPriceInr =
        body.discountPriceInr && Number(body.discountPriceInr) > 0
          ? Math.round(Number(body.discountPriceInr))
          : null;
    }
    if (Number.isFinite(Number(body.stock)) && Number(body.stock) >= 0) {
      product.stock = Math.floor(Number(body.stock));
    }
    saveStore();
    res.json({ product });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const store = getStore();
    const before = store.products.length;
    store.products = store.products.filter((p) => p.id !== req.params.id);
    if (store.products.length === before) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    saveStore();
    res.json({ success: true });
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const store = getStore();
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const allowed = ['Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
    if (!allowed.includes(req.body?.status)) {
      res.status(400).json({ error: 'Invalid order status' });
      return;
    }
    order.status = req.body.status;
    order.updatedAt = new Date().toISOString();
    saveStore();
    res.json({ order });
  });

  app.post('/api/admin/orders/:id/resend-email', requireAdmin, async (req, res) => {
    const store = getStore();
    let order = store.orders.find(
      (o) => o.id === req.params.id || o.orderNumber.toUpperCase() === req.params.id.toUpperCase(),
    );

    if (!order && req.body?.order && typeof req.body.order === 'object') {
      const candidate = req.body.order as Partial<Order>;
      const customerEmail = String(candidate.customerEmail ?? '').trim().toLowerCase();
      const orderNumber = String(candidate.orderNumber ?? req.params.id).trim().slice(0, 40);
      const rawItems = Array.isArray(candidate.items) ? candidate.items.slice(0, 40) : [];
      if (!validateEmail(customerEmail) || !orderNumber || rawItems.length === 0) {
        res.status(400).json({ error: 'Invalid cloud order payload for email resend.' });
        return;
      }
      const allowedStatuses: Order['status'][] = [
        'Confirmed',
        'Packed',
        'Shipped',
        'Out for Delivery',
        'Delivered',
        'Cancelled',
      ];
      const allowedDelivery: DeliveryMethod[] = ['standard', 'express', 'sameday'];
      const allowedPayments: PaymentMethod[] = ['razorpay', 'upi', 'card', 'cod'];
      const addr = (candidate.shippingAddress ?? {}) as Partial<Order['shippingAddress']>;
      order = {
        id: String(candidate.id ?? req.params.id).trim().slice(0, 128),
        orderNumber,
        userId: candidate.userId ? String(candidate.userId).slice(0, 128) : null,
        customerName: String(candidate.customerName ?? 'Valued Client').trim().slice(0, 100),
        customerEmail,
        customerPhone: String(candidate.customerPhone ?? '').trim().slice(0, 32),
        shippingAddress: {
          fullName: String(addr.fullName ?? candidate.customerName ?? '').trim().slice(0, 100),
          phone: String(addr.phone ?? candidate.customerPhone ?? '').trim().slice(0, 32),
          line1: String(addr.line1 ?? '').trim().slice(0, 160),
          line2: addr.line2 ? String(addr.line2).trim().slice(0, 160) : undefined,
          city: String(addr.city ?? '').trim().slice(0, 80),
          state: String(addr.state ?? '').trim().slice(0, 80),
          postalCode: String(addr.postalCode ?? '').trim().slice(0, 16),
          country: String(addr.country ?? 'India').trim().slice(0, 64),
        },
        deliveryMethod: allowedDelivery.includes(candidate.deliveryMethod as DeliveryMethod)
          ? (candidate.deliveryMethod as DeliveryMethod)
          : 'standard',
        paymentMethod: allowedPayments.includes(candidate.paymentMethod as PaymentMethod)
          ? (candidate.paymentMethod as PaymentMethod)
          : 'razorpay',
        paymentStatus:
          candidate.paymentStatus === 'Pending COD' || candidate.paymentStatus === 'Failed'
            ? candidate.paymentStatus
            : 'Paid',
        paymentReference: String(candidate.paymentReference ?? '').trim().slice(0, 120),
        promoCode: candidate.promoCode ? String(candidate.promoCode).trim().slice(0, 40) : null,
        subtotalInr: Math.max(0, Number(candidate.subtotalInr ?? 0)),
        discountInr: Math.max(0, Number(candidate.discountInr ?? 0)),
        shippingInr: Math.max(0, Number(candidate.shippingInr ?? 0)),
        gstIncludedInr: Math.max(0, Number(candidate.gstIncludedInr ?? 0)),
        totalInr: Math.max(0, Number(candidate.totalInr ?? 0)),
        status: allowedStatuses.includes(candidate.status as Order['status'])
          ? (candidate.status as Order['status'])
          : 'Confirmed',
        estimatedDelivery: String(candidate.estimatedDelivery ?? '').trim().slice(0, 80),
        trackingCode: String(candidate.trackingCode ?? '').trim().slice(0, 64),
        items: rawItems.map((item) => ({
          productId: String(item.productId ?? '').slice(0, 128),
          slug: String(item.slug ?? '').slice(0, 160),
          name: String(item.name ?? 'VÉLORA Piece').slice(0, 160),
          size: String(item.size ?? 'M').slice(0, 32),
          color: String(item.color ?? 'Black').slice(0, 48),
          quantity: Math.max(1, Math.min(20, Number(item.quantity ?? 1))),
          unitPriceInr: Math.max(0, Number(item.unitPriceInr ?? 0)),
          imageUrl: String(item.imageUrl ?? '').slice(0, 500),
          focalPosition: String(item.focalPosition ?? 'center').slice(0, 40),
        })),
        createdAt: String(candidate.createdAt ?? new Date().toISOString()),
        updatedAt: String(candidate.updatedAt ?? new Date().toISOString()),
      };
    }

    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}`;
    const { logEntry, result } = await dispatchOrderConfirmationEmail({
      order,
      appUrl: process.env.APP_URL || origin,
    });
    store.emailLogs.unshift(logEntry);
    if (store.emailLogs.length > 500) {
      store.emailLogs = store.emailLogs.slice(0, 500);
    }
    saveStore();
    res.json({ result, logEntry });
  });

  // ===================== VITE DEV / STATIC SERVE =====================
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VÉLORA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
