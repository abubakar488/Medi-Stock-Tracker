import { useState, useEffect, useRef } from 'react';
import { pharmacyAPI } from '../../services/api';
import MapPicker from '../../components/shared/MapPicker';
import { Alert } from '../../components/shared/UI';

// ── OTP Timer ─────────────────────────────────────────────────────────────────
function useOtpTimer(active) {
  const [secs, setSecs] = useState(180);
  const ref = useRef(null);
  useEffect(() => {
    if (!active) { setSecs(180); clearInterval(ref.current); return; }
    setSecs(180);
    ref.current = setInterval(() => setSecs(s => { if (s <= 1) { clearInterval(ref.current); return 0; } return s - 1; }), 1000);
    return () => clearInterval(ref.current);
  }, [active]);
  return secs;
}
function fmt(s) { return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`; }

function Field({ label, name, type = 'text', value, onChange, placeholder, required, hint }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input
        type={type} name={name} value={value} onChange={onChange}
        placeholder={placeholder} required={required}
        className="input"
      />
      {hint && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

function StepBadge({ n, label, active, done }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0
        ${done ? 'bg-emerald-500 text-white' : active ? 'bg-emerald-500 text-white ring-4 ring-emerald-100' : 'bg-gray-100 text-gray-400'}`}>
        {done ? '✓' : n}
      </div>
      <span className={`text-sm font-medium ${active || done ? 'text-gray-800' : 'text-gray-400'}`}>{label}</span>
    </div>
  );
}

const STEPS = ['Basic Info', 'Location', 'License', 'Inventory Setup', 'Password'];

const API_TYPES = [
  { value: 'standard', label: 'Standard (our format)',  desc: 'Your API returns { medicine_name, quantity, price, expiry_date }' },
  { value: 'pharmacyA', label: 'Format A',             desc: 'Your API returns { name, qty, cost, exp_date }' },
  { value: 'pharmacyB', label: 'Format B',             desc: 'Your API returns { medicine, stock, price_per_unit, expires_on }' },
  { value: 'custom',   label: 'Auto-detect (Custom)',   desc: 'We will try to auto-map your API response fields' },
];

