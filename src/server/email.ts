import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { EmailLogEntry, EmailProvider, WelcomeEmailResult } from '../types/index.ts';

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

export function getEmailProviderStatus(env: NodeJS.ProcessEnv = process.env): EmailProviderStatus {
  const resendKey = env.RESEND_API_KEY?.trim();
  const smtpHost = env.SMTP_HOST?.trim();
  const smtpUser = env.SMTP_USER?.trim();
  const smtpPass = env.SMTP_PASS?.trim();
  const rawFrom = env.EMAIL_FROM?.trim();

  if (resendKey) {
    return {
      configured: true,
      provider: 'resend',
      fromAddress: sanitizeHeaderValue(rawFrom || 'VÉLORA Atelier <onboarding@resend.dev>'),
    };
  }

  if (smtpHost && smtpUser && smtpPass) {
    return {
      configured: true,
      provider: 'smtp',
      fromAddress: sanitizeHeaderValue(rawFrom || `VÉLORA Atelier <${smtpUser}>`),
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

export async function dispatchWelcomeEmail(params: {
  userId: string;
  fullName: string;
  email: string;
  appUrl?: string;
}): Promise<{ logEntry: EmailLogEntry; result: WelcomeEmailResult }> {
  const providerStatus = getEmailProviderStatus();
  const content = buildWelcomeEmailContent({
    fullName: params.fullName,
    email: params.email,
    appUrl: params.appUrl || process.env.APP_URL,
  });

  const cleanToEmail = sanitizeHeaderValue(params.email).toLowerCase();
  const cleanToName = sanitizeHeaderValue(params.fullName).slice(0, 80);

  let status: EmailLogEntry['status'] = 'preview';
  let statusMessage =
    'Prepared in preview mode. Configure RESEND_API_KEY or SMTP settings in server secrets to send live emails.';

  if (providerStatus.provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: providerStatus.fromAddress,
          to: [cleanToEmail],
          subject: content.subject,
          text: content.bodyText,
          html: content.bodyHtml,
        }),
      });

      if (response.ok) {
        status = 'sent';
        statusMessage = `Welcome email delivered to ${cleanToEmail}.`;
      } else {
        const errPayload = (await response.json().catch(() => null)) as { message?: string } | null;
        console.error('[email:resend] Delivery rejected:', response.status, errPayload?.message || '');
        status = 'failed';
        statusMessage =
          'Account created, but the welcome email could not be sent by the email provider.';
      }
    } catch (err) {
      console.error('[email:resend] Network error:', err instanceof Error ? err.message : 'unknown');
      status = 'failed';
      statusMessage =
        'Account created, but we could not reach the email provider to send your confirmation.';
    }
  } else if (providerStatus.provider === 'smtp') {
    const host = process.env.SMTP_HOST!.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER!.trim();
    const pass = process.env.SMTP_PASS!.trim();

    try {
      const transporter = nodemailer.createTransport({
        host,
        port: Number.isFinite(port) && port > 0 ? port : 587,
        secure: port === 465,
        auth: { user, pass },
      });

      await transporter.sendMail({
        from: providerStatus.fromAddress,
        to: cleanToName ? `"${cleanToName.replace(/"/g, '')}" <${cleanToEmail}>` : cleanToEmail,
        subject: content.subject,
        text: content.bodyText,
        html: content.bodyHtml,
      });

      status = 'sent';
      statusMessage = `Welcome email delivered to ${cleanToEmail}.`;
    } catch (err) {
      console.error('[email:smtp] Delivery failed:', err instanceof Error ? err.message : 'unknown');
      status = 'failed';
      statusMessage =
        'Account created, but the SMTP server rejected the welcome email delivery.';
    }
  }

  const logEntry: EmailLogEntry = {
    id: `mail_${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId,
    toEmail: cleanToEmail,
    toName: cleanToName,
    subject: content.subject,
    previewText: content.previewText,
    bodyText: content.bodyText,
    type: 'welcome',
    status,
    provider: providerStatus.provider,
    statusMessage,
    createdAt: new Date().toISOString(),
  };

  return {
    logEntry,
    result: {
      status,
      provider: providerStatus.provider,
      message: statusMessage,
    },
  };
}
