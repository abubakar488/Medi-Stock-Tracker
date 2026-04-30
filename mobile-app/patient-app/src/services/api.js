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
  timeout: 15000,
});

api.interceptors.request.use(async config => {
  const token = await AsyncStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  res => res,
  async err => {
    if (err.response?.status === 401) await AsyncStorage.clear();
    return Promise.reject(err);
  }
);

export const authAPI = {
  // Registration OTP flow
  sendRegisterOtp  : data => api.post('/auth/patient/send-register-otp',   data),
  verifyRegisterOtp: data => api.post('/auth/patient/verify-register-otp', data),
  resendRegisterOtp: data => api.post('/auth/patient/resend-register-otp', data),
  // Login
  login            : data => api.post('/auth/patient/login',               data),
  // Forgot password
  forgotPassword   : data => api.post('/auth/patient/forgot-password',     data),
  resetPassword    : data => api.post('/auth/patient/reset-password',      data),
};

export const medicineAPI = {
  search: (q, lat, lng) => api.get('/medicine/search', { params: { q, lat, lng } }),
};

export const orderAPI = {
  place               : data => api.post('/order',          data),
  getHistory          : ()   => api.get('/order/patient'),
  getById             : id   => api.get(`/order/${id}`),
  updateStatus        : (id, data) => api.put(`/order/${id}/status`, data),
  getSuggestedRiders  : pharmacyId => api.get('/order/suggested-riders', { params: { pharmacyId } }),
};

export const ratingAPI = {
  submit: data => api.post('/rating', data),
};

export default api;
