import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  TextInput, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { authAPI } from '../services/api';

WebBrowser.maybeCompleteAuthSession();

function useOtpTimer(active) {
  const [secs, setSecs] = React.useState(180);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!active) { setSecs(180); clearInterval(ref.current); return; }
    setSecs(180);
    ref.current = setInterval(() => setSecs(s => { if (s <= 1) { clearInterval(ref.current); return 0; } return s - 1; }), 1000);
    return () => clearInterval(ref.current);
  }, [active]);
  return secs;
}
const fmt = s => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;

function hasGoogleClientConfigured() {
  const web = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();
  if (!web) return false;
  // Google rejects native flows that use the Web client ID as client_id (policy / invalid_request).
  if (Platform.OS === 'ios') return !!(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '').trim();
  if (Platform.OS === 'android') return !!(process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '').trim();
  return true;
}

/** Must match Google Cloud → OAuth Web client → Authorized redirect URIs (add this exact URI). */
function nativeGoogleRedirectUri() {
  const raw = Constants.expoConfig?.scheme;
  const scheme = typeof raw === 'string' && raw.trim() ? raw.trim() : 'com.medistock.patient';
  return `${scheme}:/oauthredirect`;
}

/** Google OAuth via Expo AuthSession — only mounted when required client IDs are set. */
function PatientGoogleSignIn({ onSuccess, setFormError }) {
  const [busy, setBusy] = useState(false);
  const web = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();
  const ios = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '').trim();
  const android = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '').trim();

  const googleConfig = { webClientId: web };
  if (Platform.OS === 'ios') googleConfig.iosClientId = ios;
  if (Platform.OS === 'android') googleConfig.androidClientId = android;
  if (Platform.OS !== 'web') googleConfig.redirectUri = nativeGoogleRedirectUri();

  const [request, response, promptAsync] = Google.useAuthRequest(
    googleConfig,
    Platform.OS === 'web' ? { path: 'oauthredirect' } : {}
  );

  useEffect(() => {
    if (!response) return;
    if (response.type === 'error') {
      const msg = response.error?.message
        || response.params?.error_description
        || response.params?.error
        || 'Google sign-in was cancelled.';
      setFormError(String(msg));
      return;
    }
    if (response.type !== 'success') return;

    const idToken = response.authentication?.idToken || response.params?.id_token;
    if (!idToken) {
      setFormError('Google did not return an ID token. Check OAuth client IDs in Google Cloud Console.');
      return;
    }

    let alive = true;
    (async () => {
      setBusy(true);
      setFormError('');
      try {
        const res = await authAPI.googleLogin({ idToken });
        if (!alive) return;
        await AsyncStorage.setItem('token', res.data.token);
        await AsyncStorage.setItem('patientInfo', JSON.stringify(res.data.user));
        onSuccess(res.data.user);
      } catch (e) {
        if (alive) setFormError(e.response?.data?.message || e.message || 'Google sign-in failed.');
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => { alive = false; };
  }, [response, onSuccess, setFormError]);

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 12 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: '#334155' }} />
        <Text style={{ color: '#64748b', paddingHorizontal: 12, fontSize: 13 }}>or</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: '#334155' }} />
      </View>
      <TouchableOpacity
        style={[a.btnGoogle, busy && a.btnDim]}
        onPress={() => { setFormError(''); promptAsync(); }}
        disabled={!request || busy}
      >
        {busy
          ? <ActivityIndicator color="#0f172a" />
          : <Text style={a.btnGoogleTxt}>Continue with Google</Text>}
      </TouchableOpacity>
      <Text style={a.googleHint}>
        {Constants.executionEnvironment === ExecutionEnvironment.StoreClient
          ? 'Expo Go often cannot complete Google OAuth; use a dev build (npx expo run:android or npx expo run:ios). '
          : ''}
        In Google Cloud Console use separate Web, iOS, and Android OAuth clients; add redirect URI{' '}
        <Text style={{ fontWeight: '800', color: '#94a3b8' }}>{nativeGoogleRedirectUri()}</Text>
        {' '}to the Web client. If the consent screen is in Testing, add your Google account under Test users.
      </Text>
    </>
  );
}