export default function RegisterPharmacy() {
  const [step,    setStep]    = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [success, setSuccess] = useState(false);

  const [form, setForm] = useState({
    pharmacyName: '', ownerName: '', address: '', email: '',
    contactNumber: '', licenseNumber: '',
    inventoryType: 'hosted',   // 'hosted' | 'api'
    apiUrl: '', apiType: 'standard',
    password: '', confirmPassword: '',
  });
  const [location,    setLocation]    = useState(null);
  const [licenseFile, setLicenseFile] = useState(null);
  const [apiStatus,   setApiStatus]   = useState(null); // null|'checking'|'ok'|'error'
  const [apiMsg,      setApiMsg]      = useState('');
  const [otpStep,     setOtpStep]     = useState(false);
  const [otpVal,      setOtpVal]      = useState('');
  const [otpError,    setOtpError]    = useState('');
  const [otpLoading,  setOtpLoading]  = useState(false);
  const [otpMethod, setOtpMethod] = useState('email');
  const otpSecs = useOtpTimer(otpStep);

  const set = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  // ── API Verification ─────────────────────────────────────────────────────────
  const verifyApi = async () => {
    setApiStatus('checking'); setApiMsg('');
    try {
      await pharmacyAPI.verifyApi(form.apiUrl, form.apiType);
      setApiStatus('ok');
      setApiMsg('API connected and responding!');
    } catch (err) {
      setApiStatus('error');
      setApiMsg(err.response?.data?.message || 'API connection failed.');
    }
  };

  // ── Can we proceed from step 3 (Inventory Setup)? ────────────────────────────
  const inventoryStepReady = () => {
    if (form.inventoryType === 'hosted') return true;           // hosted: always ready
    if (form.inventoryType === 'api')    return apiStatus === 'ok'; // api: must be verified
    return false;
  };

  // ── Final Submit ─────────────────────────────────────────────────────────────
  // ── Step 1: Validate & send OTP ─────────────────────────────────────────────
  const handleSubmit = async () => {
    if (form.password !== form.confirmPassword)
      return setError('Passwords do not match.');
    if (!location)
      return setError('Please select a pharmacy location on the map.');
    if (!licenseFile)
      return setError('Please upload your license certificate.');

    setLoading(true); setError('');
    try {
      const fd = new FormData();
      const fields = ['pharmacyName','ownerName','address','email','contactNumber','licenseNumber','inventoryType','password'];
      fields.forEach(k => fd.append(k, form[k]));
      fd.append('otpMethod', otpMethod);
      if (form.inventoryType === 'api') {
        fd.append('apiUrl',  form.apiUrl);
        fd.append('apiType', form.apiType);
      }
      fd.append('latitude',  location.lat);
      fd.append('longitude', location.lng);
      fd.append('licenseCertificate', licenseFile);
      await pharmacyAPI.sendRegisterOtp(fd);
      setOtpStep(true); setOtpVal(''); setOtpError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: Verify OTP → create account ──────────────────────────────────────
  const handleVerifyOtp = async () => {
    if (!otpVal) return setOtpError('Please enter the OTP.');
    setOtpLoading(true); setOtpError('');
    try {
      await pharmacyAPI.verifyRegisterOtp({ email: form.email, contactNumber: form.contactNumber, otp: otpVal, otpMethod });
      setOtpStep(false);
      setSuccess(true);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Invalid OTP. Please try again.');
    } finally { setOtpLoading(false); }
  };

  const handleResendOtp = async () => {
    setOtpLoading(true); setOtpError('');
    try {
      await pharmacyAPI.resendRegisterOtp({ email: form.email, contactNumber: form.contactNumber, otpMethod });
      setOtpError('');
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to resend OTP.');
    } finally { setOtpLoading(false); }
  };

  // ── OTP Modal ────────────────────────────────────────────────────────────────
  if (otpStep) return (
    <div style={{ position:'fixed', inset:0, zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.7)', backdropFilter:'blur(6px)', padding:16 }}>
      <div style={{ background:'#1e293b', borderRadius:20, border:'1px solid #334155', width:'100%', maxWidth:420, padding:32 }}>
        <div style={{ textAlign:'center', marginBottom:24 }}>
          <div style={{ fontSize:40, marginBottom:8 }}>{otpMethod === 'sms' ? '📱' : '📧'}</div>
          <h2 style={{ color:'#fff', margin:0, fontSize:20, fontWeight:700 }}>Verify Your OTP</h2>
          <p style={{ color:'#94a3b8', fontSize:13, marginTop:8 }}>
            OTP sent to <strong style={{ color:'#10b981' }}>{otpMethod === 'sms' ? form.contactNumber : form.email}</strong>
          </p>
        </div>
        <div style={{ textAlign:'center', marginBottom:16 }}>
          <span style={{ fontSize:32, fontWeight:800, color: otpSecs > 30 ? '#10b981' : '#f87171' }}>{fmt(otpSecs)}</span>
          <p style={{ color:'#64748b', fontSize:12, margin:'4px 0 0' }}>OTP expires in</p>
        </div>
        {otpError && (
          <div style={{ background:'#450a0a', border:'1px solid #7f1d1d', borderRadius:10, padding:'12px 14px', color:'#fca5a5', fontSize:13, marginBottom:16 }}>{otpError}</div>
        )}
        <input
          value={otpVal} onChange={e => setOtpVal(e.target.value)} maxLength={6}
          placeholder="Enter 6-digit OTP"
          style={{ width:'100%', boxSizing:'border-box', padding:'14px', borderRadius:12, border:'1px solid #334155', background:'#0f172a', color:'#fff', fontSize:22, letterSpacing:10, textAlign:'center', marginBottom:16, outline:'none' }}
        />
        <button onClick={handleVerifyOtp} disabled={otpLoading}
          style={{ width:'100%', padding:'13px', borderRadius:12, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', border:'none', fontWeight:700, fontSize:15, cursor:'pointer', marginBottom:12, opacity: otpLoading ? 0.6 : 1 }}>
          {otpLoading ? 'Verifying…' : 'Verify & Create Account'}
        </button>
        <button onClick={handleResendOtp} disabled={otpSecs > 0 || otpLoading}
          style={{ width:'100%', padding:'11px', borderRadius:12, background:'transparent', color: otpSecs > 0 ? '#475569' : '#10b981', border:`1px solid ${otpSecs > 0 ? '#334155' : '#10b981'}`, fontWeight:600, fontSize:13, cursor: otpSecs > 0 ? 'not-allowed' : 'pointer' }}>
          {otpSecs > 0 ? `Resend OTP in ${fmt(otpSecs)}` : '🔄 Resend OTP'}
        </button>
        <p style={{ color:'#475569', fontSize:12, textAlign:'center', marginTop:16 }}>
          🔒 OTP for Pharmacy Register to MediStock Tracker (Do not share this OTP)
        </p>
      </div>
    </div>
  );

  // ── Success ──────────────────────────────────────────────────────────────────
  if (success) return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-teal-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl p-10 max-w-md w-full text-center animate-fade-in">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none"
            stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-3">Registration Submitted!</h2>
        <p className="text-gray-500 leading-relaxed">
          Your pharmacy registration is under review. The admin will approve your application soon.
        </p>
        <a href="/pharmacy/login" className="mt-8 block w-full btn-primary btn-lg text-center">
          Go to Login
        </a>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">

        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-xl">💊</div>
            <span className="text-2xl font-bold text-gray-800">MediStock Tracker</span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Register Your Pharmacy</h1>
          <p className="text-gray-400 mt-2">Join our network and reach more patients</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Step Sidebar */}
          <div className="lg:col-span-1">
            <div className="card p-5 space-y-4 sticky top-6">
              {STEPS.map((label, i) => (
                <StepBadge key={i} n={i+1} label={label} active={step === i} done={step > i} />
              ))}
            </div>
          </div>

          {/* Form Card */}
          <div className="lg:col-span-3">
            <div className="card p-8">

              <Alert type="error" message={error} onClose={() => setError('')} />
              {error && <div className="mb-4" />}

              {/* ── STEP 0: Basic Info ── */}
              {step === 0 && (
                <div className="space-y-5 animate-slide-up">
                  <h2 className="text-xl font-bold text-gray-800">Basic Information</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Pharmacy Name"   name="pharmacyName"  value={form.pharmacyName}  onChange={set} required />
                    <Field label="Owner Name"       name="ownerName"     value={form.ownerName}     onChange={set} required />
                    <Field label="Email Address"    name="email"         value={form.email}         onChange={set} type="email" required />
                    <Field label="Contact Number"   name="contactNumber" value={form.contactNumber} onChange={set} required />
                    <Field label="License Number"   name="licenseNumber" value={form.licenseNumber} onChange={set} required />
                    <div className="sm:col-span-2">
                      <Field label="Pharmacy Address" name="address"    value={form.address}       onChange={set} required />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setOtpMethod('email')}
                      className={`px-4 py-3 rounded-xl border text-sm font-semibold ${otpMethod === 'email' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-gray-600 border-gray-200'}`}
                    >
                      Email OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpMethod('sms')}
                      className={`px-4 py-3 rounded-xl border text-sm font-semibold ${otpMethod === 'sms' ? 'bg-indigo-500 text-white border-indigo-500' : 'bg-white text-gray-600 border-gray-200'}`}
                    >
                      SMS OTP
                    </button>
                  </div>
                  <div className="flex justify-end">
                    <button className="btn-primary"
                      onClick={() => { setError(''); setStep(1); }}
                      disabled={!form.pharmacyName || !form.ownerName || !form.email || !form.contactNumber || !form.licenseNumber || !form.address}>
                      Next →
                    </button>
                  </div>
                </div>
              )}

              {/* ── STEP 1: Location ── */}
              {step === 1 && (
                <div className="space-y-5 animate-slide-up">
                  <h2 className="text-xl font-bold text-gray-800">Pharmacy Location</h2>
                  <p className="text-sm text-gray-500">
                    We use this to calculate distance from patients and show your pharmacy on the map.
                  </p>
                  <button type="button" onClick={() => setMapOpen(true)}
                    className={`w-full flex items-center justify-center gap-3 px-6 py-5
                      border-2 border-dashed rounded-xl font-semibold transition-all
                      ${location
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                        : 'border-gray-200 text-gray-500 hover:border-emerald-300 hover:bg-emerald-50/50'}`}>
                    <span className="text-xl">📍</span>
                    {location
                      ? `Location Set: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`
                      : 'Add Pharmacy Location'}
                  </button>
                  {location && <p className="text-xs text-emerald-600 text-center">📍 Click to update location</p>}
                  <div className="flex justify-between">
                    <button className="btn-secondary" onClick={() => setStep(0)}>← Back</button>
                    <button className="btn-primary" onClick={() => setStep(2)} disabled={!location}>Next →</button>
                  </div>
                </div>
              )}

              {/* ── STEP 2: License ── */}
              {step === 2 && (
                <div className="space-y-5 animate-slide-up">
                  <h2 className="text-xl font-bold text-gray-800">License Certificate</h2>
                  <p className="text-sm text-gray-500">
                    Upload a clear photo or scan of your pharmacy license. Admin will verify it before approving.
                  </p>
                  <label className="block cursor-pointer">
                    <div className={`flex flex-col items-center justify-center px-6 py-10
                      border-2 border-dashed rounded-2xl transition-all
                      ${licenseFile ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 hover:border-emerald-300 hover:bg-gray-50'}`}>
                      {licenseFile ? (
                        <>
                          <span className="text-4xl mb-3">📄</span>
                          <p className="font-semibold text-emerald-700">{licenseFile.name}</p>
                          <p className="text-xs text-gray-400 mt-1">{(licenseFile.size / 1024).toFixed(0)} KB · Click to change</p>
                        </>
                      ) : (
                        <>
                          <span className="text-4xl mb-3">⬆️</span>
                          <p className="font-semibold text-gray-700">Upload License Certificate</p>
                          <p className="text-xs text-gray-400 mt-1">JPG, PNG or PDF · Max 5MB</p>
                        </>
                      )}
                    </div>
                    <input type="file" accept=".jpg,.jpeg,.png,.pdf" className="sr-only"
                      onChange={e => setLicenseFile(e.target.files[0])} />
                  </label>
                  <div className="flex justify-between">
                    <button className="btn-secondary" onClick={() => setStep(1)}>← Back</button>
                    <button className="btn-primary" onClick={() => setStep(3)} disabled={!licenseFile}>Next →</button>
                  </div>
                </div>
              )}

              {/* ── STEP 3: Inventory Setup ── */}
              {step === 3 && (
                <div className="space-y-5 animate-slide-up">
                  <h2 className="text-xl font-bold text-gray-800">Inventory Setup</h2>
                  <p className="text-sm text-gray-500">
                    How does your pharmacy manage medicine inventory?
                  </p>

                  {/* Inventory type toggle */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Hosted option */}
                    <button type="button"
                      onClick={() => { setForm(f => ({ ...f, inventoryType: 'hosted' })); setApiStatus(null); setApiMsg(''); }}
                      className={`flex flex-col items-start p-4 rounded-xl border-2 transition-all text-left
                        ${form.inventoryType === 'hosted'
                          ? 'border-emerald-500 bg-emerald-50'
                          : 'border-gray-200 hover:border-emerald-300'}`}>
                      <span className="text-2xl mb-2">🏪</span>
                      <p className="font-bold text-gray-800">Use MediStock Inventory</p>
                      <p className="text-xs text-gray-500 mt-1">
                        No API needed. Add, edit &amp; delete medicines directly from your pharmacy dashboard.
                      </p>
                      {form.inventoryType === 'hosted' && (
                        <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                          Selected
                        </span>
                      )}
                    </button>

                    {/* API option */}
                    <button type="button"
                      onClick={() => setForm(f => ({ ...f, inventoryType: 'api' }))}
                      className={`flex flex-col items-start p-4 rounded-xl border-2 transition-all text-left
                        ${form.inventoryType === 'api'
                          ? 'border-emerald-500 bg-emerald-50'
                          : 'border-gray-200 hover:border-emerald-300'}`}>
                      <span className="text-2xl mb-2">🔌</span>
                      <p className="font-bold text-gray-800">Connect My Own API</p>
                      <p className="text-xs text-gray-500 mt-1">
                        You have your own pharmacy management system with an API. We'll fetch inventory from it in real-time.
                      </p>
                      {form.inventoryType === 'api' && (
                        <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                          Selected
                        </span>
                      )}
                    </button>
                  </div>

                  {/* API configuration (only shown when 'api' selected) */}
                  {form.inventoryType === 'api' && (
                    <div className="space-y-4 border border-gray-100 rounded-xl p-4 bg-gray-50">
                      <h3 className="font-semibold text-gray-700 text-sm">API Configuration</h3>

                      <Field
                        label="Your API URL"
                        name="apiUrl"
                        value={form.apiUrl}
                        onChange={set}
                        placeholder="https://your-pharmacy.com/api/medicines"
                        hint="The endpoint we'll call to fetch your medicines (we append ?q=medicineName)"
                      />

                      <div>
                        <label className="label">API Response Format</label>
                        <select name="apiType" value={form.apiType} onChange={set} className="input">
                          {API_TYPES.map(t => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </select>
                        <p className="text-xs text-gray-400 mt-1">
                          {API_TYPES.find(t => t.value === form.apiType)?.desc}
                        </p>
                      </div>

                      {/* Standard format reference */}
                      <div className="bg-white border border-gray-200 rounded-lg p-3 text-xs text-gray-600">
                        <p className="font-semibold mb-1 text-gray-700">📋 Standard Format (recommended):</p>
                        <pre className="text-xs text-gray-500 overflow-x-auto">{`{
  "medicine_name": "Panadol",
  "quantity": 100,
  "price": 50,
  "expiry_date": "2026-12-31"
}`}</pre>
                      </div>

                      <div className="flex items-center gap-3">
                        <button type="button" onClick={verifyApi}
                          disabled={!form.apiUrl || apiStatus === 'checking'}
                          className="btn-primary gap-2">
                          {apiStatus === 'checking' ? (
                            <><span className="animate-spin">⏳</span> Verifying…</>
                          ) : (
                            <>🔌 Test API Connection</>
                          )}
                        </button>
                        {apiMsg && (
                          <span className={`text-sm font-medium ${apiStatus === 'ok' ? 'text-emerald-600' : 'text-red-500'}`}>
                            {apiMsg}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {form.inventoryType === 'hosted' && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-700">
                      <p className="font-semibold mb-1">ℹ️ What happens next?</p>
                      <p>After your pharmacy is approved by the admin, you can log in to your pharmacy dashboard and start adding medicines to your inventory. You can add, edit, or remove medicines anytime.</p>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <button className="btn-secondary" onClick={() => setStep(2)}>← Back</button>
                    <button className="btn-primary" onClick={() => setStep(4)} disabled={!inventoryStepReady()}>
                      Next →
                    </button>
                  </div>
                </div>
              )}

              {/* ── STEP 4: Password ── */}
              {step === 4 && (
                <div className="space-y-5 animate-slide-up">
                  <h2 className="text-xl font-bold text-gray-800">Create Password</h2>
                  <p className="text-sm text-gray-500">This will be your pharmacy panel login password.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Password"         name="password"        type="password" value={form.password}        onChange={set} required />
                    <Field label="Confirm Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={set} required />
                  </div>
                  <div className="flex justify-between">
                    <button className="btn-secondary" onClick={() => setStep(3)}>← Back</button>
                    <button
                      onClick={handleSubmit}
                      disabled={loading || !form.password || !form.confirmPassword}
                      className="btn-primary btn-lg gap-2">
                      {loading ? <><span className="animate-spin">⏳</span> Submitting…</> : '🚀 Register Pharmacy'}
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>

        <p className="text-center text-sm text-gray-400 mt-6">
          Already registered?{' '}
          <a href="/pharmacy/login" className="text-emerald-600 font-semibold hover:underline">Login here</a>
        </p>
      </div>

      <MapPicker
        isOpen={mapOpen}
        onClose={() => setMapOpen(false)}
        onConfirm={pos => setLocation(pos)}
        initial={location}
      />
    </div>
  );
}
