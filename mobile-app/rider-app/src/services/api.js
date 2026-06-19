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
  getHistory: () => api.get('/order/rider/history'),
  getById: (id) => api.get(`/order/${id}`),
  updateStatus: (id, data) => api.put(`/order/${id}/status`, data),
  sendDeliveryOtp: (id) => api.post(`/order/${id}/send-delivery-otp`),
  verifyDeliveryOtp: (id, data) => api.post(`/order/${id}/verify-delivery-otp`, data),
};

export const riderCashAPI = {
  recordCollection: (orderId, amountCollected) =>
    api.patch(`/cashlog/order/${orderId}/collect`, { amountCollected }),
  getMyLogs: () => api.get('/cashlog/rider/mine'),
  submitToPharmacy: (logId) =>
    api.patch(`/cashlog/${logId}/rider-submit`),
};

export const riderProfileAPI = {
  updateLocation: (longitude, latitude) =>
    api.patch('/rider/location', { longitude, latitude }),
};

export const riderErrandAPI = {
  getList: () => api.get('/errand/rider'),
  getById: (id) => api.get(`/errand/${id}`),
  accept: (id) => api.patch(`/errand/${id}/accept`),
  updateStatus: (id, status) => api.patch(`/errand/${id}/status`, { status }),
  getMessages: (id) => api.get(`/errand/${id}/messages`),
  sendMessage: (id, text) => api.post(`/errand/${id}/messages`, { text }),
};

export const riderOrderChatAPI = {
  getMessages: (orderId) => api.get(`/order/${orderId}/messages`),
  sendMessage: (orderId, text) => api.post(`/order/${orderId}/messages`, { text }),
};

export default api;
