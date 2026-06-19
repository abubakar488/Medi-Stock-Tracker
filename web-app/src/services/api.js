import axios from 'axios';

const BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({ baseURL: BASE, timeout: 15000 });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authAPI = {
  // Patient registration (OTP flow)
  patientSendRegisterOtp  : d => api.post('/auth/patient/send-register-otp',   d),
  patientVerifyRegisterOtp: d => api.post('/auth/patient/verify-register-otp', d),
  patientResendRegisterOtp: d => api.post('/auth/patient/resend-register-otp', d),
  // Patient login & forgot password
  patientLogin           : d => api.post('/auth/patient/login',           d),
  patientForgotPassword  : d => api.post('/auth/patient/forgot-password', d),
  patientResetPassword   : d => api.post('/auth/patient/reset-password',  d),
  // Pharmacy login & forgot password
  pharmacyLogin          : d => api.post('/auth/pharmacy/login',           d),
  pharmacyForgotPassword : d => api.post('/auth/pharmacy/forgot-password', d),
  pharmacyResetPassword  : d => api.post('/auth/pharmacy/reset-password',  d),
  // Admin & Rider
  adminLogin             : d => api.post('/auth/admin/login',   d),
  riderLogin             : d => api.post('/auth/rider/login',   d),
};

// ── Pharmacy ──────────────────────────────────────────────────────────────────
export const pharmacyAPI = {
  // Registration OTP flow
  sendRegisterOtp  : form => api.post('/pharmacy/send-register-otp',   form, { headers: { 'Content-Type': 'multipart/form-data' } }),
  verifyRegisterOtp: d    => api.post('/pharmacy/verify-register-otp', d),
  resendRegisterOtp: d    => api.post('/pharmacy/resend-register-otp', d),
  // API verification
  verifyApi        : (apiUrl, apiType) => api.post('/pharmacy/verify-api', { apiUrl, apiType }),
  // Profile
  getProfile       : ()    => api.get('/pharmacy/profile'),
  updateProfile    : d     => api.put('/pharmacy/profile', d),
  // Hosted Inventory CRUD
  getInventory   : (params) => api.get('/pharmacy/inventory',        { params }),
  addMedicine    : d        => api.post('/pharmacy/inventory',       d),
  updateMedicine : (id, d)  => api.put(`/pharmacy/inventory/${id}`,  d),
  deleteMedicine : id       => api.delete(`/pharmacy/inventory/${id}`),
  /** CSV / Excel bulk import — multipart field name must be `file` */
  importInventory: (file, opts = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    const q = opts.strict ? '?mode=strict' : '';
    return api.post(`/pharmacy/inventory/import${q}`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
};

// ── Medicine ──────────────────────────────────────────────────────────────────
export const medicineAPI = {
  search: (q, lat, lng) => api.get('/medicine/search', { params: { q, lat, lng } }),
};

// ── Orders ────────────────────────────────────────────────────────────────────
export const orderAPI = {
  place            : d       => api.post('/order',           d),
  getPatientOrders : ()      => api.get('/order/patient'),
  getPharmacyOrders: status  => api.get('/order/pharmacy',   { params: { status } }),
  getRiderOrders   : ()      => api.get('/order/rider'),
  getById          : id      => api.get(`/order/${id}`),
  updateStatus     : (id, d) => api.put(`/order/${id}/status`, d),
};

// ── Admin ─────────────────────────────────────────────────────────────────────
export const adminAPI = {
  getDashboard    : ()           => api.get('/admin/dashboard'),
  getPharmacies   : status       => api.get('/admin/pharmacies',    { params: { status } }),
  getPharmacyById : id           => api.get(`/admin/pharmacy/${id}`),
  approvePharmacy : id           => api.put(`/admin/pharmacy/${id}/approve`),
  rejectPharmacy  : (id, reason) => api.put(`/admin/pharmacy/${id}/reject`, { reason }),
  getAllOrders     : status       => api.get('/admin/orders',        { params: { status } }),
  getRiders       : params       => api.get('/admin/riders',        { params }),
  approveRider    : id           => api.put(`/admin/rider/${id}/approve`),
  rejectRider     : (id, reason) => api.put(`/admin/rider/${id}/reject`, { reason }),
};

// ── Riders ────────────────────────────────────────────────────────────────────
export const riderAPI = {
  add    : d       => api.post('/rider',      d),
  getAll : ()      => api.get('/rider'),
  update : (id, d) => api.put(`/rider/${id}`, d),
  remove : id      => api.delete(`/rider/${id}`),
};

// ── Ratings ───────────────────────────────────────────────────────────────────
export const ratingAPI = {
  submit            : d  => api.post('/rating',              d),
  getPharmacyRatings: id => api.get(`/rating/pharmacy/${id}`),
};

// ── Medicines Master ──────────────────────────────────────────────────────────
export const medicinesMasterAPI = {
  search : q  => api.get('/medicines-master/search', { params: { q } }),
  getById: id => api.get(`/medicines-master/${id}`),
};

export const cashAPI = {
  getRiderSummary: () => api.get('/cashlog/pharmacy/riders'),
  settle: (logId, amount) => api.patch(`/cashlog/${logId}/settle`, { amountSubmitted: amount }),
};

export default api;
