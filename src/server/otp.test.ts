import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS_PER_WINDOW,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  OtpManager,
  generateOtpCode,
  hashOtpCode,
  normalizeOtpCode,
  verifyOtpHash,
} from './otp.ts';

test('generateOtpCode returns 6-digit numeric strings and hash verification is strict', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateOtpCode();
    assert.match(code, /^\d{6}$/);
  }
  const hash = hashOtpCode('482910', 'salt123');
  assert.equal(verifyOtpHash('482910', 'salt123', hash), true);
  assert.equal(verifyOtpHash('482911', 'salt123', hash), false);
  assert.equal(verifyOtpHash('482910', 'otherSalt', hash), false);
  assert.equal(normalizeOtpCode(' 48-29 10 '), '482910');
});

test('OtpManager verifies valid single-use OTPs and blocks replay or cross-purpose reuse', () => {
  const mgr = new OtpManager();
  const now = 1_000_000;
  const created = mgr.createChallenge('signin', 'Client@Example.com', now);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // Cross-purpose fails
  const wrongPurpose = mgr.verifyChallenge('signup', 'client@example.com', created.code, now + 1000);
  assert.equal(wrongPurpose.ok, false);

  // Correct purpose succeeds once
  const valid = mgr.verifyChallenge('signin', 'client@example.com', created.code, now + 2000);
  assert.equal(valid.ok, true);

  // Replay fails
  const replay = mgr.verifyChallenge('signin', 'client@example.com', created.code, now + 3000);
  assert.equal(replay.ok, false);
});

test('OtpManager enforces expiry, resend cooldown, max attempts, and send rate limit', () => {
  const mgr = new OtpManager();
  const t0 = 5_000_000;
  const first = mgr.createChallenge('signup', 'a@example.com', t0);
  assert.equal(first.ok, true);
  if (!first.ok) return;

  // Cooldown active immediately
  const tooSoon = mgr.createChallenge('signup', 'a@example.com', t0 + 5_000);
  assert.equal(tooSoon.ok, false);
  if (!tooSoon.ok) assert.equal(tooSoon.reason, 'cooldown');

  // Expiry check
  const expired = mgr.verifyChallenge('signup', 'a@example.com', first.code, t0 + OTP_TTL_MS + 1);
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.reason, 'expired');

  // Max attempts check
  const second = mgr.createChallenge('signup', 'b@example.com', t0);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  for (let i = 0; i < OTP_MAX_ATTEMPTS - 1; i += 1) {
    const miss = mgr.verifyChallenge('signup', 'b@example.com', '000000' === second.code ? '111111' : '000000', t0 + 100);
    assert.equal(miss.ok, false);
    if (!miss.ok) assert.equal(miss.reason, 'invalid');
  }
  const locked = mgr.verifyChallenge('signup', 'b@example.com', '000000' === second.code ? '111111' : '000000', t0 + 200);
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.reason, 'too_many_attempts');

  // Rate limit check (5 sends per 15 min)
  let t = t0 + OTP_RESEND_COOLDOWN_MS + 1;
  for (let i = 1; i < OTP_MAX_SENDS_PER_WINDOW; i += 1) {
    const ok = mgr.createChallenge('signup', 'a@example.com', t);
    assert.equal(ok.ok, true);
    t += OTP_RESEND_COOLDOWN_MS + 1;
  }
  const blocked = mgr.createChallenge('signup', 'a@example.com', t);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.reason, 'rate_limited');
});
