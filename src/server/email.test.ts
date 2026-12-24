import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderConfirmationEmailContent,
  buildOtpEmailContent,
  buildSignInEmailContent,
  buildWelcomeEmailContent,
  describeSmtpFailure,
  escapeHtml,
  getAdminSmtpDiagnostics,
  getEmailProviderStatus,
  normalizeSmtpPass,
  normalizeSmtpUser,
  sanitizeHeaderValue,
  sanitizeHttpUrl,
} from './email.ts';

test('escapeHtml neutralizes HTML and attribute injection characters', () => {
  const dirty = `<script>alert("xss")</script> & 'name'`;
  assert.equal(
    escapeHtml(dirty),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;name&#39;',
  );
});

test('sanitizeHeaderValue strips CRLF sequences to prevent header injection', () => {
  assert.equal(sanitizeHeaderValue('Aarav\r\nBcc: attacker@evil.test'), 'Aarav Bcc: attacker@evil.test');
});

test('sanitizeHttpUrl accepts only http/https origins', () => {
  assert.equal(sanitizeHttpUrl('https://velora.example/'), 'https://velora.example');
  assert.equal(sanitizeHttpUrl('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpUrl('data:text/html,<script>'), '');
  assert.equal(sanitizeHttpUrl('not-a-url'), '');
});

test('buildWelcomeEmailContent escapes user-supplied fields and includes welcome details', () => {
  const content = buildWelcomeEmailContent({
    fullName: 'Ananya <b>Kapoor</b>',
    email: 'ananya@example.in',
    appUrl: 'https://velora.example',
  });

  assert.equal(content.subject, 'Welcome to VÉLORA — Your Account Is Ready');
  assert.ok(content.bodyText.includes('ananya@example.in'));
  assert.ok(content.bodyText.includes('FIRST15'));
  assert.ok(content.bodyText.includes('https://velora.example/account'));
  assert.ok(content.bodyHtml.includes('Ananya &lt;b&gt;Kapoor&lt;/b&gt;'));
  assert.ok(!content.bodyHtml.includes('<b>Kapoor</b>'));
});

test('getEmailProviderStatus detects none, resend, and smtp cleanly', () => {
  assert.deepEqual(getEmailProviderStatus({}), {
    configured: false,
    provider: 'none',
    fromAddress: 'VÉLORA Atelier <concierge@velora.example>',
  });

  assert.equal(
    getEmailProviderStatus({ RESEND_API_KEY: 're_test_key', EMAIL_FROM: 'hello@velora.in' }).provider,
    'resend',
  );
  assert.equal(
    getEmailProviderStatus({ RESEND_API_KEY: 're_test_key', EMAIL_FROM: 'VÉLORA <velora.official767@gmail.com>' }).fromAddress,
    'VÉLORA Atelier <onboarding@resend.dev>',
  );

  assert.equal(
    getEmailProviderStatus({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'store@velora.in',
      SMTP_PASS: 'app-password',
    }).provider,
    'smtp',
  );

  assert.deepEqual(getEmailProviderStatus({ SMTP_PASS: 'app-password' }), {
    configured: true,
    provider: 'smtp',
    fromAddress: 'VÉLORA Atelier <velora.official767@gmail.com>',
  });

  assert.equal(
    getEmailProviderStatus({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'owner@gmail.com',
      SMTP_PASS: 'abcdefghijklmnop',
      EMAIL_FROM: 'VÉLORA Atelier <other@gmail.com>',
    }).fromAddress,
    'VÉLORA Atelier <owner@gmail.com>',
  );
});

test('buildSignInEmailContent escapes user fields and includes security notice', () => {
  const content = buildSignInEmailContent({
    fullName: 'Rohan <script>',
    email: 'rohan@example.in',
    appUrl: 'https://velora.example',
    timestampIso: '2026-12-23T12:00:00Z',
  });
  assert.ok(content.subject.includes('New Sign-In'));
  assert.ok(content.bodyHtml.includes('Rohan &lt;script&gt;'));
  assert.ok(!content.bodyHtml.includes('<script>'));
});

test('buildOrderConfirmationEmailContent includes order summary, tracking, and escapes HTML', () => {
  const content = buildOrderConfirmationEmailContent({
    appUrl: 'https://velora.example',
    order: {
      id: 'ord_1',
      orderNumber: 'VLR-2026-9999',
      userId: 'u_1',
      customerName: 'Meera <b>Iyer</b>',
      customerEmail: 'meera@example.in',
      customerPhone: '+91 99999 00000',
      shippingAddress: {
        fullName: 'Meera Iyer',
        phone: '+91 99999 00000',
        line1: '10 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        country: 'India',
      },
      deliveryMethod: 'express',
      paymentMethod: 'razorpay',
      paymentStatus: 'Paid',
      paymentReference: 'pay_test',
      promoCode: null,
      subtotalInr: 4999,
      discountInr: 0,
      shippingInr: 0,
      gstIncludedInr: 500,
      totalInr: 4999,
      status: 'Confirmed',
      estimatedDelivery: '2–3 business days',
      trackingCode: 'BD-IN-12345678',
      items: [
        {
          productId: 'prod_001',
          slug: 'tee',
          name: 'Heavyweight Boxy Atelier Tee',
          size: 'M',
          color: 'Black',
          quantity: 1,
          unitPriceInr: 4999,
          imageUrl: '',
          focalPosition: 'center',
        },
      ],
      createdAt: '2026-12-23T12:00:00Z',
      updatedAt: '2026-12-23T12:00:00Z',
    },
  });
  assert.ok(content.subject.includes('VLR-2026-9999'));
  assert.ok(content.bodyText.includes('BD-IN-12345678'));
  assert.ok(content.bodyText.includes('[✓] Confirmed'));
  assert.ok(content.bodyText.includes('Out for Delivery'));
  assert.ok(content.bodyText.includes('Subtotal: ₹4,999'));
  assert.ok(content.bodyText.includes('GST Included: ₹500'));
  assert.ok(content.bodyText.includes('pay_test'));
  assert.ok(content.bodyHtml.includes('Order Tracker'));
  assert.ok(content.bodyHtml.includes('View in My Account'));
  assert.ok(content.bodyHtml.includes('https://velora.example/track-order?order=VLR-2026-9999'));
  assert.ok(content.bodyHtml.includes('Meera &lt;b&gt;Iyer&lt;/b&gt;'));
  assert.ok(content.bodyHtml.includes('Heavyweight Boxy Atelier Tee'));
});

test('normalizeSmtpPass and normalizeSmtpUser strip quotes, whitespace, zero-width chars, and angle brackets', () => {
  assert.equal(normalizeSmtpPass(' "abcd efgh\u200B ijkl mnop" '), 'abcdefghijklmnop');
  assert.equal(normalizeSmtpPass("'wxyz abcd efgh ijkl'"), 'wxyzabcdefghijkl');
  assert.equal(normalizeSmtpUser('"VÉLORA Atelier <Velora.Official767@Gmail.com>"'), 'velora.official767@gmail.com');
  assert.equal(normalizeSmtpUser('  ', 'fallback@example.com'), 'fallback@example.com');
});

test('describeSmtpFailure provides actionable secret-safe Gmail diagnostics', () => {
  const eauth = describeSmtpFailure(
    { code: 'EAUTH', responseCode: 535, response: '535-5.7.8 Username and Password not accepted' },
    'velora.official767@gmail.com',
  );
  assert.equal(eauth.codeHint, '535-5.7.8');
  assert.ok(eauth.userMessage.includes('16-character Google App Password'));

  const appPwReq = describeSmtpFailure(
    { responseCode: 534, response: '534-5.7.9 Application-specific password required' },
    'velora.official767@gmail.com',
  );
  assert.ok(appPwReq.userMessage.includes('not your regular Gmail password'));

  const timeout = describeSmtpFailure({ code: 'ETIMEDOUT' }, 'velora.official767@gmail.com');
  assert.equal(timeout.codeHint, 'ETIMEDOUT');
  assert.ok(timeout.userMessage.includes('port 587'));
});

test('getAdminSmtpDiagnostics validates App Password format without exposing the secret', () => {
  const good = getAdminSmtpDiagnostics({ SMTP_PASS: 'abcd efgh ijkl mnop' });
  assert.equal(good.passLength, 16);
  assert.equal(good.isLikelyAppPassword, true);
  assert.equal(good.user, 'velora.official767@gmail.com');
  assert.equal(good.userSource, 'default');
  assert.ok(good.hint.includes('SMTP_USER is not set'));
  assert.ok(!JSON.stringify(good).includes('abcd'));

  const explicit = getAdminSmtpDiagnostics({
    SMTP_USER: 'owner@gmail.com',
    SMTP_PASS: 'abcd efgh ijkl mnop',
  });
  assert.equal(explicit.user, 'owner@gmail.com');
  assert.equal(explicit.userSource, 'env');

  const short = getAdminSmtpDiagnostics({ SMTP_PASS: 'myregular123' });
  assert.equal(short.passLength, 12);
  assert.equal(short.isLikelyAppPassword, false);
  assert.ok(short.hint.includes('NOT') || short.hint.includes('not 16 letters'));
});

test('buildOtpEmailContent escapes HTML and masks OTP codes in stored log copy', () => {
  const otp = buildOtpEmailContent({
    fullName: 'Smit <script>',
    email: 'client@example.com',
    code: '492817',
    purpose: 'signup',
    expiresMinutes: 10,
  });
  assert.ok(otp.subject.includes('Verify Your Email'));
  assert.ok(otp.bodyText.includes('492817'));
  assert.ok(otp.bodyHtml.includes('4 9 2 8 1 7'));
  assert.ok(otp.bodyHtml.includes('Smit &lt;script&gt;'));
  assert.ok(!otp.maskedBodyText.includes('492817'));
  assert.ok(otp.maskedBodyText.includes('••••••'));
});
