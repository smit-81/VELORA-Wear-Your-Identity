import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SeoHead } from '../components/SeoHead.tsx';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { useStore } from '../context/StoreContext.tsx';
import type { Address, CartItem, UserProfile, WelcomeEmailResult } from '../types/index.ts';
import { validateEmail, validatePasswordStrength, validatePhone } from '../utils/commerce.ts';

interface AuthApiResponse {
  user?: UserProfile;
  token?: string;
  addresses?: Address[];
  cart?: CartItem[];
  wishlist?: string[];
  welcomeEmail?: WelcomeEmailResult;
  isNewUser?: boolean;
  error?: string;
}

interface OtpRequestResponse {
  message?: string;
  status?: 'sent' | 'preview' | 'failed';
  provider?: string;
  cooldownSeconds?: number;
  error?: string;
}

interface OtpVerifyResponse extends AuthApiResponse {
  verified?: boolean;
  emailVerifiedToken?: string;
}

function useCooldownTimer() {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  return { secondsLeft, startCooldown: (secs: number) => setSecondsLeft(Math.max(0, Math.ceil(secs))) };
}

function normalizeSixDigits(value: string): string {
  return value.replace(/\D+/g, '').slice(0, 6);
}

const GoogleSignInButton: React.FC<{
  label?: string;
  onError: (msg: string | null) => void;
}> = ({ label = 'Continue with Google', onError }) => {
  const { signInWithGoogle } = useFirebase();
  const { currency, showToast } = useStore();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const handleGoogleClick = async () => {
    onError(null);
    setBusy(true);
    try {
      const fbUser = await signInWithGoogle(currency);
      if (fbUser) {
        fbUser
          .getIdToken()
          .then((idToken) =>
            fetch('/api/auth/google-signin-notify', {
              method: 'POST',
              headers: { Authorization: `Bearer ${idToken}` },
            }),
          )
          .catch(() => {
            // Non-blocking email alert
          });
        showToast(`Signed in as ${fbUser.displayName || fbUser.email}.`, 'success');
        navigate('/account');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        onError('Popup was blocked by your browser. Please allow popups and try again.');
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        onError('This domain is not yet authorized for Google Sign-In in Firebase Console.');
        return;
      }
      onError('Unable to complete Google sign-in right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6">
      <button
        type="button"
        disabled={busy}
        onClick={handleGoogleClick}
        className="flex h-12 w-full items-center justify-center gap-3 border border-black/25 bg-white text-xs font-semibold uppercase tracking-wider text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#F5F5F5] disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        {busy ? 'Connecting to Google...' : label}
      </button>

      <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#444444]">
        <span className="h-px flex-1 bg-black/10" />
        <span>or continue with email</span>
        <span className="h-px flex-1 bg-black/10" />
      </div>
    </div>
  );
};

export const SignInPage: React.FC = () => {
  const { setAuthSession, showToast } = useStore();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'password' | 'otp'>('password');

  // Password sign-in state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Email OTP sign-in state
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const { secondsLeft: otpCooldown, startCooldown: startOtpCooldown } = useCooldownTimer();

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError('Please enter your email or phone number and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ identifier, password, rememberMe }),
      });
      const data = (await res.json()) as AuthApiResponse;
      if (!res.ok || !data.user) {
        setError(data.error || 'Unable to sign in.');
        return;
      }
      setAuthSession({
        user: data.user,
        token: data.token ?? null,
        addresses: data.addresses,
        cart: data.cart,
        wishlist: data.wishlist,
      });
      showToast(`Welcome back, ${data.user.fullName}.`, 'success');
      navigate('/account');
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  };

  const requestSignInOtp = async () => {
    setError(null);
    setOtpNotice(null);
    const cleanEmail = otpEmail.trim().toLowerCase();
    if (!validateEmail(cleanEmail)) {
      setError('Please enter a valid email address to receive your OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, purpose: 'signin' }),
      });
      const data = (await res.json()) as OtpRequestResponse;
      if (!res.ok) {
        setError(data.error || 'Unable to send verification code.');
        return;
      }
      if (data.status === 'preview') {
        setError(data.message || 'Live email delivery is not configured yet.');
        return;
      }
      setOtpSent(true);
      setOtpCode('');
      setOtpNotice(
        data.message || `A 6-digit verification code has been sent to ${cleanEmail}.`,
      );
      startOtpCooldown(data.cooldownSeconds ?? 30);
    } catch {
      setError('Network error while sending OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSent) {
      await requestSignInOtp();
      return;
    }
    setError(null);
    if (otpCode.length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: otpEmail.trim().toLowerCase(),
          code: otpCode,
          purpose: 'signin',
          rememberMe,
        }),
      });
      const data = (await res.json()) as OtpVerifyResponse;
      if (!res.ok || !data.user) {
        setError(data.error || 'Invalid or expired OTP code.');
        return;
      }
      setAuthSession({
        user: data.user,
        token: data.token ?? null,
        addresses: data.addresses,
        cart: data.cart,
        wishlist: data.wishlist,
      });
      showToast(
        data.isNewUser
          ? `Email verified. Welcome to VÉLORA, ${data.user.fullName}.`
          : `Welcome back, ${data.user.fullName}.`,
        'success',
      );
      navigate('/account');
    } catch {
      setError('Network error while verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode: 'password' | 'otp') => {
    setMode(nextMode);
    setError(null);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
      <SeoHead title="Sign In" description="Sign in to your VÉLORA account." />
      <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">Client Access</p>
      <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Sign In</h1>
      <p className="mt-2 text-sm text-[#444444]">
        Access your saved wardrobe, orders, and concierge preferences.
      </p>

      {error && (
        <div role="alert" className="mt-6 border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
          {error}
        </div>
      )}

      <GoogleSignInButton label="Continue with Google" onError={setError} />

      <div
        role="tablist"
        aria-label="Sign in method"
        className="mb-6 grid grid-cols-2 border-b border-black/15"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'password'}
          onClick={() => switchMode('password')}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
            mode === 'password'
              ? 'border-b-2 border-[#111111] text-[#111111]'
              : 'text-[#666666] hover:text-[#111111]'
          }`}
        >
          Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'otp'}
          onClick={() => switchMode('otp')}
          className={`pb-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
            mode === 'otp'
              ? 'border-b-2 border-[#111111] text-[#111111]'
              : 'text-[#666666] hover:text-[#111111]'
          }`}
        >
          Email OTP
        </button>
      </div>

      {mode === 'password' ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-5">
          <div>
            <label htmlFor="signin-id" className="block text-xs font-medium text-[#444444]">
              Email Address or Phone Number
            </label>
            <input
              id="signin-id"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="client@example.in or +91 98765 43210"
              className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signin-pw" className="block text-xs font-medium text-[#444444]">
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="signin-pw"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full border border-black/20 px-4 py-3 pr-11 text-sm focus:border-[#111111] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#444444] hover:text-[#111111]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 text-[#444444]">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="accent-[#111111]"
              />
              Remember me
            </label>
            <Link to="/forgot-password" className="text-[#111111] underline underline-offset-4">
              Forgot Password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleOtpSubmit} className="space-y-5">
          {otpSent && otpNotice && (
            <div className="border border-black/15 bg-[#F5F5F5] p-3.5 text-xs leading-relaxed text-[#111111]">
              <p>{otpNotice}</p>
              <p className="mt-1 text-[#555555]">
                Valid for 10 minutes. Check Spam or Promotions if it does not arrive right away.
              </p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="signin-otp-email" className="block text-xs font-medium text-[#444444]">
                Email Address
              </label>
              {otpSent && (
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setOtpNotice(null);
                    setError(null);
                  }}
                  className="text-xs text-[#111111] underline underline-offset-4"
                >
                  Change Email
                </button>
              )}
            </div>
            <input
              id="signin-otp-email"
              type="email"
              value={otpEmail}
              disabled={otpSent}
              onChange={(e) => setOtpEmail(e.target.value)}
              placeholder="client@example.in"
              className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none disabled:bg-[#F5F5F5] disabled:text-[#555555]"
            />
          </div>

          {otpSent && (
            <>
              <div>
                <label
                  htmlFor="signin-otp-code"
                  className="block text-xs font-medium text-[#444444]"
                >
                  6-Digit Verification Code
                </label>
                <input
                  id="signin-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  value={otpCode}
                  onChange={(e) => setOtpCode(normalizeSixDigits(e.target.value))}
                  placeholder="000000"
                  className="mt-1.5 w-full border border-black/20 px-4 py-3 text-center font-mono-num text-xl font-semibold tracking-[0.45em] focus:border-[#111111] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-[#444444]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="accent-[#111111]"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  disabled={loading || otpCooldown > 0}
                  onClick={requestSignInOtp}
                  className="text-[#111111] underline underline-offset-4 disabled:text-[#888888] disabled:no-underline"
                >
                  {otpCooldown > 0 ? `Resend OTP in ${otpCooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
          >
            {loading
              ? otpSent
                ? 'Verifying...'
                : 'Sending OTP...'
              : otpSent
                ? 'Verify & Sign In'
                : 'Send 6-Digit OTP'}
          </button>
        </form>
      )}

      <p className="mt-8 border-t border-black/10 pt-6 text-center text-sm text-[#444444]">
        New to VÉLORA?{' '}
        <Link to="/signup" className="font-semibold text-[#111111] underline underline-offset-4">
          Create an Account
        </Link>
      </p>
    </div>
  );
};

