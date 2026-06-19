import { useState, useEffect, useRef } from 'react';
import { authAPI } from '../../services/api';

// ── OTP Timer hook ────────────────────────────────────────────────────────────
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

// ── Forgot Password Modal ─────────────────────────────────────────────────────
function ForgotModal({ onClose }) {
  const [step,    setStep]    = useState('email'); // 'email' | 'otp' | 'reset' | 'done'
  const [otpMethod, setOtpMethod] = useState('email');
  const [email,   setEmail]   = useState('');
  const [phone,   setPhone]   = useState('');
  const [otp,     setOtp]     = useState('');
  const [pw,      setPw]      = useState('');
  const [cpw,     setCpw]     = useState('');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [msg,     setMsg]     = useState('');
  const timerSecs = useOtpTimer(step === 'otp');

  const sendOtp = async () => {
    if (otpMethod === 'email' && !email) return setError('Please enter your registered email.');
    if (otpMethod === 'sms' && !phone) return setError('Please enter your registered phone number.');
    setLoading(true); setError('');
    try {
      await authAPI.pharmacyForgotPassword({ email, phone, otpMethod });
      setStep('otp'); setMsg('OTP sent! Check your email.');
    } catch (err) { setError(err.response?.data?.message || 'Failed to send OTP.'); }
    finally { setLoading(false); }
  };

  const resendOtp = async () => {
    setLoading(true); setError('');
    try {
      await authAPI.pharmacyForgotPassword({ email, phone, otpMethod });
      setMsg('OTP resent!');
    } catch (err) { setError(err.response?.data?.message || 'Failed to resend OTP.'); }
    finally { setLoading(false); }
  };

  const verifyOtp = async () => {
    if (!otp) return setError('Please enter the OTP.');
    // Move to reset step — OTP will be verified on reset
    setStep('reset'); setError('');
  };

  const resetPassword = async () => {
    if (!pw || !cpw) return setError('Please fill both password fields.');
    if (pw !== cpw)  return setError('Passwords do not match.');
    if (pw.length < 6) return setError('Password must be at least 6 characters.');
    setLoading(true); setError('');
    try {
      await authAPI.pharmacyResetPassword({ email, phone, otp, newPassword: pw, otpMethod });
      setStep('done');
    } catch (err) { setError(err.response?.data?.message || 'Reset failed.'); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ position:'fixed', inset:0, zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.7)', backdropFilter:'blur(6px)', padding:16 }}>
      <div style={{ background:'#1e293b', borderRadius:20, border:'1px solid #334155', width:'100%', maxWidth:420, padding:32, position:'relative' }}>
        <button onClick={onClose} style={{ position:'absolute', top:16, right:16, background:'#334155', border:'none', color:'#94a3b8', borderRadius:8, width:32, height:32, cursor:'pointer', fontSize:18 }}>×</button>
        <div style={{ textAlign:'center', marginBottom:24 }}>
          <div style={{ fontSize:36, marginBottom:8 }}>{step==='done'?'🔓':'🔐'}</div>
          <h2 style={{ color:'#fff', margin:0, fontSize:20, fontWeight:700 }}>
            {step==='email'&&'Forgot Password'}
            {step==='otp'&&'Enter OTP'}
            {step==='reset'&&'New Password'}
            {step==='done'&&'Password Reset!'}
          </h2>
          {step==='email'&&<p style={{ color:'#94a3b8', fontSize:13, marginTop:6 }}>Choose method and enter your registered contact</p>}
          {step==='otp'&&<p style={{ color:'#94a3b8', fontSize:13, marginTop:6 }}>OTP sent to <strong style={{ color:'#10b981' }}>{otpMethod === 'sms' ? phone : email}</strong></p>}
        </div>

        {error && <div style={{ background:'#450a0a', border:'1px solid #7f1d1d', borderRadius:10, padding:'12px 14px', color:'#fca5a5', fontSize:13, marginBottom:16 }}>{error}</div>}
        {msg   && <div style={{ background:'#052e16', border:'1px solid #166534', borderRadius:10, padding:'12px 14px', color:'#86efac', fontSize:13, marginBottom:16 }}>{msg}</div>}

        {step === 'email' && (
          <>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <button
                type="button"
                onClick={() => setOtpMethod('email')}
                style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: otpMethod === 'email' ? '1px solid #10b981' : '1px solid #334155', background: otpMethod === 'email' ? '#10b981' : '#0f172a', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
              >
                Email OTP
              </button>
              <button
                type="button"
                onClick={() => setOtpMethod('sms')}
                style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: otpMethod === 'sms' ? '1px solid #6366f1' : '1px solid #334155', background: otpMethod === 'sms' ? '#6366f1' : '#0f172a', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
              >
                SMS OTP
              </button>
            </div>
            {otpMethod === 'email' ? (
              <input value={email} onChange={e=>setEmail(e.target.value)} type="email" placeholder="pharmacy@example.com"
                style={{ width:'100%', boxSizing:'border-box', padding:'12px 14px', borderRadius:12, border:'1px solid #334155', background:'#0f172a', color:'#fff', fontSize:14, marginBottom:16, outline:'none' }} />
            ) : (
              <input value={phone} onChange={e=>setPhone(e.target.value)} type="text" placeholder="03XXXXXXXXX"
                style={{ width:'100%', boxSizing:'border-box', padding:'12px 14px', borderRadius:12, border:'1px solid #334155', background:'#0f172a', color:'#fff', fontSize:14, marginBottom:16, outline:'none' }} />
            )}
            <button onClick={sendOtp} disabled={loading}
              style={{ width:'100%', padding:'13px', borderRadius:12, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', border:'none', fontWeight:700, fontSize:15, cursor:'pointer', opacity: loading?0.6:1 }}>
              {loading ? 'Sending…' : 'Send OTP →'}
            </button>
          </>
        )}

        {step === 'otp' && (
          <>
            <div style={{ textAlign:'center', marginBottom:16 }}>
              <span style={{ fontSize:28, fontWeight:800, color: timerSecs > 30 ? '#10b981' : '#f87171' }}>{fmt(timerSecs)}</span>
              <p style={{ color:'#64748b', fontSize:12, margin:'4px 0 0' }}>OTP expires in</p>
            </div>
            <input value={otp} onChange={e=>setOtp(e.target.value)} placeholder="Enter 6-digit OTP" maxLength={6}
              style={{ width:'100%', boxSizing:'border-box', padding:'12px 14px', borderRadius:12, border:'1px solid #334155', background:'#0f172a', color:'#fff', fontSize:18, letterSpacing:8, textAlign:'center', marginBottom:16, outline:'none' }} />
            <button onClick={verifyOtp}
              style={{ width:'100%', padding:'13px', borderRadius:12, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', border:'none', fontWeight:700, fontSize:15, cursor:'pointer', marginBottom:12 }}>
              Verify OTP →
            </button>
            <button onClick={resendOtp} disabled={timerSecs > 0 || loading}
              style={{ width:'100%', padding:'11px', borderRadius:12, background:'transparent', color: timerSecs > 0 ? '#475569' : '#10b981', border:`1px solid ${timerSecs>0?'#334155':'#10b981'}`, fontWeight:600, fontSize:13, cursor: timerSecs>0?'not-allowed':'pointer' }}>
              {timerSecs > 0 ? `Resend OTP in ${fmt(timerSecs)}` : '🔄 Resend OTP'}
            </button>
          </>
        )}

        {step === 'reset' && (
          <>
            <input value={pw} onChange={e=>setPw(e.target.value)} type="password" placeholder="New password (min 6 chars)"
              style={{ width:'100%', boxSizing:'border-box', padding:'12px 14px', borderRadius:12, border:'1px solid #334155', background:'#0f172a', color:'#fff', fontSize:14, marginBottom:12, outline:'none' }} />
            <input value={cpw} onChange={e=>setCpw(e.target.value)} type="password" placeholder="Confirm new password"
              style={{ width:'100%', boxSizing:'border-box', padding:'12px 14px', borderRadius:12, border:'1px solid #334155', background:'#0f172a', color:'#fff', fontSize:14, marginBottom:16, outline:'none' }} />
            <button onClick={resetPassword} disabled={loading}
              style={{ width:'100%', padding:'13px', borderRadius:12, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', border:'none', fontWeight:700, fontSize:15, cursor:'pointer', opacity: loading?0.6:1 }}>
              {loading ? 'Resetting…' : 'Reset Password'}
            </button>
          </>
        )}

        {step === 'done' && (
          <>
            <p style={{ color:'#86efac', textAlign:'center', marginBottom:20 }}>Your password has been reset successfully. Please login with your new password.</p>
            <button onClick={onClose}
              style={{ width:'100%', padding:'13px', borderRadius:12, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', border:'none', fontWeight:700, fontSize:15, cursor:'pointer' }}>
              Go to Login →
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ── Main PharmacyLogin ────────────────────────────────────────────────────────
export default function PharmacyLogin() {
  const [form,       setForm]       = useState({ email: '', password: '' });
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');
  const [showForgot, setShowForgot] = useState(false);

  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const res = await authAPI.pharmacyLogin(form);
      localStorage.setItem('token',    res.data.token);
      localStorage.setItem('pharmacy', JSON.stringify(res.data.pharmacy));
      window.location.href = '/pharmacy/dashboard';
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed.');
    } finally { setLoading(false); }
  };

  return (
    <>
      {showForgot && <ForgotModal onClose={() => setShowForgot(false)} />}

      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 flex items-center justify-center p-4">
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
          <div className="absolute top-20 right-20 w-72 h-72 bg-emerald-400/10 rounded-full blur-3xl" />
          <div className="absolute bottom-20 left-20 w-72 h-72 bg-teal-400/5 rounded-full blur-3xl" />
        </div>

        <div className="relative w-full max-w-md animate-slide-up">
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
            <div className="text-center mb-8">
              <div className="inline-flex w-16 h-16 bg-emerald-500 rounded-2xl items-center justify-center text-3xl mb-4">🏥</div>
              <h1 className="text-2xl font-bold text-white">Pharmacy Portal</h1>
              <p className="text-slate-400 text-sm mt-1">Manage your pharmacy & orders</p>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl px-4 py-3 text-sm mb-5">{error}</div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {[
                { label: 'Email Address', key: 'email',    type: 'email',    placeholder: 'pharmacy@example.com' },
                { label: 'Password',      key: 'password', type: 'password', placeholder: '••••••••' },
              ].map(({ label, key, type, placeholder }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">{label}</label>
                  <input
                    type={type} value={form[key]}
                    onChange={e => setForm({ ...form, [key]: e.target.value })}
                    placeholder={placeholder} required
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition"
                  />
                </div>
              ))}

              {/* Forgot Password link */}
              <div className="text-right">
                <button type="button" onClick={() => setShowForgot(true)}
                  className="text-sm text-emerald-400 hover:underline font-medium">
                  Forgot Password?
                </button>
              </div>

              <button type="submit" disabled={loading}
                className="w-full py-3.5 mt-1 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition shadow-lg disabled:opacity-60 disabled:cursor-not-allowed">
                {loading ? 'Signing in…' : 'Sign In →'}
              </button>
            </form>

            <p className="text-center text-sm text-slate-500 mt-6">
              Not registered?{' '}
              <a href="/pharmacy/register" className="text-emerald-400 font-semibold hover:underline">Register your pharmacy</a>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
