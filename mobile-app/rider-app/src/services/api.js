import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

function normalizeBaseUrl(raw) {
  let s = String(raw || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^htt:\/\//i, 'http://');
  s = s.replace(/^htttp:\/\//i, 'http://');
  s = s.replace(/^htps:\/\//i, 'https://');
  s = s.replace(/^httpss:\/\//i, 'https://');
  if (s && !/^https?:\/\//i.test(s) && /^[\w.-]+:\d+/i.test(s)) {
    s = `http://${s}`;
  }
  return s.replace(/\/$/, '');
}

const BASE_URL = normalizeBaseUrl(
  process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api'
);

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('riderToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    if (err.response?.status === 401) {
      await AsyncStorage.multiRemove(['riderToken', 'riderInfo']);
    }
    return Promise.reject(err);
  }
);

export function getApiBaseUrl() {
  return BASE_URL;
}

/**
 * Independent rider step 1: JSON + base64 (same axios path as login).
 * Multipart FormData often fails on React Native before the request reaches the server.
 */
/** Send OTP step: validates + emails only (documents uploaded at verify). */
function postIndependentRegisterOtpJson(body) {
  return api.post('/auth/rider/independent-send-register-otp-json', body, {
    timeout: 90000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });
}

const longAuthOpts = { timeout: 180000 };

export const riderAuthAPI = {
  login: (data) => api.post('/auth/rider/login', data),
  independentSendRegisterOtp: (body) => postIndependentRegisterOtpJson(body),
  independentVerifyRegisterOtp: (data) =>
    api.post('/auth/rider/independent-verify-register-otp', data, longAuthOpts),
  independentResendRegisterOtp: (data) =>
    api.post('/auth/rider/independent-resend-register-otp', data, longAuthOpts),
};

export const riderOrderAPI = {
  getAssigned: () => api.get('/order/rider'),
  getById: (id) => api.get(`/order/${id}`),
  updateStatus: (id, data) => api.put(`/order/${id}/status`, data),
};

export default api;