export const SignUpPage: React.FC = () => {
  const { setAuthSession, showToast } = useStore();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [otpCode, setOtpCode] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [verifiedEmailToken, setVerifiedEmailToken] = useState<string | null>(null);
  const [verifiedEmailFor, setVerifiedEmailFor] = useState<string | null>(null);
  const { secondsLeft: resendSeconds, startCooldown: startResendCooldown } = useCooldownTimer();

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const completeSignup = async (emailVerifiedToken: string) => {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        fullName,
        email: email.trim().toLowerCase(),
        phone,
        password,
        confirmPassword,
        acceptTerms,
        emailVerifiedToken,
      }),
    });
    const data = (await res.json()) as AuthApiResponse;
    if (!res.ok || !data.user) {
      setError(data.error || 'Could not create account.');
      if (res.status === 409) {
        setStep('form');
      }
      return;
    }
    setAuthSession({
      user: data.user,
      token: data.token ?? null,
      addresses: data.addresses,
      cart: data.cart,
      wishlist: data.wishlist,
    });
    if (data.welcomeEmail?.status === 'sent') {
      showToast(`Account created. Confirmation email sent to ${data.user.email}.`, 'success');
    } else if (data.welcomeEmail?.status === 'failed') {
      showToast(
        'Account created. Welcome email delivery failed — you can retry in My Account.',
        'neutral',
      );
    } else {
      showToast('Account created. View your welcome message in My Account.', 'success');
    }
    navigate('/account', { state: { welcomeEmail: data.welcomeEmail } });
  };

  const requestSignupOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    setError(null);
    setOtpNotice(null);

    const res = await fetch('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email: cleanEmail, purpose: 'signup', fullName: fullName.trim() }),
    });
    const data = (await res.json()) as OtpRequestResponse;
    if (!res.ok) {
      setError(data.error || 'Could not send verification OTP.');
      return false;
    }
    if (data.status === 'preview') {
      setError(data.message || 'Live email delivery is not configured yet.');
      return false;
    }
    setOtpCode('');
    setOtpNotice(data.message || `A 6-digit verification code has been sent to ${cleanEmail}.`);
    startResendCooldown(data.cooldownSeconds ?? 30);
    return true;
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!validateEmail(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!validatePhone(phone)) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }
    const pw = validatePasswordStrength(password);
    if (!pw.valid) {
      setError(pw.message);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the Terms & Conditions to continue.');
      return;
    }

    setLoading(true);
    try {
      if (verifiedEmailToken && verifiedEmailFor === cleanEmail) {
        await completeSignup(verifiedEmailToken);
        return;
      }
      const sent = await requestSignupOtp();
      if (sent) setStep('otp');
    } catch {
      setError('Network error sending verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (otpCode.length !== 6) {
      setError('Please enter the complete 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: cleanEmail, code: otpCode, purpose: 'signup' }),
      });
      const data = (await res.json()) as OtpVerifyResponse;
      if (!res.ok || !data.emailVerifiedToken) {
        setError(data.error || 'Invalid or expired OTP code.');
        return;
      }
      setVerifiedEmailToken(data.emailVerifiedToken);
      setVerifiedEmailFor(cleanEmail);
      await completeSignup(data.emailVerifiedToken);
    } catch {
      setError('Network error verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendSeconds > 0 || loading) return;
    setLoading(true);
    try {
      await requestSignupOtp();
    } catch {
      setError('Network error resending OTP.');
    } finally {
      setLoading(false);
    }
  };

  const emailAlreadyVerified =
    Boolean(verifiedEmailToken) && verifiedEmailFor === email.trim().toLowerCase();

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <SeoHead title="Create Account" description="Join VÉLORA for personal client services." />
      <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">
        {step === 'otp' ? 'Step 2 of 2 · Email Verification' : 'New Client'}
      </p>
      <h1 className="mt-1 font-editorial text-4xl text-[#111111]">
        {step === 'otp' ? 'Verify Your Email' : 'Create Account'}
      </h1>
      <p className="mt-2 text-sm text-[#444444]">
        {step === 'otp'
          ? `Enter the 6-digit code we sent to ${email.trim().toLowerCase()}.`
          : 'Save your measurements, addresses, and wishlist across devices.'}
      </p>

      {error && (
        <div role="alert" className="mt-6 border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
          {error}
        </div>
      )}

      {step === 'form' ? (
        <>
          <GoogleSignInButton label="Sign Up with Google" onError={setError} />

          <form onSubmit={handleFormSubmit} className="space-y-4">
            <div>
              <label htmlFor="su-name" className="block text-xs font-medium text-[#444444]">
                Full Name *
              </label>
              <input
                id="su-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ananya Kapoor"
                className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="su-email" className="block text-xs font-medium text-[#444444]">
                Email Address *
              </label>
              <input
                id="su-email"
                type="email"
                value={email}
                onChange={(e) => {
                  const next = e.target.value;
                  setEmail(next);
                  if (verifiedEmailFor && next.trim().toLowerCase() !== verifiedEmailFor) {
                    setVerifiedEmailToken(null);
                    setVerifiedEmailFor(null);
                  }
                }}
                placeholder="ananya@example.in"
                className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="su-phone" className="block text-xs font-medium text-[#444444]">
                Phone Number *
              </label>
              <input
                id="su-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="su-pw" className="block text-xs font-medium text-[#444444]">
                Password (8+ characters with letters & numbers) *
              </label>
              <div className="relative mt-1">
                <input
                  id="su-pw"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-black/20 px-4 py-2.5 pr-11 text-sm focus:border-[#111111] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#444444]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="su-cpw" className="block text-xs font-medium text-[#444444]">
                Confirm Password *
              </label>
              <input
                id="su-cpw"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 pt-2 text-xs text-[#444444]">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 accent-[#111111]"
              />
              <span>
                I agree to the VÉLORA{' '}
                <Link to="/terms" className="underline text-[#111111]">
                  Terms & Conditions
                </Link>{' '}
                and{' '}
                <Link to="/privacy-policy" className="underline text-[#111111]">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="h-12 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
            >
              {loading
                ? emailAlreadyVerified
                  ? 'Creating Account...'
                  : 'Sending Verification OTP...'
                : emailAlreadyVerified
                  ? 'Create Account'
                  : 'Send Verification OTP'}
            </button>
          </form>
        </>
      ) : (
        <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5">
          {otpNotice && (
            <div className="border border-black/15 bg-[#F5F5F5] p-3.5 text-xs leading-relaxed text-[#111111]">
              <p>{otpNotice}</p>
              <p className="mt-1 text-[#555555]">
                Valid for 10 minutes. Check Spam or Promotions if it does not appear right away.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="su-otp-code" className="block text-xs font-medium text-[#444444]">
              6-Digit Verification Code
            </label>
            <input
              id="su-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={otpCode}
              onChange={(e) => setOtpCode(normalizeSixDigits(e.target.value))}
              placeholder="000000"
              className="mt-1.5 w-full border border-black/20 px-4 py-3 text-center font-mono-num text-xl font-semibold tracking-[0.45em] focus:border-[#111111] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
          >
            {loading ? 'Verifying & Creating Account...' : 'Verify & Create Account'}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setStep('form');
                setError(null);
              }}
              className="text-[#444444] underline underline-offset-4 hover:text-[#111111]"
            >
              ← Edit Details
            </button>
            <button
              type="button"
              disabled={loading || resendSeconds > 0}
              onClick={handleResend}
              className="text-[#111111] underline underline-offset-4 disabled:text-[#888888] disabled:no-underline"
            >
              {resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      <p className="mt-8 border-t border-black/10 pt-6 text-center text-sm text-[#444444]">
        Already have an account?{' '}
        <Link to="/signin" className="font-semibold text-[#111111] underline underline-offset-4">
          Sign In
        </Link>
      </p>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    if (!validateEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = (await res.json()) as OtpRequestResponse;
      if (!res.ok) {
        setError(data.error || 'Could not process reset request.');
        return;
      }
      if (data.status === 'preview') {
        setError(data.message || 'Live email delivery is not configured yet.');
        return;
      }
      setStatusMessage(
        data.message ||
          'If an account matches this email, a 6-digit verification code has been sent.',
      );
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
      <SeoHead title="Forgot Password" />
      <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">Account Recovery</p>
      <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Forgot Password</h1>
      <p className="mt-2 text-sm text-[#444444]">
        Enter your registered email address to receive a 6-digit password reset OTP.
      </p>

      {error && (
        <div role="alert" className="mt-5 border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="mt-5 space-y-2 border border-black/15 bg-[#F5F5F5] p-4 text-xs leading-relaxed text-[#111111]">
          <p>{statusMessage}</p>
          <p className="text-[#555555]">
            Check your inbox (and Spam or Promotions folder). The code expires in 10 minutes.
          </p>
          <Link
            to={`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`}
            className="inline-block font-semibold underline underline-offset-4"
          >
            Enter 6-Digit OTP & Reset Password →
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-7 space-y-5">
        <div>
          <label htmlFor="fp-email" className="block text-xs font-medium text-[#444444]">
            Email Address
          </label>
          <input
            id="fp-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="client@example.in"
            className="mt-1.5 w-full border border-black/20 px-4 py-3 text-sm focus:border-[#111111] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-12 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
        >
          {loading ? 'Sending OTP...' : 'Send 6-Digit Reset OTP'}
        </button>
      </form>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useStore();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [code, setCode] = useState(normalizeSixDigits(searchParams.get('code') || ''));
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.length !== 6) {
      setError('Please enter the 6-digit OTP code sent to your email.');
      return;
    }
    const pw = validatePasswordStrength(newPassword);
    if (!pw.valid) {
      setError(pw.message);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      showToast(data.message || 'Password updated.', 'success');
      navigate('/signin');
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
      <SeoHead title="Reset Password" />
      <p className="text-xs font-medium tracking-wider uppercase text-[#444444]">Account Recovery</p>
      <h1 className="mt-1 font-editorial text-4xl text-[#111111]">Reset Password</h1>

      {error && (
        <div role="alert" className="mt-5 border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
        <div>
          <label htmlFor="rp-email" className="block text-xs font-medium text-[#444444]">
            Email Address
          </label>
          <input
            id="rp-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="rp-code" className="block text-xs font-medium text-[#444444]">
              6-Digit OTP Code
            </label>
            <Link to="/forgot-password" className="text-xs text-[#111111] underline underline-offset-4">
              Request New OTP
            </Link>
          </div>
          <input
            id="rp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(normalizeSixDigits(e.target.value))}
            placeholder="000000"
            className="mt-1 w-full border border-black/20 px-4 py-2.5 text-center font-mono-num text-lg font-semibold tracking-[0.4em] focus:border-[#111111] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="rp-pw" className="block text-xs font-medium text-[#444444]">
            New Password
          </label>
          <input
            id="rp-pw"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="rp-cpw" className="block text-xs font-medium text-[#444444]">
            Confirm New Password
          </label>
          <input
            id="rp-cpw"
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="mt-1 w-full border border-black/20 px-4 py-2.5 text-sm focus:border-[#111111] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="h-12 w-full bg-[#111111] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333] disabled:opacity-60"
        >
          {loading ? 'Updating Password...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
};
