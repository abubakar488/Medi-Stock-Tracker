/**
 * In-memory OTP for independent rider phone verification (Twilio delivery).
 * Same pattern as otpService email OTPs — suitable for single-server / FYP deployments.
 */
const store = new Map();
const lastSend = new Map();

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_MS = 60 * 1000;

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function setOtp(phone, otp) {
  store.set(phone, { otp: String(otp), expiresAt: Date.now() + OTP_TTL_MS });
}

function verifyAndConsumeOtp(phone, inputOtp) {
  const entry = store.get(phone);
  if (!entry) return { valid: false, reason: 'No code found. Request a new SMS.' };
  if (Date.now() > entry.expiresAt) {
    store.delete(phone);
    return { valid: false, reason: 'Code expired. Request a new SMS.' };
  }
  if (entry.otp !== String(inputOtp)) return { valid: false, reason: 'Incorrect code.' };
  store.delete(phone);
  return { valid: true };
}

function canSend(phone) {
  const t = lastSend.get(phone);
  if (t && Date.now() - t < RESEND_MS) {
    return { ok: false, waitSec: Math.ceil((RESEND_MS - (Date.now() - t)) / 1000) };
  }
  return { ok: true };
}

function markSent(phone) {
  lastSend.set(phone, Date.now());
}

module.exports = {
  generateOtp,
  setOtp,
  verifyAndConsumeOtp,
  canSend,
  markSent,
  OTP_TTL_MS,
  RESEND_MS,
};
