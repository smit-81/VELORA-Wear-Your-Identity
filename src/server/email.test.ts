import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWelcomeEmailContent,
  escapeHtml,
  getEmailProviderStatus,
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
    getEmailProviderStatus({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'store@velora.in',
      SMTP_PASS: 'app-password',
    }).provider,
    'smtp',
  );
});
