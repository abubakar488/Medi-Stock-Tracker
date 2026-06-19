const nodemailer = require('nodemailer');
const crypto     = require('crypto');
const axios      = require('axios');

// ── In-memory OTP store ───────────────────────────────────────────────────────
// Structure: { email: { otp, expiresAt, purpose } }
const otpStore = new Map();

const OTP_TTL_MS = 3 * 60 * 1000; // 3 minutes

// ── Generate & store OTP ─────────────────────────────────────────────────────
function generateOtp(email, purpose) {
  const otp = String(Math.floor(100000 + Math.random() * 900000)); // 6-digit
  otpStore.set(`${purpose}:${email}`, {
    otp,
    expiresAt: Date.now() + OTP_TTL_MS,
  });
  return otp;
}

// ── Verify OTP ────────────────────────────────────────────────────────────────
/** @param {{ consume?: boolean }} [options] — set consume:false to validate only (e.g. before slow Cloudinary upload). */
function verifyOtp(email, inputOtp, purpose, options = {}) {
  const consume = options.consume !== false;
  const key   = `${purpose}:${email}`;
  const entry = otpStore.get(key);
  if (!entry)                        return { valid: false, reason: 'No OTP found. Please request a new one.' };
  if (Date.now() > entry.expiresAt)  { otpStore.delete(key); return { valid: false, reason: 'OTP has expired. Please request a new one.' }; }
  if (entry.otp !== String(inputOtp)){ return { valid: false, reason: 'Incorrect OTP. Please try again.' }; }
  if (consume) otpStore.delete(key);
  return { valid: true };
}

function consumeOtp(email, purpose) {
  otpStore.delete(`${purpose}:${email}`);
}

// ── Nodemailer transporter ────────────────────────────────────────────────────
function getTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
    connectionTimeout: 20000,
    socketTimeout:     45000,
    greetingTimeout:   15000,
  });
}

// ── Email templates ───────────────────────────────────────────────────────────
function pharmacyRegisterTemplate(otp) {
  return {
    subject: 'OTP for Pharmacy Registration — MediStock Tracker',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <div style="background:linear-gradient(135deg,#10b981,#059669);padding:32px;text-align:center;">
          <div style="font-size:40px;">🏥</div>
          <h1 style="color:#fff;margin:12px 0 4px;font-size:22px;">MediStock Tracker</h1>
          <p style="color:#d1fae5;font-size:13px;margin:0;">Pharmacy Registration OTP</p>
        </div>
        <div style="padding:32px;">
          <p style="color:#334155;font-size:15px;margin-bottom:8px;">Your one-time password for <strong>Pharmacy Registration</strong> is:</p>
          <div style="text-align:center;margin:24px 0;">
            <span style="display:inline-block;background:#0f172a;color:#10b981;font-size:36px;font-weight:800;letter-spacing:10px;padding:16px 28px;border-radius:14px;">${otp}</span>
          </div>
          <p style="color:#64748b;font-size:13px;text-align:center;">⏱ Valid for <strong>3 minutes</strong></p>
          <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;padding:14px;margin-top:20px;">
            <p style="color:#92400e;font-size:13px;margin:0;">🔒 <strong>Do not share this OTP</strong> with anyone. MediStock Tracker will never ask for it.</p>
          </div>
        </div>
        <div style="background:#f1f5f9;padding:16px;text-align:center;">
          <p style="color:#94a3b8;font-size:12px;margin:0;">If you did not request this, please ignore this email.</p>
        </div>
      </div>`,
  };
}

function riderIndependentRegisterTemplate(otp) {
  return {
    subject: 'OTP for Independent Rider Registration — MediStock Tracker',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <div style="background:linear-gradient(135deg,#f59e0b,#d97706);padding:28px;text-align:center;">
          <div style="font-size:40px">🛵</div>
          <h1 style="color:#fff;margin:12px 0 4px;font-size:20px">MediStock Tracker</h1>
          <p style="color:rgba(255,255,255,0.85);font-size:13px;margin:0">Independent rider — email verification</p>
        </div>
        <div style="padding:28px">
          <p style="color:#334155;font-size:15px">Your one-time password is:</p>
          <div style="text-align:center;margin:20px 0">
            <span style="display:inline-block;background:#0f172a;color:#f59e0b;font-size:34px;font-weight:800;letter-spacing:10px;padding:14px 24px;border-radius:12px">${otp}</span>
          </div>
          <p style="color:#64748b;font-size:13px;text-align:center">⏱ Valid for <strong>3 minutes</strong></p>
          <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;padding:12px;margin-top:16px">
            <p style="color:#92400e;font-size:13px;margin:0">🔒 Do not share this OTP with anyone.</p>
          </div>
        </div>
      </div>`,
  };
}

