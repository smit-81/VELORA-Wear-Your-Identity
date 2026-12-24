import crypto from 'node:crypto';

export type OtpPurpose = 'signup' | 'signin' | 'reset';

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_SENDS_PER_WINDOW = 5;
export const OTP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface OtpRecord {
  salt: string;
  hash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(code: string, salt: string): string {
  return crypto.createHmac('sha256', salt).update(code).digest('hex');
}

export function verifyOtpHash(code: string, salt: string, expectedHash: string): boolean {
  const actualBuf = Buffer.from(hashOtpCode(code, salt), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function normalizeOtpCode(raw: unknown): string {
  return String(raw ?? '').replace(/\D+/g, '').slice(0, OTP_LENGTH);
}

export class OtpManager {
  private readonly challenges = new Map<string, OtpRecord>();
  private readonly sendHistory = new Map<string, number[]>();

  private key(purpose: OtpPurpose, email: string): string {
    return `${purpose}:${email.trim().toLowerCase()}`;
  }

  public createChallenge(
    purpose: OtpPurpose,
    rawEmail: string,
    nowMs = Date.now(),
  ):
    | { ok: true; code: string; expiresAt: number; cooldownSeconds: number }
    | { ok: false; reason: 'cooldown' | 'rate_limited'; retryAfterSeconds: number; message: string } {
    const k = this.key(purpose, rawEmail);
    const existing = this.challenges.get(k);

    if (existing && nowMs - existing.sentAt < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - existing.sentAt)) / 1000),
      );
      return {
        ok: false,
        reason: 'cooldown',
        retryAfterSeconds,
        message: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
      };
    }

    const recent = (this.sendHistory.get(k) || []).filter((ts) => nowMs - ts < OTP_RATE_WINDOW_MS);
    if (recent.length >= OTP_MAX_SENDS_PER_WINDOW) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((OTP_RATE_WINDOW_MS - (nowMs - oldest)) / 1000),
      );
      return {
        ok: false,
        reason: 'rate_limited',
        retryAfterSeconds,
        message: 'Too many OTP requests. Please try again in a few minutes.',
      };
    }

    const code = generateOtpCode();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashOtpCode(code, salt);
    const expiresAt = nowMs + OTP_TTL_MS;

    this.challenges.set(k, { salt, hash, expiresAt, attempts: 0, sentAt: nowMs });
    recent.push(nowMs);
    this.sendHistory.set(k, recent);

    return {
      ok: true,
      code,
      expiresAt,
      cooldownSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000),
    };
  }

  public clearChallenge(purpose: OtpPurpose, rawEmail: string): void {
    this.challenges.delete(this.key(purpose, rawEmail));
  }

  public verifyChallenge(
    purpose: OtpPurpose,
    rawEmail: string,
    rawCode: unknown,
    nowMs = Date.now(),
  ):
    | { ok: true }
    | { ok: false; reason: 'missing' | 'expired' | 'too_many_attempts' | 'invalid'; message: string; remainingAttempts?: number } {
    const k = this.key(purpose, rawEmail);
    const record = this.challenges.get(k);
    if (!record) {
      return {
        ok: false,
        reason: 'missing',
        message: 'No active OTP found. Please request a new verification code.',
      };
    }
    if (nowMs > record.expiresAt) {
      this.challenges.delete(k);
      return {
        ok: false,
        reason: 'expired',
        message: 'This OTP has expired. Please request a new 6-digit code.',
      };
    }

    const code = normalizeOtpCode(rawCode);
    if (code.length !== OTP_LENGTH || !verifyOtpHash(code, record.salt, record.hash)) {
      record.attempts += 1;
      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        this.challenges.delete(k);
        return {
          ok: false,
          reason: 'too_many_attempts',
          message: 'Too many invalid attempts. Please request a new OTP.',
        };
      }
      return {
        ok: false,
        reason: 'invalid',
        remainingAttempts: OTP_MAX_ATTEMPTS - record.attempts,
        message: `Invalid OTP code. ${OTP_MAX_ATTEMPTS - record.attempts} attempt(s) remaining.`,
      };
    }

    // Single-use: consume challenge immediately on valid match
    this.challenges.delete(k);
    return { ok: true };
  }
}

export const otpManager = new OtpManager();
