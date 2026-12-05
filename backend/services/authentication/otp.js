import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';

// target -> { otp, expiresAt, resendAllowedAt, attempts }
const otpStore = new Map();

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds cooldown
const MAX_VERIFY_ATTEMPTS = 5;

let cachedSmtpTransport = null;

function getSmtpTransport() {
  if (!cachedSmtpTransport && config.emailOtp.smtpHost && config.emailOtp.smtpUser && config.emailOtp.smtpPass) {
    cachedSmtpTransport = nodemailer.createTransport({
      host: config.emailOtp.smtpHost,
      port: config.emailOtp.smtpPort,
      secure: config.emailOtp.smtpPort === 465,
      auth: {
        user: config.emailOtp.smtpUser,
        pass: config.emailOtp.smtpPass
      }
    });
  }
  return cachedSmtpTransport;
}

async function deliverEmailOtp(toEmail, otp) {
  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
      <h2 style="margin:0 0 8px;color:#0f172a;font-size:20px;">Bug Catcher Pro Verification</h2>
      <p style="color:#475569;font-size:14px;line-height:1.5;margin:0 0 18px;">
        Use the 6-digit verification code below to sign in to your developer account. This code expires in 5 minutes.
      </p>
      <div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;padding:16px;text-align:center;font-family:monospace;font-size:28px;font-weight:800;letter-spacing:8px;color:#4f46e5;">
        ${otp}
      </div>
      <p style="color:#94a3b8;font-size:12px;margin:18px 0 0;">
        If you did not request this sign-in, you can safely ignore this message.
      </p>
    </div>
  `;

  if (config.emailOtp.resendApiKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.emailOtp.resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: config.emailOtp.resendFrom,
        to: [toEmail],
        subject: `${otp} is your Bug Catcher Pro verification code`,
        html: htmlBody
      })
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Email delivery failed: ${errText}`);
    }
    return 'live_email';
  }

  const transport = getSmtpTransport();
  if (transport) {
    await transport.sendMail({
      from: config.emailOtp.smtpFrom,
      to: toEmail,
      subject: `${otp} is your Bug Catcher Pro verification code`,
      text: `Your Bug Catcher Pro verification code is: ${otp} (valid for 5 minutes).`,
      html: htmlBody
    });
    return 'live_email';
  }

  return null;
}

/**
 * Generates, stores, and delivers a 6-digit OTP to a valid email address
 */
export async function sendOtpCode(target) {
  const cleanTarget = String(target || '').trim().toLowerCase();
  if (!cleanTarget || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTarget)) {
    throw new Error('Please enter a valid email address.');
  }

  const existing = otpStore.get(cleanTarget);
  const now = Date.now();

  if (existing && now < existing.resendAllowedAt) {
    const waitSeconds = Math.ceil((existing.resendAllowedAt - now) / 1000);
    throw new Error(`Please wait ${waitSeconds}s before requesting a new OTP.`);
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  otpStore.set(cleanTarget, {
    otp,
    expiresAt: now + OTP_TTL_MS,
    resendAllowedAt: now + RESEND_COOLDOWN_MS,
    attempts: 0
  });

  let deliveryMode = 'dev_preview';
  try {
    const sent = await deliverEmailOtp(cleanTarget, otp);
    if (sent) deliveryMode = sent;
  } catch (err) {
    otpStore.delete(cleanTarget);
    throw err;
  }

  logger.info(`Email OTP generated for [${cleanTarget}] via [${deliveryMode}]`);

  return {
    success: true,
    target: cleanTarget,
    isEmail: true,
    deliveryMode,
    cooldownSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000),
    // Only return preview OTP when no live SMTP/Resend provider is configured
    ...(deliveryMode === 'dev_preview' ? { demoOtp: otp } : {})
  };
}

/**
 * Validates the 6-digit Email OTP and generates an authenticated user profile
 */
export function verifyOtpCode(target, candidateOtp) {
  const cleanTarget = String(target || '').trim().toLowerCase();
  const cleanOtp = String(candidateOtp || '').trim();

  const record = otpStore.get(cleanTarget);
  if (!record) {
    throw new Error('No OTP requested for this email address, or it has expired.');
  }

  const now = Date.now();
  if (now > record.expiresAt) {
    otpStore.delete(cleanTarget);
    throw new Error('The OTP has expired. Please request a new code.');
  }

  record.attempts += 1;
  if (record.attempts > MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(cleanTarget);
    throw new Error('Too many invalid attempts. For security, please request a new OTP.');
  }

  if (record.otp !== cleanOtp) {
    const remaining = MAX_VERIFY_ATTEMPTS - record.attempts;
    throw new Error(`Invalid 6-digit OTP. (${remaining} attempts remaining)`);
  }

  otpStore.delete(cleanTarget);

  const uid = `usr_${crypto.createHash('sha256').update(cleanTarget).digest('hex').slice(0, 16)}`;

  return {
    uid,
    target: cleanTarget,
    name: cleanTarget.split('@')[0],
    email: cleanTarget,
    phone: '',
    picture: '',
    authProvider: 'email_otp'
  };
}
