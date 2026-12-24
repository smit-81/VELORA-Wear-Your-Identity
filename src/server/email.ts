import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { EmailLogEntry, EmailProvider, Order, WelcomeEmailResult } from '../types/index.ts';

export interface EmailProviderStatus {
  configured: boolean;
  provider: EmailProvider;
  fromAddress: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function sanitizeHttpUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().replace(/\/$/, '');
    }
    return '';
  } catch {
    return '';
  }
}

export const DEFAULT_SMTP_HOST = 'smtp.gmail.com';
export const DEFAULT_SMTP_USER = 'velora.official767@gmail.com';

export function normalizeSmtpPass(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\s+/g, '');
}

export function normalizeSmtpUser(raw: string | undefined, fallback = ''): string {
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
  if (!cleaned) return fallback;
  const angleMatch = cleaned.match(/<([^<>\s]+@[^<>\s]+)>/);
  const email = angleMatch ? angleMatch[1] : cleaned;
  return sanitizeHeaderValue(email).toLowerCase();
}

export interface AdminSmtpDiagnostics {
  host: string;
  port: number;
  user: string;
  userSource: 'env' | 'default';
  passLength: number;
  isLikelyAppPassword: boolean;
  hint: string;
}

export function getAdminSmtpDiagnostics(env: NodeJS.ProcessEnv = process.env): AdminSmtpDiagnostics {
  const host = env.SMTP_HOST?.trim().replace(/^['"]+|['"]+$/g, '') || DEFAULT_SMTP_HOST;
  const rawPort = Number(env.SMTP_PORT || 587);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
  const envUser = normalizeSmtpUser(env.SMTP_USER, '');
  const userSource: 'env' | 'default' = envUser ? 'env' : 'default';
  const user = envUser || DEFAULT_SMTP_USER;
  const pass = normalizeSmtpPass(env.SMTP_PASS);
  const passLength = pass.length;
  const isLikelyAppPassword = /^[a-zA-Z]{16}$/.test(pass);

  let hint =
    userSource === 'default'
      ? `SMTP_USER is not set in Secrets, so it defaulted to ${user}. If your 16-letter App Password was created in a different Gmail account, set SMTP_USER to that exact Gmail address in AI Studio Secrets.`
      : 'Format matches a 16-letter Google App Password. If Gmail still returns 535-5.7.8, verify the App Password was generated while signed into this exact Google Account with 2-Step Verification enabled.';
  if (passLength === 0) {
    hint = 'SMTP_PASS is empty in the running server environment. Save SMTP_PASS in AI Studio Secrets and restart/redeploy.';
  } else if (!isLikelyAppPassword) {
    hint = `SMTP_PASS is ${passLength} characters (not 16 letters). Google App Passwords are always exactly 16 letters (a-z). Do not use your regular Gmail password.`;
  }

  return { host, port, user, userSource, passLength, isLikelyAppPassword, hint };
}

export function describeSmtpFailure(
  err: { code?: string; responseCode?: number; response?: string; message?: string },
  smtpUser: string,
): { codeHint: string; userMessage: string } {
  const code = err?.code || (err?.responseCode ? `SMTP_${err.responseCode}` : '');
  const responseText = String(err?.response || err?.message || '');
  const subCodeMatch = responseText.match(/\b(5\d{2}[\s-]5\.\d+\.\d+)\b/);
  const subCode = subCodeMatch ? subCodeMatch[1] : code || 'EAUTH';

  if (/534[\s-]5\.7\.9|application-specific password/i.test(responseText)) {
    return {
      codeHint: subCode,
      userMessage: `Gmail requires a 16-character App Password (not your regular Gmail password) for ${smtpUser} (${subCode}). Enable 2-Step Verification and generate one in Google Account security settings.`,
    };
  }
  if (/534[\s-]5\.7\.14|WebLoginRequired/i.test(responseText)) {
    return {
      codeHint: subCode,
      userMessage: `Google blocked the sign-in attempt for ${smtpUser} (${subCode}). Open that Gmail account in a browser to review the security alert and allow access.`,
    };
  }
  if (
    code === 'EAUTH' ||
    err?.responseCode === 535 ||
    /535|username and password not accepted|badcredentials|invalid login/i.test(responseText)
  ) {
    return {
      codeHint: subCode,
      userMessage: `Gmail rejected authentication (${subCode}) for ${smtpUser}. Verify SMTP_PASS is a fresh 16-character Google App Password created while signed in only to ${smtpUser} (with 2-Step Verification enabled), or set SMTP_USER to the exact Gmail account that owns that App Password.`,
    };
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNECTION' || code === 'ESOCKET') {
    return {
      codeHint: code,
      userMessage: `Could not connect to the SMTP server (${code}). Check SMTP_HOST and SMTP_PORT (use smtp.gmail.com and port 587).`,
    };
  }
  return {
    codeHint: code || 'SMTP_ERROR',
    userMessage: code
      ? `SMTP delivery failed (${subCode}). Verify SMTP_PASS is a valid 16-character Gmail App Password for ${smtpUser}.`
      : 'The SMTP server rejected the email delivery.',
  };
}

export function getEmailProviderStatus(env: NodeJS.ProcessEnv = process.env): EmailProviderStatus {
  const resendKey = env.RESEND_API_KEY?.trim().replace(/^['"]+|['"]+$/g, '');
  const smtpPass = normalizeSmtpPass(env.SMTP_PASS);
  const smtpHost = env.SMTP_HOST?.trim().replace(/^['"]+|['"]+$/g, '') || (smtpPass ? DEFAULT_SMTP_HOST : '');
  const smtpUser = normalizeSmtpUser(env.SMTP_USER, smtpPass ? DEFAULT_SMTP_USER : '');
  const rawFrom = env.EMAIL_FROM?.trim().replace(/^['"]+|['"]+$/g, '');

  if (resendKey) {
    // Resend cannot send from unverified consumer webmail domains like gmail.com
    const isConsumerOrPlaceholder =
      !rawFrom || /@(gmail|googlemail|yahoo|outlook|hotmail|icloud|live)\.|@velora\.example/i.test(rawFrom);
    return {
      configured: true,
      provider: 'resend',
      fromAddress: sanitizeHeaderValue(
        isConsumerOrPlaceholder ? 'VÉLORA Atelier <onboarding@resend.dev>' : rawFrom,
      ),
    };
  }

  if (smtpHost && smtpUser && smtpPass) {
    const rawFromEmail = normalizeSmtpUser(rawFrom, '');
    const isGmailHost = /gmail\.com|googlemail\.com/i.test(smtpHost);
    const shouldOverrideFrom =
      !rawFrom ||
      /@velora\.example/i.test(rawFrom) ||
      (isGmailHost && rawFromEmail && rawFromEmail !== smtpUser);
    return {
      configured: true,
      provider: 'smtp',
      fromAddress: sanitizeHeaderValue(
        shouldOverrideFrom ? `VÉLORA Atelier <${smtpUser}>` : rawFrom,
      ),
    };
  }

  return {
    configured: false,
    provider: 'none',
    fromAddress: sanitizeHeaderValue(rawFrom || 'VÉLORA Atelier <concierge@velora.example>'),
  };
}

export interface WelcomeEmailContent {
  subject: string;
  previewText: string;
  bodyText: string;
  bodyHtml: string;
}

export function buildWelcomeEmailContent(params: {
  fullName: string;
  email: string;
  appUrl?: string;
}): WelcomeEmailContent {
  const cleanName = sanitizeHeaderValue(params.fullName).slice(0, 80) || 'Valued Client';
  const cleanEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const safeBaseUrl = sanitizeHttpUrl(params.appUrl);
  const accountUrl = safeBaseUrl ? `${safeBaseUrl}/account` : '';
  const shopUrl = safeBaseUrl ? `${safeBaseUrl}/new-arrivals` : '';

  const subject = 'Welcome to VÉLORA — Your Account Is Ready';
  const previewText = `Hello ${cleanName}, your VÉLORA client account (${cleanEmail}) has been created.`;

  const textLines = [
    `Hello ${cleanName},`,
    '',
    'Thank you for creating an account with VÉLORA.',
    `Your client profile is now active and registered under ${cleanEmail}.`,
    '',
    'With your account, you can:',
    '- Save your favorite pieces in your personal wishlist across sessions',
    '- Manage delivery addresses and view your complete order history',
    '- Track shipments in real time from our atelier to your doorstep',
    '- Enjoy early access to seasonal releases and private capsules',
    '',
    'As a welcome gesture, use code FIRST15 at checkout for 15% off your first order (up to ₹3,500).',
  ];
  if (accountUrl) {
    textLines.push('', `Visit your account: ${accountUrl}`);
  }
  if (shopUrl) {
    textLines.push(`Explore New Arrivals: ${shopUrl}`);
  }
  textLines.push('', 'Warm regards,', 'VÉLORA Client Concierge', 'Wear Your Identity.');

  const bodyText = textLines.join('\n');

  const safeName = escapeHtml(cleanName);
  const safeEmail = escapeHtml(cleanEmail);
  const safeAccountHref = accountUrl ? escapeHtml(accountUrl) : '';
  const safeShopHref = shopUrl ? escapeHtml(shopUrl) : '';

  const ctaHtml = safeAccountHref
    ? `<div style="margin:28px 0;">
         <a href="${safeAccountHref}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;padding:14px 28px;">Open My Account</a>
         ${safeShopHref ? `<a href="${safeShopHref}" style="display:inline-block;margin-left:12px;border:1px solid #111111;color:#111111;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;padding:13px 24px;">New Arrivals</a>` : ''}
       </div>`
    : '';

  const bodyHtml = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <div style="max-width:600px;margin:32px auto;background:#FFFFFF;border:1px solid rgba(17,17,17,0.12);">
      <div style="background:#111111;padding:28px 36px;text-align:left;">
        <span style="font-family:Georgia,serif;font-size:24px;letter-spacing:6px;color:#FFFFFF;">VÉLORA</span>
      </div>
      <div style="padding:36px;">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#444444;">Account Confirmation</p>
        <h1 style="margin:0 0 18px;font-family:Georgia,serif;font-size:30px;font-weight:400;color:#111111;">Welcome, ${safeName}.</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#444444;">
          Thank you for creating an account with <strong style="color:#111111;">VÉLORA</strong>. Your client profile is now active under <strong style="color:#111111;">${safeEmail}</strong>.
        </p>
        <ul style="margin:0 0 20px;padding-left:18px;font-size:14px;line-height:1.75;color:#444444;">
          <li>Save pieces to your wishlist across sessions</li>
          <li>Manage delivery addresses and view order history</li>
          <li>Track shipments from our atelier to your doorstep</li>
        </ul>
        <div style="margin:24px 0;padding:18px 20px;background:#EAE4DA;color:#111111;font-size:13px;line-height:1.5;">
          Welcome privilege: use code <strong>FIRST15</strong> at checkout for 15% off your first order.
        </div>
        ${ctaHtml}
        <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#444444;">
          Warm regards,<br />
          <strong style="color:#111111;">VÉLORA Client Concierge</strong><br />
          Wear Your Identity.
        </p>
      </div>
      <div style="border-top:1px solid rgba(17,17,17,0.1);padding:20px 36px;font-size:11px;color:#666666;">
        If you did not create this account, please reply or contact VÉLORA Client Concierge immediately.
      </div>
    </div>
  </body>
</html>`;

  return { subject, previewText, bodyText, bodyHtml };
}

async function deliverEmail(params: {
  toEmail: string;
  toName: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  bccEmail?: string;
}): Promise<{
  provider: EmailProvider;
  status: EmailLogEntry['status'];
  statusMessage: string;
}> {
  const providerStatus = getEmailProviderStatus();
  const cleanToEmail = sanitizeHeaderValue(params.toEmail).toLowerCase();
  const cleanToName = sanitizeHeaderValue(params.toName).slice(0, 80);
  const cleanBcc =
    params.bccEmail && sanitizeHeaderValue(params.bccEmail).toLowerCase() !== cleanToEmail
      ? sanitizeHeaderValue(params.bccEmail).toLowerCase()
      : undefined;

  let status: EmailLogEntry['status'] = 'preview';
  let statusMessage =
    'Prepared in preview mode. Configure RESEND_API_KEY or SMTP_PASS in server secrets to send live emails.';

  if (providerStatus.provider === 'resend') {
    const apiKey = (process.env.RESEND_API_KEY || '').trim().replace(/^['"]+|['"]+$/g, '');
    const isSandboxSender = /@resend\.dev\b/i.test(providerStatus.fromAddress);
    try {
      const payload: Record<string, unknown> = {
        from: providerStatus.fromAddress,
        to: [cleanToEmail],
        subject: params.subject,
        text: params.bodyText,
        html: params.bodyHtml,
      };
      // Skip BCC when using Resend's sandbox sender so unverified store addresses don't trigger 403
      if (cleanBcc && !isSandboxSender) payload.bcc = [cleanBcc];
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        status = 'sent';
        statusMessage = `Email delivered to ${cleanToEmail}.`;
      } else {
        const errPayload = (await response.json().catch(() => null)) as { message?: string } | null;
        const reason = sanitizeHeaderValue(errPayload?.message || 'Rejected by Resend API.').slice(0, 360);
        console.error(`[email:resend] Delivery rejected (${response.status}): ${reason}`);
        status = 'failed';
        statusMessage = `Resend error (${response.status}): ${reason}`;
      }
    } catch (err) {
      console.error('[email:resend] Network error:', err instanceof Error ? err.message : 'unknown');
      status = 'failed';
      statusMessage = 'Could not reach Resend API to send the email.';
    }
  } else if (providerStatus.provider === 'smtp') {
    const host = process.env.SMTP_HOST?.trim().replace(/^['"]+|['"]+$/g, '') || DEFAULT_SMTP_HOST;
    const rawPort = Number(process.env.SMTP_PORT || 587);
    const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
    const user = normalizeSmtpUser(process.env.SMTP_USER, DEFAULT_SMTP_USER);
    const pass = normalizeSmtpPass(process.env.SMTP_PASS);

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: { user, pass },
        tls: { minVersion: 'TLSv1.2' },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
      });

      const info = await transporter.sendMail({
        from: providerStatus.fromAddress,
        replyTo: user,
        to: cleanToName ? { name: cleanToName, address: cleanToEmail } : cleanToEmail,
        ...(cleanBcc ? { bcc: cleanBcc } : {}),
        subject: params.subject,
        text: params.bodyText,
        html: params.bodyHtml,
      });

      const acceptedList = (info.accepted || []).map((a) => String(a).toLowerCase());
      const rejectedList = (info.rejected || []).map((r) => String(r).toLowerCase());
      const recipientRejected = rejectedList.some((r) => r.includes(cleanToEmail));
      const recipientMissing =
        acceptedList.length > 0 && !acceptedList.some((a) => a.includes(cleanToEmail));

      if (recipientRejected || recipientMissing) {
        const smtpResp = sanitizeHeaderValue(String(info.response || 'Recipient rejected by SMTP server.')).slice(0, 220);
        console.error(`[email:smtp] Recipient rejected (${cleanToEmail}): ${smtpResp}`);
        status = 'failed';
        statusMessage = `SMTP server rejected recipient ${cleanToEmail}: ${smtpResp}`;
      } else {
        const msgId = info.messageId ? ` (${sanitizeHeaderValue(info.messageId).slice(0, 64)})` : '';
        status = 'sent';
        statusMessage = `Accepted by ${host} for ${cleanToEmail}${msgId}. Check Spam/Promotions if not in Inbox.`;
      }
    } catch (err) {
      const errObj = err as { code?: string; responseCode?: number; response?: string; message?: string };
      const diag = describeSmtpFailure(errObj, user);
      const formatFlag = /^[a-zA-Z]{16}$/.test(pass) ? '16-letter-format' : `non-app-pw-len-${pass.length}`;
      const userSource = normalizeSmtpUser(process.env.SMTP_USER, '') ? 'env' : 'default';
      console.error(
        `[email:smtp] Delivery failed: ${diag.codeHint} (user=${user}, userSource=${userSource}, host=${host}:${port}, pass=${formatFlag}) — ${diag.userMessage}`,
      );
      status = 'failed';
      statusMessage = `${diag.userMessage} [passLength=${pass.length}]`;
    }
  }

  return { provider: providerStatus.provider, status, statusMessage };
}

export async function dispatchWelcomeEmail(params: {
  userId: string;
  fullName: string;
  email: string;
  appUrl?: string;
}): Promise<{ logEntry: EmailLogEntry; result: WelcomeEmailResult }> {
  const content = buildWelcomeEmailContent({
    fullName: params.fullName,
    email: params.email,
    appUrl: params.appUrl || process.env.APP_URL,
  });

  const cleanToEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const cleanToName = sanitizeHeaderValue(params.fullName).slice(0, 80);
  const delivery = await deliverEmail({
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    bodyText: content.bodyText,
    bodyHtml: content.bodyHtml,
  });

  const logEntry: EmailLogEntry = {
    id: `mail_${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId,
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    previewText: content.previewText,
    bodyText: content.bodyText,
    type: 'welcome',
    status: delivery.status,
    provider: delivery.provider,
    statusMessage: delivery.statusMessage,
    createdAt: new Date().toISOString(),
  };

  return {
    logEntry,
    result: {
      status: delivery.status,
      provider: delivery.provider,
      message: delivery.statusMessage,
    },
  };
}

export function buildSignInEmailContent(params: {
  fullName: string;
  email: string;
  appUrl?: string;
  timestampIso?: string;
}): WelcomeEmailContent {
  const cleanName = sanitizeHeaderValue(params.fullName).slice(0, 80) || 'Valued Client';
  const cleanEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const safeBaseUrl = sanitizeHttpUrl(params.appUrl);
  const accountUrl = safeBaseUrl ? `${safeBaseUrl}/account` : '';
  const when = params.timestampIso ? new Date(params.timestampIso).toUTCString() : new Date().toUTCString();

  const subject = 'VÉLORA — New Sign-In to Your Account';
  const previewText = `A new sign-in was detected for ${cleanEmail}.`;
  const bodyText = [
    `Hello ${cleanName},`,
    '',
    `Your VÉLORA account (${cleanEmail}) was signed in on ${when}.`,
    '',
    'If this was you, no further action is needed.',
    'If you do not recognize this sign-in, please reset your password immediately or contact VÉLORA Client Concierge.',
    ...(accountUrl ? ['', `View your account: ${accountUrl}`] : []),
    '',
    'Warm regards,',
    'VÉLORA Client Concierge',
  ].join('\n');

  const safeName = escapeHtml(cleanName);
  const safeEmail = escapeHtml(cleanEmail);
  const safeWhen = escapeHtml(when);
  const bodyHtml = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <div style="max-width:600px;margin:32px auto;background:#FFFFFF;border:1px solid rgba(17,17,17,0.12);">
      <div style="background:#111111;padding:24px 32px;">
        <span style="font-family:Georgia,serif;font-size:22px;letter-spacing:6px;color:#FFFFFF;">VÉLORA</span>
      </div>
      <div style="padding:32px;">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#444444;">Security Notice</p>
        <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:26px;font-weight:400;">New Sign-In, ${safeName}</h1>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#444444;">
          We noticed a new sign-in to your VÉLORA account (<strong style="color:#111111;">${safeEmail}</strong>) on <strong style="color:#111111;">${safeWhen}</strong>.
        </p>
        <p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#444444;">
          If this was you, no action is needed. If you didn't sign in, please reset your password right away.
        </p>
        ${
          accountUrl
            ? `<a href="${escapeHtml(accountUrl)}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;padding:12px 24px;">Open My Account</a>`
            : ''
        }
      </div>
    </div>
  </body>
</html>`;

  return { subject, previewText, bodyText, bodyHtml };
}

export async function dispatchSignInEmail(params: {
  userId: string;
  fullName: string;
  email: string;
  appUrl?: string;
}): Promise<{ logEntry: EmailLogEntry; result: WelcomeEmailResult }> {
  const content = buildSignInEmailContent({
    fullName: params.fullName,
    email: params.email,
    appUrl: params.appUrl || process.env.APP_URL,
  });

  const cleanToEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const cleanToName = sanitizeHeaderValue(params.fullName).slice(0, 80);
  const delivery = await deliverEmail({
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    bodyText: content.bodyText,
    bodyHtml: content.bodyHtml,
  });

  const logEntry: EmailLogEntry = {
    id: `mail_${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId,
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    previewText: content.previewText,
    bodyText: content.bodyText,
    type: 'signin',
    status: delivery.status,
    provider: delivery.provider,
    statusMessage: delivery.statusMessage,
    createdAt: new Date().toISOString(),
  };

  return {
    logEntry,
    result: {
      status: delivery.status,
      provider: delivery.provider,
      message: delivery.statusMessage,
    },
  };
}

export function buildOrderConfirmationEmailContent(params: {
  order: Order;
  appUrl?: string;
}): WelcomeEmailContent {
  const { order } = params;
  const cleanName = sanitizeHeaderValue(order.customerName).slice(0, 80) || 'Valued Client';
  const cleanOrderNumber = sanitizeHeaderValue(order.orderNumber);
  const cleanTracking = sanitizeHeaderValue(order.trackingCode);
  const cleanPhone = sanitizeHeaderValue(order.customerPhone || '');
  const cleanPaymentRef = sanitizeHeaderValue(order.paymentReference || '');
  const safeBaseUrl = sanitizeHttpUrl(params.appUrl);
  const trackUrl = safeBaseUrl ? `${safeBaseUrl}/track-order?order=${encodeURIComponent(cleanOrderNumber)}` : '';
  const ordersUrl = safeBaseUrl ? `${safeBaseUrl}/account/orders` : '';

  const stages = ['Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];
  const activeStageIndex = Math.max(0, stages.indexOf(order.status));
  const deliveryLabel =
    order.deliveryMethod === 'express'
      ? 'Express Air'
      : order.deliveryMethod === 'sameday'
      ? 'Same-Day Concierge'
      : 'Standard Tracked';
  const placedOn = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  const formatAmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

  const textTracker =
    order.status === 'Cancelled'
      ? 'Order Status: Cancelled'
      : stages.map((stage, idx) => (idx <= activeStageIndex ? `[✓] ${stage}` : `[ ] ${stage}`)).join(' -> ');

  const itemLinesText = order.items
    .map(
      (i) =>
        `- ${sanitizeHeaderValue(i.name)} (${sanitizeHeaderValue(i.size)}, ${sanitizeHeaderValue(i.color)}) × ${i.quantity} — ${formatAmt(i.unitPriceInr * i.quantity)}`,
    )
    .join('\n');

  const itemRowsHtml = order.items
    .map(
      (i) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid rgba(17,17,17,0.08);font-size:13px;color:#111111;">
          ${escapeHtml(i.name)}<br /><span style="font-size:11px;color:#666666;">${escapeHtml(i.color)} · Size ${escapeHtml(i.size)} · Qty ${i.quantity} × ${escapeHtml(formatAmt(i.unitPriceInr))}</span>
        </td>
        <td style="padding:10px 0;border-bottom:1px solid rgba(17,17,17,0.08);font-size:13px;text-align:right;color:#111111;white-space:nowrap;">
          ${escapeHtml(formatAmt(i.unitPriceInr * i.quantity))}
        </td>
      </tr>`,
    )
    .join('');

  const trackerCellsHtml =
    order.status === 'Cancelled'
      ? `<div style="padding:12px 14px;background:#F5F5F5;border:1px solid rgba(17,17,17,0.12);font-size:12px;color:#444444;">This order has been cancelled. Contact VÉLORA Client Concierge for assistance.</div>`
      : `<table style="width:100%;border-collapse:collapse;table-layout:fixed;">
          <tr>
            ${stages
              .map((stage, idx) => {
                const done = idx <= activeStageIndex;
                return `<td style="padding:0 4px 0 0;vertical-align:top;width:20%;">
                  <div style="height:3px;background:${done ? '#111111' : 'rgba(17,17,17,0.14)'};margin-bottom:8px;"></div>
                  <p style="margin:0;font-size:10px;font-weight:${done ? '700' : '500'};letter-spacing:0.3px;color:${done ? '#111111' : '#888888'};line-height:1.3;">
                    ${done ? '&#10003; ' : ''}${escapeHtml(stage)}
                  </p>
                </td>`;
              })
              .join('')}
          </tr>
        </table>`;

  const addr = order.shippingAddress;
  const formattedTotal = formatAmt(order.totalInr);
  const subject = `VÉLORA — Order Confirmed (${cleanOrderNumber})`;
  const previewText = `Thank you for your order ${cleanOrderNumber} (${formattedTotal}). Tracking: ${cleanTracking}.`;

  const bodyText = [
    `Hello ${cleanName},`,
    '',
    `Thank you for shopping with VÉLORA. Your order ${cleanOrderNumber} is confirmed.`,
    '',
    'Order Tracker:',
    textTracker,
    '',
    'Order Details:',
    `Order ID: ${cleanOrderNumber}`,
    ...(placedOn ? [`Order Date: ${placedOn}`] : []),
    `Waybill / Tracking Code: ${cleanTracking}`,
    `Delivery Method: ${deliveryLabel}`,
    `Estimated Delivery: ${sanitizeHeaderValue(order.estimatedDelivery)}`,
    `Payment: ${sanitizeHeaderValue(order.paymentStatus)} (${sanitizeHeaderValue(order.paymentMethod).toUpperCase()})${cleanPaymentRef ? ` · Ref: ${cleanPaymentRef}` : ''}`,
    '',
    'Items Ordered:',
    itemLinesText,
    '',
    `Subtotal: ${formatAmt(order.subtotalInr)}`,
    ...(order.discountInr > 0
      ? [`Discount${order.promoCode ? ` (${sanitizeHeaderValue(order.promoCode)})` : ''}: -${formatAmt(order.discountInr)}`]
      : []),
    `Shipping: ${order.shippingInr === 0 ? 'Complimentary' : formatAmt(order.shippingInr)}`,
    `GST Included: ${formatAmt(order.gstIncludedInr)}`,
    `Total: ${formattedTotal}`,
    '',
    `Shipping Address: ${addr.fullName}, ${addr.line1}${addr.line2 ? `, ${addr.line2}` : ''}, ${addr.city}, ${addr.state} ${addr.postalCode}, ${addr.country}`,
    ...(cleanPhone ? [`Phone: ${cleanPhone}`] : []),
    ...(trackUrl ? ['', `Track your order: ${trackUrl}`] : []),
    ...(ordersUrl ? [`View order details in your account: ${ordersUrl}`] : []),
    '',
    'Warm regards,',
    'VÉLORA Client Concierge',
  ].join('\n');

  const bodyHtml = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <div style="max-width:620px;margin:32px auto;background:#FFFFFF;border:1px solid rgba(17,17,17,0.12);">
      <div style="background:#111111;padding:24px 32px;">
        <span style="font-family:Georgia,serif;font-size:22px;letter-spacing:6px;color:#FFFFFF;">VÉLORA</span>
      </div>
      <div style="padding:32px;">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#444444;">Order Confirmation</p>
        <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:28px;font-weight:400;">Thank you, ${escapeHtml(cleanName)}.</h1>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#444444;">
          Order <strong style="color:#111111;">${escapeHtml(cleanOrderNumber)}</strong> is confirmed. Waybill / Tracking code: <strong style="color:#111111;">${escapeHtml(cleanTracking)}</strong>.
        </p>

        <div style="margin:0 0 24px;padding:18px;border:1px solid rgba(17,17,17,0.12);background:#FAFAFA;">
          <p style="margin:0 0 12px;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#444444;">Order Tracker</p>
          ${trackerCellsHtml}
        </div>

        <p style="margin:0 0 8px;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#444444;">Order Details</p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 22px;font-size:12px;color:#444444;">
          <tr>
            <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);">Order ID</td>
            <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);text-align:right;font-weight:600;color:#111111;">${escapeHtml(cleanOrderNumber)}</td>
          </tr>
          ${
            placedOn
              ? `<tr>
                  <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);">Order Date</td>
                  <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);text-align:right;color:#111111;">${escapeHtml(placedOn)}</td>
                </tr>`
              : ''
          }
          <tr>
            <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);">Delivery Method</td>
            <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);text-align:right;color:#111111;">${escapeHtml(deliveryLabel)} · ${escapeHtml(order.estimatedDelivery)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);">Payment</td>
            <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);text-align:right;color:#111111;">${escapeHtml(order.paymentStatus)} (${escapeHtml(order.paymentMethod.toUpperCase())})</td>
          </tr>
          ${
            cleanPaymentRef
              ? `<tr>
                  <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);">Payment Reference</td>
                  <td style="padding:6px 0;border-bottom:1px solid rgba(17,17,17,0.06);text-align:right;color:#111111;font-family:monospace;">${escapeHtml(cleanPaymentRef)}</td>
                </tr>`
              : ''
          }
        </table>

        <p style="margin:0 0 8px;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#444444;">Items Ordered</p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 18px;">
          ${itemRowsHtml}
          <tr>
            <td style="padding:8px 0 3px;font-size:12px;color:#444444;">Subtotal</td>
            <td style="padding:8px 0 3px;font-size:12px;text-align:right;color:#111111;">${escapeHtml(formatAmt(order.subtotalInr))}</td>
          </tr>
          ${
            order.discountInr > 0
              ? `<tr>
                  <td style="padding:3px 0;font-size:12px;color:#444444;">Discount${order.promoCode ? ` (${escapeHtml(order.promoCode)})` : ''}</td>
                  <td style="padding:3px 0;font-size:12px;text-align:right;color:#111111;">-${escapeHtml(formatAmt(order.discountInr))}</td>
                </tr>`
              : ''
          }
          <tr>
            <td style="padding:3px 0;font-size:12px;color:#444444;">Shipping</td>
            <td style="padding:3px 0;font-size:12px;text-align:right;color:#111111;">${order.shippingInr === 0 ? 'Complimentary' : escapeHtml(formatAmt(order.shippingInr))}</td>
          </tr>
          <tr>
            <td style="padding:3px 0 8px;font-size:11px;color:#666666;">GST Included</td>
            <td style="padding:3px 0 8px;font-size:11px;text-align:right;color:#666666;">${escapeHtml(formatAmt(order.gstIncludedInr))}</td>
          </tr>
          <tr>
            <td style="padding:12px 0 0;border-top:1px solid rgba(17,17,17,0.16);font-size:14px;font-weight:700;color:#111111;">Total</td>
            <td style="padding:12px 0 0;border-top:1px solid rgba(17,17,17,0.16);font-size:14px;font-weight:700;text-align:right;color:#111111;">${escapeHtml(formattedTotal)}</td>
          </tr>
        </table>

        <div style="margin:20px 0 24px;padding:16px;background:#EAE4DA;font-size:12px;line-height:1.6;color:#111111;">
          <strong>Shipping Address:</strong><br />
          ${escapeHtml(addr.fullName)}<br />
          ${escapeHtml(addr.line1)}${addr.line2 ? `, ${escapeHtml(addr.line2)}` : ''}<br />
          ${escapeHtml(addr.city)}, ${escapeHtml(addr.state)} ${escapeHtml(addr.postalCode)}, ${escapeHtml(addr.country)}
          ${cleanPhone ? `<br /><strong>Phone:</strong> ${escapeHtml(cleanPhone)}` : ''}
        </div>

        <div style="margin:24px 0 0;">
          ${
            trackUrl
              ? `<a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;padding:12px 24px;margin-right:10px;">Track Order</a>`
              : ''
          }
          ${
            ordersUrl
              ? `<a href="${escapeHtml(ordersUrl)}" style="display:inline-block;border:1px solid #111111;color:#111111;text-decoration:none;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;padding:11px 22px;">View in My Account</a>`
              : ''
          }
        </div>
      </div>
    </div>
  </body>
</html>`;

  return { subject, previewText, bodyText, bodyHtml };
}

export async function dispatchOrderConfirmationEmail(params: {
  order: Order;
  appUrl?: string;
}): Promise<{ logEntry: EmailLogEntry; result: WelcomeEmailResult }> {
  const { order } = params;
  const content = buildOrderConfirmationEmailContent({
    order,
    appUrl: params.appUrl || process.env.APP_URL,
  });

  const cleanToEmail = sanitizeHeaderValue(order.customerEmail).toLowerCase();
  const cleanToName = sanitizeHeaderValue(order.customerName).slice(0, 80);
  const storeNotifyEmail = normalizeSmtpUser(process.env.SMTP_USER, DEFAULT_SMTP_USER);

  const delivery = await deliverEmail({
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    bodyText: content.bodyText,
    bodyHtml: content.bodyHtml,
    bccEmail: storeNotifyEmail,
  });

  const logEntry: EmailLogEntry = {
    id: `mail_${crypto.randomUUID().slice(0, 10)}`,
    userId: order.userId || 'guest',
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    previewText: content.previewText,
    bodyText: content.bodyText,
    type: 'order_confirmation',
    status: delivery.status,
    provider: delivery.provider,
    statusMessage: delivery.statusMessage,
    createdAt: new Date().toISOString(),
  };

  return {
    logEntry,
    result: {
      status: delivery.status,
      provider: delivery.provider,
      message: delivery.statusMessage,
    },
  };
}

export function buildOtpEmailContent(params: {
  fullName?: string;
  email: string;
  code: string;
  purpose: 'signup' | 'signin' | 'reset';
  expiresMinutes?: number;
}): WelcomeEmailContent & { maskedBodyText: string; maskedPreviewText: string } {
  const cleanName = sanitizeHeaderValue(params.fullName || '').slice(0, 80) || 'Valued Client';
  const cleanEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const cleanCode = sanitizeHeaderValue(params.code).replace(/\D+/g, '').slice(0, 6);
  const spacedCode = cleanCode.split('').join(' ');
  const expiresMinutes = params.expiresMinutes ?? 10;

  const purposeLabel =
    params.purpose === 'signup'
      ? 'Verify Your Email'
      : params.purpose === 'reset'
      ? 'Password Reset Verification'
      : 'Sign-In Verification';

  const purposeCopy =
    params.purpose === 'signup'
      ? 'Use the 6-digit verification code below to verify your email address and finish creating your VÉLORA account.'
      : params.purpose === 'reset'
      ? 'Use the 6-digit verification code below to confirm your password reset request.'
      : 'Use the 6-digit verification code below to sign in to your VÉLORA account.';

  const subject = `VÉLORA — Your ${purposeLabel} Code`;
  const previewText = `Your VÉLORA 6-digit verification code expires in ${expiresMinutes} minutes.`;
  const maskedPreviewText = previewText;

  const buildText = (codeStr: string) =>
    [
      `Hello ${cleanName},`,
      '',
      purposeCopy,
      '',
      `Verification Code: ${codeStr}`,
      `Expires in: ${expiresMinutes} minutes`,
      '',
      'For your security, never share this code with anyone. VÉLORA Client Concierge will never ask for it.',
      'If you did not request this code, you can safely ignore this email.',
      '',
      'Warm regards,',
      'VÉLORA Client Concierge',
    ].join('\n');

  const bodyText = buildText(cleanCode);
  const maskedBodyText = buildText('••••••');

  const bodyHtml = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#F5F5F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <div style="max-width:560px;margin:32px auto;background:#FFFFFF;border:1px solid rgba(17,17,17,0.12);">
      <div style="background:#111111;padding:24px 32px;">
        <span style="font-family:Georgia,serif;font-size:22px;letter-spacing:6px;color:#FFFFFF;">VÉLORA</span>
      </div>
      <div style="padding:36px 32px;">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#444444;">${escapeHtml(purposeLabel)}</p>
        <h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:26px;font-weight:400;color:#111111;">Hello, ${escapeHtml(cleanName)}.</h1>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.65;color:#444444;">
          ${escapeHtml(purposeCopy)}
        </p>
        <div style="margin:0 0 22px;padding:22px 20px;background:#EAE4DA;border:1px solid rgba(17,17,17,0.12);text-align:center;">
          <p style="margin:0 0 8px;font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#444444;">One-Time Passcode</p>
          <p style="margin:0;font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#111111;">${escapeHtml(spacedCode)}</p>
          <p style="margin:10px 0 0;font-size:12px;color:#444444;">Valid for ${expiresMinutes} minutes</p>
        </div>
        <p style="margin:0 0 12px;font-size:12px;line-height:1.6;color:#666666;">
          Registered email: <strong style="color:#111111;">${escapeHtml(cleanEmail)}</strong><br />
          Never share this code with anyone. If you did not request it, you can safely ignore this message.
        </p>
      </div>
    </div>
  </body>
</html>`;

  return { subject, previewText, bodyText, bodyHtml, maskedBodyText, maskedPreviewText };
}

export async function dispatchOtpEmail(params: {
  userId?: string;
  fullName?: string;
  email: string;
  code: string;
  purpose: 'signup' | 'signin' | 'reset';
  expiresMinutes?: number;
}): Promise<{ logEntry: EmailLogEntry; result: WelcomeEmailResult }> {
  const content = buildOtpEmailContent(params);
  const cleanToEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const cleanToName = sanitizeHeaderValue(params.fullName || '').slice(0, 80) || 'VÉLORA Client';

  const delivery = await deliverEmail({
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    bodyText: content.bodyText,
    bodyHtml: content.bodyHtml,
  });

  // Never persist plaintext OTP codes inside email logs
  const logEntry: EmailLogEntry = {
    id: `mail_${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId || 'otp_verification',
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    previewText: content.maskedPreviewText,
    bodyText: content.maskedBodyText,
    type: 'otp',
    status: delivery.status,
    provider: delivery.provider,
    statusMessage: delivery.statusMessage,
    createdAt: new Date().toISOString(),
  };

  return {
    logEntry,
    result: {
      status: delivery.status,
      provider: delivery.provider,
      message: delivery.statusMessage,
    },
  };
}