function AuthScreen({ onSuccess }) {
  const [mode,       setMode]       = useState('login');   // 'login' | 'register' | 'otp' | 'forgot' | 'forgot_otp' | 'reset'
  const [form,       setForm]       = useState({ name: '', phone: '', email: '', password: '', confirm: '' });
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');
  const [otpVal,     setOtpVal]     = useState('');
  const [otpMethod,  setOtpMethod]  = useState('email');
  const [forgotEmail,setForgotEmail]= useState('');
  const [forgotPhone,setForgotPhone]= useState('');
  const [forgotOtpMethod, setForgotOtpMethod] = useState('email');
  const [forgotOtp,  setForgotOtp]  = useState('');
  const [newPw,      setNewPw]      = useState('');
  const [cnewPw,     setCnewPw]     = useState('');
  const otpSecs = useOtpTimer(mode === 'otp' || mode === 'forgot_otp');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // ── Login ──────────────────────────────────────────────────────────────────
  const doLogin = async () => {
    setError('');
    if (!form.phone || !form.password) { setError('Phone and password are required.'); return; }
    setLoading(true);
    try {
      const res = await authAPI.login({ phone: form.phone, password: form.password });
      await AsyncStorage.setItem('token',       res.data.token);
      await AsyncStorage.setItem('patientInfo', JSON.stringify(res.data.user));
      onSuccess(res.data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials.');
    } finally { setLoading(false); }
  };

  // ── Register Step 1: Send OTP ──────────────────────────────────────────────
  const doSendRegisterOtp = async () => {
    setError('');
    if (!form.name)   { setError('Full name is required.'); return; }
    if (!form.phone)  { setError('Phone number is required.'); return; }
    if (otpMethod === 'email' && !form.email)  { setError('Email is required for email OTP.'); return; }
    if (!form.password || form.password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await authAPI.sendRegisterOtp({ name: form.name, phone: form.phone, email: form.email, password: form.password, otpMethod });
      setMode('otp'); setOtpVal(''); setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP.');
    } finally { setLoading(false); }
  };

  // ── Register Step 2: Verify OTP ────────────────────────────────────────────
  const doVerifyRegisterOtp = async () => {
    setError('');
    if (!otpVal) { setError('Please enter the OTP.'); return; }
    setLoading(true);
    try {
      const res = await authAPI.verifyRegisterOtp({ phone: form.phone, email: form.email, otp: otpVal, otpMethod });
      await AsyncStorage.setItem('token',       res.data.token);
      await AsyncStorage.setItem('patientInfo', JSON.stringify(res.data.user));
      onSuccess(res.data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid OTP. Please try again.');
    } finally { setLoading(false); }
  };

  const doResendRegisterOtp = async () => {
    setLoading(true); setError('');
    try {
      await authAPI.resendRegisterOtp({ phone: form.phone, email: form.email, otpMethod });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend OTP.');
    } finally { setLoading(false); }
  };

  // ── Forgot Password ────────────────────────────────────────────────────────
  const doForgotSendOtp = async () => {
    setError('');
    if (forgotOtpMethod === 'email' && !forgotEmail) { setError('Please enter your email.'); return; }
    if (forgotOtpMethod === 'sms' && !forgotPhone) { setError('Please enter your phone number.'); return; }
    setLoading(true);
    try {
      await authAPI.forgotPassword({ email: forgotEmail, phone: forgotPhone, otpMethod: forgotOtpMethod });
      setMode('forgot_otp'); setForgotOtp(''); setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Email not found.');
    } finally { setLoading(false); }
  };

  const doForgotVerifyAndReset = async () => {
    setError('');
    if (!forgotOtp)           { setError('Please enter the OTP.'); return; }
    if (!newPw || !cnewPw)    { setError('Please fill both password fields.'); return; }
    if (newPw !== cnewPw)     { setError('Passwords do not match.'); return; }
    if (newPw.length < 6)     { setError('Password must be at least 6 characters.'); return; }
    setLoading(true);
    try {
      await authAPI.resetPassword({ email: forgotEmail, phone: forgotPhone, otp: forgotOtp, newPassword: newPw, otpMethod: forgotOtpMethod });
      setMode('login'); setError(''); setForgotEmail(''); setForgotPhone(''); setForgotOtp(''); setNewPw(''); setCnewPw('');
      Alert.alert('Success', 'Password reset successfully! Please login with your new password.');
    } catch (err) {
      setError(err.response?.data?.message || 'Reset failed. Check OTP and try again.');
    } finally { setLoading(false); }
  };

  const doResendForgotOtp = async () => {
    setLoading(true); setError('');
    try {
      await authAPI.forgotPassword({ email: forgotEmail, phone: forgotPhone, otpMethod: forgotOtpMethod });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend OTP.');
    } finally { setLoading(false); }
  };

  const isLogin = mode === 'login';
  const fields = isLogin
    ? [
        { label: 'Phone Number', key: 'phone',    type: 'phone-pad', placeholder: '03XXXXXXXXX',   secure: false },
        { label: 'Password',     key: 'password', type: 'default',   placeholder: 'Enter password', secure: true  },
      ]
    : [
        { label: 'Full Name',        key: 'name',     type: 'default',   placeholder: 'Your full name',   secure: false },
        { label: 'Phone Number',     key: 'phone',    type: 'phone-pad', placeholder: '03XXXXXXXXX',      secure: false },
        ...(otpMethod === 'email'
          ? [{ label: 'Email Address', key: 'email', type: 'email-address', placeholder: 'your@email.com', secure: false }]
          : []),
        { label: 'Password',         key: 'password', type: 'default',   placeholder: 'Min 6 characters', secure: true  },
        { label: 'Confirm Password', key: 'confirm',  type: 'default',   placeholder: 'Repeat password',  secure: true  },
      ];

  // ── OTP verification screen ───────────────────────────────────────────────
  if (mode === 'otp') return (
    <KeyboardAvoidingView style={{ flex:1, backgroundColor:'#0f172a' }} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
        <View style={a.brand}>
          <View style={a.brandIcon}><Text style={{ fontSize:32 }}>📧</Text></View>
          <Text style={a.brandName}>Verify OTP</Text>
          <Text style={a.brandSub}>
            OTP sent to {otpMethod === 'sms' ? form.phone : form.email}
          </Text>
        </View>
        <View style={a.card}>
          <View style={{ alignItems:'center', marginBottom:16 }}>
            <Text style={{ fontSize:36, fontWeight:'800', color: otpSecs > 30 ? '#10b981' : '#f87171' }}>{fmt(otpSecs)}</Text>
            <Text style={{ color:'#64748b', fontSize:12, marginTop:4 }}>OTP expires in</Text>
          </View>
          {error ? <View style={a.errorBox}><Text style={a.errorTxt}>{error}</Text></View> : null}
          <View style={a.field}>
            <Text style={a.label}>Enter OTP</Text>
            <TextInput style={[a.input, { fontSize:24, letterSpacing:12, textAlign:'center' }]}
              value={otpVal} onChangeText={setOtpVal} placeholder="------"
              placeholderTextColor="#475569" keyboardType="number-pad" maxLength={6} />
          </View>
          <TouchableOpacity style={[a.btn, loading && a.btnDim]} onPress={doVerifyRegisterOtp} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={a.btnTxt}>Verify & Create Account</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={[a.btn, { marginTop:10, backgroundColor: otpSecs>0 ? '#1e293b' : 'transparent', borderWidth:1, borderColor: otpSecs>0?'#334155':'#10b981' }]}
            onPress={doResendRegisterOtp} disabled={otpSecs > 0 || loading}>
            <Text style={{ color: otpSecs>0 ? '#475569' : '#10b981', fontWeight:'700', fontSize:14 }}>
              {otpSecs > 0 ? `Resend OTP in ${fmt(otpSecs)}` : '🔄 Resend OTP'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setMode('register'); setError(''); }} style={{ marginTop:14, alignItems:'center' }}>
            <Text style={{ color:'#94a3b8', fontSize:13 }}>← Back to Registration</Text>
          </TouchableOpacity>
          <Text style={{ color:'#334155', fontSize:11, textAlign:'center', marginTop:12 }}>
            🔒 OTP for Registration to MediStock Tracker Patient App (Do not share this OTP)
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  // ── Forgot password: enter email ──────────────────────────────────────────
  if (mode === 'forgot') return (
    <KeyboardAvoidingView style={{ flex:1, backgroundColor:'#0f172a' }} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
        <View style={a.brand}>
          <View style={[a.brandIcon, { backgroundColor:'#3b82f6' }]}><Text style={{ fontSize:32 }}>🔐</Text></View>
          <Text style={a.brandName}>Forgot Password</Text>
          <Text style={a.brandSub}>Enter your registered email</Text>
        </View>
        <View style={a.card}>
          {error ? <View style={a.errorBox}><Text style={a.errorTxt}>{error}</Text></View> : null}
          <View style={a.field}>
            <Text style={a.label}>OTP Method</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <TouchableOpacity
                style={{
                  flex: 1, padding: 12, borderRadius: 12, alignItems: 'center',
                  backgroundColor: forgotOtpMethod === 'email' ? '#10b981' : '#1e293b',
                  borderWidth: 1, borderColor: forgotOtpMethod === 'email' ? '#10b981' : '#334155',
                }}
                onPress={() => setForgotOtpMethod('email')}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Email OTP</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1, padding: 12, borderRadius: 12, alignItems: 'center',
                  backgroundColor: forgotOtpMethod === 'sms' ? '#6366f1' : '#1e293b',
                  borderWidth: 1, borderColor: forgotOtpMethod === 'sms' ? '#6366f1' : '#334155',
                }}
                onPress={() => setForgotOtpMethod('sms')}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>SMS OTP</Text>
              </TouchableOpacity>
            </View>
            {forgotOtpMethod === 'email' ? (
              <TextInput style={a.input} value={forgotEmail} onChangeText={setForgotEmail}
                placeholder="your@email.com" placeholderTextColor="#475569"
                keyboardType="email-address" autoCapitalize="none" />
            ) : (
              <TextInput style={a.input} value={forgotPhone} onChangeText={setForgotPhone}
                placeholder="03XXXXXXXXX" placeholderTextColor="#475569"
                keyboardType="phone-pad" autoCapitalize="none" />
            )}
          </View>
          <TouchableOpacity style={[a.btn, loading && a.btnDim]} onPress={doForgotSendOtp} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={a.btnTxt}>Send OTP →</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setMode('login'); setError(''); }} style={{ marginTop:14, alignItems:'center' }}>
            <Text style={{ color:'#94a3b8', fontSize:13 }}>← Back to Login</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  // ── Forgot password: enter OTP + new password ─────────────────────────────
  if (mode === 'forgot_otp') return (
    <KeyboardAvoidingView style={{ flex:1, backgroundColor:'#0f172a' }} behavior={Platform.OS==='ios'?'padding':undefined}>
      <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
        <View style={a.brand}>
          <View style={[a.brandIcon, { backgroundColor:'#3b82f6' }]}><Text style={{ fontSize:32 }}>🔑</Text></View>
          <Text style={a.brandName}>Reset Password</Text>
          <Text style={a.brandSub}>OTP sent to {forgotOtpMethod === 'sms' ? forgotPhone : forgotEmail}</Text>
        </View>
        <View style={a.card}>
          <View style={{ alignItems:'center', marginBottom:16 }}>
            <Text style={{ fontSize:32, fontWeight:'800', color: otpSecs > 30 ? '#10b981' : '#f87171' }}>{fmt(otpSecs)}</Text>
            <Text style={{ color:'#64748b', fontSize:12, marginTop:4 }}>OTP expires in</Text>
          </View>
          {error ? <View style={a.errorBox}><Text style={a.errorTxt}>{error}</Text></View> : null}
          <View style={a.field}>
            <Text style={a.label}>Enter OTP</Text>
            <TextInput style={[a.input, { fontSize:22, letterSpacing:10, textAlign:'center' }]}
              value={forgotOtp} onChangeText={setForgotOtp} placeholder="------"
              placeholderTextColor="#475569" keyboardType="number-pad" maxLength={6} />
          </View>
          <View style={a.field}>
            <Text style={a.label}>New Password</Text>
            <TextInput style={a.input} value={newPw} onChangeText={setNewPw}
              placeholder="Min 6 characters" placeholderTextColor="#475569" secureTextEntry autoCapitalize="none" />
          </View>
          <View style={a.field}>
            <Text style={a.label}>Confirm New Password</Text>
            <TextInput style={a.input} value={cnewPw} onChangeText={setCnewPw}
              placeholder="Repeat password" placeholderTextColor="#475569" secureTextEntry autoCapitalize="none" />
          </View>
          <TouchableOpacity style={[a.btn, loading && a.btnDim]} onPress={doForgotVerifyAndReset} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={a.btnTxt}>Reset Password</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={[a.btn, { marginTop:10, backgroundColor:'transparent', borderWidth:1, borderColor: otpSecs>0?'#334155':'#10b981' }]}
            onPress={doResendForgotOtp} disabled={otpSecs > 0 || loading}>
            <Text style={{ color: otpSecs>0?'#475569':'#10b981', fontWeight:'700', fontSize:14 }}>
              {otpSecs > 0 ? `Resend OTP in ${fmt(otpSecs)}` : '🔄 Resend OTP'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  // ── Main login/register screen ────────────────────────────────────────────
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#0f172a' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={a.scroll} keyboardShouldPersistTaps="handled">
        {/* Brand */}
        <View style={a.brand}>
          <View style={a.brandIcon}><Text style={{ fontSize: 32 }}>💊</Text></View>
          <Text style={a.brandName}>MediStock Tracker</Text>
          <Text style={a.brandSub}>Multi-Pharmacy Medicine Search & Delivery</Text>
        </View>

        {/* Form Card */}
        <View style={a.card}>
          {/* Tabs */}
          <View style={a.tabs}>
            <TouchableOpacity style={[a.tab, isLogin && a.tabActive]} onPress={() => { setMode('login'); setError(''); }}>
              <Text style={[a.tabTxt, isLogin && a.tabTxtActive]}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[a.tab, !isLogin && a.tabActive]} onPress={() => { setMode('register'); setError(''); }}>
              <Text style={[a.tabTxt, !isLogin && a.tabTxtActive]}>Create Account</Text>
            </TouchableOpacity>
          </View>

          {error ? <View style={a.errorBox}><Text style={a.errorTxt}>{error}</Text></View> : null}

          {fields.map(f => (
            <View key={f.key} style={a.field}>
              <Text style={a.label}>{f.label}</Text>
              <TextInput
                style={a.input}
                value={form[f.key]}
                onChangeText={v => set(f.key, v)}
                placeholder={f.placeholder}
                placeholderTextColor="#475569"
                keyboardType={f.type}
                secureTextEntry={f.secure}
                autoCapitalize="none"
              />
            </View>
          ))}
          {!isLogin && (
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
              <TouchableOpacity
                style={{
                  flex: 1, padding: 12, borderRadius: 12, alignItems: 'center',
                  backgroundColor: otpMethod === 'email' ? '#10b981' : '#0f172a',
                  borderWidth: 1, borderColor: otpMethod === 'email' ? '#10b981' : '#334155',
                }}
                onPress={() => setOtpMethod('email')}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Email OTP</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1, padding: 12, borderRadius: 12, alignItems: 'center',
                  backgroundColor: otpMethod === 'sms' ? '#6366f1' : '#0f172a',
                  borderWidth: 1, borderColor: otpMethod === 'sms' ? '#6366f1' : '#334155',
                }}
                onPress={() => setOtpMethod('sms')}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>SMS OTP</Text>
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity style={[a.btn, loading && a.btnDim]}
            onPress={isLogin ? doLogin : doSendRegisterOtp} disabled={loading}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={a.btnTxt}>{isLogin ? 'Sign In →' : 'Send OTP & Register →'}</Text>}
          </TouchableOpacity>

          {/* Forgot Password */}
          {isLogin && (
            <TouchableOpacity onPress={() => { setMode('forgot'); setError(''); }} style={{ marginTop:14, alignItems:'center' }}>
              <Text style={{ color:'#60a5fa', fontSize:13, fontWeight:'600' }}>Forgot Password?</Text>
            </TouchableOpacity>
          )}

          {isLogin && hasGoogleClientConfigured() ? (
            <PatientGoogleSignIn onSuccess={onSuccess} setFormError={setError} />
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function ProfileScreen() {
  const [patient, setPatient] = useState(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem('patientInfo').then(v => {
      if (v) setPatient(JSON.parse(v));
      setBooting(false);
    });
  }, []);

  const logout = () => {
    Alert.alert('Logout', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: async () => {
          await AsyncStorage.clear();
          setPatient(null);
        }
      },
    ]);
  };

  if (booting) return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' }}>
      <ActivityIndicator size="large" color="#10b981" />
    </View>
  );

  if (!patient) return <AuthScreen onSuccess={setPatient} />;

  const MENU_ITEMS = [
    { icon: '📦', title: 'My Orders',       sub: 'Track and manage your deliveries' },
    { icon: '💊', title: 'Search Medicines', sub: 'Find medicines at nearby pharmacies' },
    { icon: '⭐', title: 'My Ratings',       sub: 'Ratings you gave to pharmacies' },
    { icon: '📍', title: 'Saved Addresses',  sub: 'Manage delivery locations' },
  ];

  return (
    <View style={p.screen}>
      <View style={p.header}>
        <Text style={p.headerTitle}>My Profile</Text>
        <TouchableOpacity onPress={logout} style={p.logoutBtn}>
          <Text style={p.logoutTxt}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={p.scroll} showsVerticalScrollIndicator={false}>
        {/* Profile Card */}
        <View style={p.profileCard}>
          <View style={p.avatar}>
            <Text style={p.avatarTxt}>{patient.name?.[0]?.toUpperCase() || '?'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={p.patientName}>{patient.name}</Text>
            <Text style={p.patientPhone}>📱 {patient.phone}</Text>
            {patient.email && <Text style={p.patientEmail}>✉️ {patient.email}</Text>}
          </View>
          <View style={p.verifiedBadge}>
            <Text style={p.verifiedTxt}>✓ Verified</Text>
          </View>
        </View>

        {/* Stats Row */}
        <View style={p.statsRow}>
          <View style={p.statCard}>
            <Text style={p.statValue}>—</Text>
            <Text style={p.statLabel}>Orders</Text>
          </View>
          <View style={p.statCard}>
            <Text style={p.statValue}>—</Text>
            <Text style={p.statLabel}>Delivered</Text>
          </View>
          <View style={p.statCard}>
            <Text style={p.statValue}>—</Text>
            <Text style={p.statLabel}>Reviews</Text>
          </View>
        </View>

        {/* Menu Items */}
        {MENU_ITEMS.map(item => (
          <TouchableOpacity key={item.title} style={p.menuItem}>
            <View style={p.menuIcon}><Text style={{ fontSize: 22 }}>{item.icon}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={p.menuTitle}>{item.title}</Text>
              <Text style={p.menuSub}>{item.sub}</Text>
            </View>
            <Text style={{ color: '#334155', fontSize: 22 }}>›</Text>
          </TouchableOpacity>
        ))}

        {/* App Info */}
        <View style={p.appInfo}>
          <Text style={p.appInfoTxt}>MediStock Tracker v1.0.0</Text>
          <Text style={p.appInfoSub}>Find medicines at nearby pharmacies in real-time</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const a = StyleSheet.create({
  scroll:       { flexGrow: 1, padding: 24, paddingTop: 60, justifyContent: 'center' },
  brand:        { alignItems: 'center', marginBottom: 36 },
  brandIcon:    { width: 80, height: 80, backgroundColor: '#10b981', borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 16, shadowColor: '#10b981', shadowOpacity: 0.5, shadowRadius: 20, elevation: 8 },
  brandName:    { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: 0.5 },
  brandSub:     { fontSize: 13, color: '#475569', marginTop: 6 },
  card:         { backgroundColor: '#1e293b', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: '#334155' },
  tabs:         { flexDirection: 'row', backgroundColor: '#0f172a', borderRadius: 14, padding: 4, marginBottom: 24 },
  tab:          { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  tabActive:    { backgroundColor: '#10b981' },
  tabTxt:       { fontSize: 14, fontWeight: '600', color: '#64748b' },
  tabTxtActive: { color: '#fff' },
  errorBox:     { backgroundColor: '#450a0a', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#7f1d1d' },
  errorTxt:     { color: '#fca5a5', fontSize: 13, textAlign: 'center' },
  field:        { marginBottom: 16 },
  label:        { fontSize: 13, fontWeight: '600', color: '#94a3b8', marginBottom: 8 },
  input:        { backgroundColor: '#0f172a', borderRadius: 14, paddingHorizontal: 16, height: 52, fontSize: 15, color: '#fff', borderWidth: 1, borderColor: '#334155' },
  btn:          { backgroundColor: '#10b981', borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 8, shadowColor: '#10b981', shadowOpacity: 0.4, shadowRadius: 12, elevation: 6 },
  btnDim:       { backgroundColor: '#64748b', shadowOpacity: 0 },
  btnTxt:       { color: '#fff', fontWeight: '800', fontSize: 16 },
  btnGoogle:    { backgroundColor: '#fff', borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 4, borderWidth: 1, borderColor: '#e2e8f0' },
  btnGoogleTxt: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  googleHint:   { marginTop: 12, fontSize: 11, lineHeight: 16, color: '#64748b', textAlign: 'center' },
});

const p = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: '#f1f5f9' },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 54, paddingBottom: 16, paddingHorizontal: 20, backgroundColor: '#0f172a' },
  headerTitle:  { fontSize: 22, fontWeight: '800', color: '#fff' },
  logoutBtn:    { backgroundColor: '#1e293b', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  logoutTxt:    { fontSize: 13, fontWeight: '600', color: '#f87171' },
  scroll:       { padding: 16, gap: 12, paddingBottom: 40 },
  profileCard:  { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 20, padding: 20, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  avatar:       { width: 64, height: 64, borderRadius: 32, backgroundColor: '#10b981', alignItems: 'center', justifyContent: 'center' },
  avatarTxt:    { fontSize: 26, fontWeight: '800', color: '#fff' },
  patientName:  { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  patientPhone: { fontSize: 13, color: '#64748b', marginTop: 3 },
  patientEmail: { fontSize: 13, color: '#64748b', marginTop: 2 },
  verifiedBadge:{ backgroundColor: '#f0fdf4', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  verifiedTxt:  { fontSize: 11, fontWeight: '700', color: '#16a34a' },
  statsRow:     { flexDirection: 'row', gap: 10 },
  statCard:     { flex: 1, backgroundColor: '#fff', borderRadius: 16, padding: 16, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  statValue:    { fontSize: 22, fontWeight: '800', color: '#0f172a' },
  statLabel:    { fontSize: 11, color: '#94a3b8', marginTop: 4, fontWeight: '600' },
  menuItem:     { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 18, padding: 16, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  menuIcon:     { width: 48, height: 48, backgroundColor: '#f1f5f9', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  menuTitle:    { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  menuSub:      { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  appInfo:      { alignItems: 'center', paddingVertical: 16 },
  appInfoTxt:   { fontSize: 13, color: '#94a3b8', fontWeight: '600' },
  appInfoSub:   { fontSize: 12, color: '#cbd5e1', marginTop: 4, textAlign: 'center' },
});