function patientRegisterTemplate(otp) {
  return {
    subject: 'OTP for Registration — MediStock Tracker Patient App',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <div style="background:linear-gradient(135deg,#10b981,#059669);padding:32px;text-align:center;">
          <div style="font-size:40px;">💊</div>
          <h1 style="color:#fff;margin:12px 0 4px;font-size:22px;">MediStock Tracker</h1>
          <p style="color:#d1fae5;font-size:13px;margin:0;">Patient App — Registration OTP</p>
        </div>
        <div style="padding:32px;">
          <p style="color:#334155;font-size:15px;margin-bottom:8px;">Your one-time password for <strong>Registration to MediStock Tracker Patient App</strong> is:</p>
          <div style="text-align:center;margin:24px 0;">
            <span style="display:inline-block;background:#0f172a;color:#10b981;font-size:36px;font-weight:800;letter-spacing:10px;padding:16px 28px;border-radius:14px;">${otp}</span>
          </div>
          <p style="color:#64748b;font-size:13px;text-align:center;">⏱ Valid for <strong>3 minutes</strong></p>
          <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;padding:14px;margin-top:20px;">
            <p style="color:#92400e;font-size:13px;margin:0;">🔒 <strong>Do not share this OTP</strong> with anyone. MediStock Tracker will never ask for it.</p>
          </div>
        </div>
        <div style="background:#f1f5f9;padding:16px;text-align:center;">
          <p style="color:#94a3b8;font-size:12px;margin:0;">If you did not request this, please ignore this email.</p>
        </div>
      </div>`,
  };
}

function forgotPasswordTemplate(otp, appName) {
  return {
    subject: `Password Reset OTP — ${appName}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <div style="background:linear-gradient(135deg,#3b82f6,#2563eb);padding:32px;text-align:center;">
          <div style="font-size:40px;">🔐</div>
          <h1 style="color:#fff;margin:12px 0 4px;font-size:22px;">${appName}</h1>
          <p style="color:#dbeafe;font-size:13px;margin:0;">Password Reset OTP</p>
        </div>
        <div style="padding:32px;">
          <p style="color:#334155;font-size:15px;margin-bottom:8px;">Your one-time password to <strong>reset your password</strong> is:</p>
          <div style="text-align:center;margin:24px 0;">
            <span style="display:inline-block;background:#0f172a;color:#60a5fa;font-size:36px;font-weight:800;letter-spacing:10px;padding:16px 28px;border-radius:14px;">${otp}</span>
          </div>
          <p style="color:#64748b;font-size:13px;text-align:center;">⏱ Valid for <strong>3 minutes</strong></p>
          <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;padding:14px;margin-top:20px;">
            <p style="color:#92400e;font-size:13px;margin:0;">🔒 <strong>Do not share this OTP</strong> with anyone.</p>
          </div>
        </div>
        <div style="background:#f1f5f9;padding:16px;text-align:center;">
          <p style="color:#94a3b8;font-size:12px;margin:0;">If you did not request a password reset, please ignore this email.</p>
        </div>
      </div>`,
  };
}

// ── Main send function ────────────────────────────────────────────────────────
async function sendOtpEmail(toEmail, purpose) {
  const otp         = generateOtp(toEmail, purpose);
  const transporter = getTransporter();

  let template;
  if (purpose === 'pharmacy_register') template = pharmacyRegisterTemplate(otp);
  else if (purpose === 'patient_register') template = patientRegisterTemplate(otp);
  else if (purpose === 'rider_independent_register') template = riderIndependentRegisterTemplate(otp);
  else if (purpose === 'pharmacy_forgot')  template = forgotPasswordTemplate(otp, 'MediStock Tracker — Pharmacy Portal');
  else if (purpose === 'patient_forgot')   template = forgotPasswordTemplate(otp, 'MediStock Tracker — Patient App');
  else if (purpose === 'rider_forgot')     template = forgotPasswordTemplate(otp, 'MediStock Tracker — Rider App');
  else template = { subject: 'Your OTP', html: `<p>Your OTP is <strong>${otp}</strong>. Valid for 3 minutes.</p>` };

  await transporter.sendMail({
    from: `"MediStock Tracker" <${process.env.EMAIL_USER}>`,
    to:   toEmail,
    ...template,
  });

  return otp; // returned for dev logging only
}

/** Strip quotes/BOM — common in .env on Windows. */
function stripEnvValue(v) {
  if (v == null) return '';
  let s = String(v).trim().replace(/^\uFEFF/, '');
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Resolve POST …/messages URL. The app UI may show "mobile/v1" but the public HTTP API is 3rdparty/v1.
 * @see https://docs.sms-gate.app/getting-started/public-cloud-server
 */
function resolveSmsGatewayMessagesUrl() {
  let raw = stripEnvValue(process.env.SMS_GATEWAY_SERVER_URL);
  if (!raw) return 'https://api.sms-gate.app/3rdparty/v1/messages';
  raw = raw.replace(/\/$/, '');
  // Wrong segment from some app copies — must be 3rdparty for Basic + JSON API
  raw = raw.replace(/\/mobile\/v1\b/i, '/3rdparty/v1');
  if (!/\/3rdparty\/v1/i.test(raw) && /api\.sms-gate\.app/i.test(raw)) {
    raw = 'https://api.sms-gate.app/3rdparty/v1';
  }
  if (/\/messages$/i.test(raw)) return raw;
  return `${raw}/messages`;
}

/** E.164-style number for cloud validation (PK-friendly). */
function normalizePhoneForSms(input) {
  const s = stripEnvValue(input).replace(/\s/g, '');
  if (!s) return '';
  if (s.startsWith('+')) return s;
  if (s.startsWith('0') && s.length >= 10) return `+92${s.slice(1)}`;
  if (s.startsWith('92') && s.length >= 10) return `+${s}`;
  return s;
}

function smsGatewayApiErrorMessage(err) {
  if (err.code === 'ECONNABORTED') return 'Request to SMS Gateway timed out.';
  const d = err.response?.data;
  if (d == null) return err.message || 'Network error.';
  if (typeof d === 'string') return d;
  if (typeof d.message === 'string') return d.message;
  if (typeof d.error === 'string') return d.error;
  if (typeof d.detail === 'string') return d.detail;
  if (Array.isArray(d.errors)) return d.errors.map(String).join('; ');
  try {
    return JSON.stringify(d);
  } catch {
    return err.message;
  }
}

/**
 * Cloud Server mode — SMS Gateway for Android (sms-gate.app).
 * https://docs.sms-gate.app/features/sending-messages/
 * POST …/messages with Basic auth + textMessage + phoneNumbers (+ deviceId).
 */
async function sendOtpSms(phoneNumber, purpose) {
  const otp = generateOtp(phoneNumber, purpose);
  const username = stripEnvValue(process.env.SMS_GATEWAY_USERNAME);
  const password = stripEnvValue(process.env.SMS_GATEWAY_PASSWORD);
  const deviceId = stripEnvValue(process.env.SMS_GATEWAY_DEVICE_ID);
  if (!username || !password) {
    throw new Error('SMS Gateway is not configured (SMS_GATEWAY_USERNAME / SMS_GATEWAY_PASSWORD).');
  }
  if (!deviceId) {
    throw new Error('SMS Gateway is not configured (SMS_GATEWAY_DEVICE_ID).');
  }

  const to = normalizePhoneForSms(phoneNumber);
  if (!to) throw new Error('Invalid phone number for SMS.');

  const url = resolveSmsGatewayMessagesUrl();
  const text = `Your MediStock OTP is: ${otp}\nValid for 3 minutes. Do not share it.`;

  try {
    const response = await axios.post(
      url,
      {
        textMessage: { text },
        phoneNumbers: [to],
        deviceId,
        priority: 100,
      },
      {
        auth: { username, password },
        headers: { 'Content-Type': 'application/json' },
        timeout: 20000,
        params: {
          skipPhoneValidation: true,
          deviceActiveWithin: 72,
        },
      }
    );
    console.log('[SMS Gateway] cloud API response', {
      purpose,
      status: response.status,
      data: response.data,
    });
  } catch (err) {
    const detail = smsGatewayApiErrorMessage(err);
    console.error('[SMS Gateway] cloud API request error', {
      purpose,
      url,
      status: err.response?.status,
      data: err.response?.data,
      message: err.message,
      code: err.code,
    });
    throw new Error(`SMS could not be sent: ${detail}`);
  }
  return otp;
}

module.exports = { sendOtpEmail, sendOtpSms, verifyOtp, generateOtp, consumeOtp };
