import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView,
  Platform, ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { riderAuthAPI } from '../services/api';

export default function LoginScreen({ onLogin, onRegister, notice }) {
  const [form,    setForm]    = useState({ phone: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const submit = async () => {
    setError('');
    if (!form.phone || !form.password) { setError('Phone and password are required.'); return; }
    setLoading(true);
    try {
      const res = await riderAuthAPI.login(form);
      await AsyncStorage.setItem('riderToken', res.data.token);
      await AsyncStorage.setItem('riderInfo',  JSON.stringify(res.data.rider));
      onLogin(res.data.rider);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials. Please try again.');
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

        {/* Background blobs */}
        <View style={s.blob1} />
        <View style={s.blob2} />

        {/* Brand */}
        <View style={s.brand}>
          <View style={s.brandIcon}>
            <Text style={{ fontSize: 40 }}>🛵</Text>
          </View>
          <Text style={s.brandTitle}>MediStock Tracker</Text>
          <Text style={s.brandSub}>Rider Portal</Text>
          <View style={s.brandBadge}>
            <Text style={s.brandBadgeTxt}>Delivery Partner</Text>
          </View>
        </View>

        {/* Form */}
        <View style={s.formCard}>
          <Text style={s.formTitle}>Sign In</Text>
          <Text style={s.formSub}>Enter your credentials to access deliveries</Text>

          {notice ? (
            <View style={s.noticeBox}>
              <Text style={s.noticeTxt}>{notice}</Text>
            </View>
          ) : null}

          {error ? (
            <View style={s.errorBox}>
              <Text style={s.errorIcon}>⚠️</Text>
              <Text style={s.errorTxt}>{error}</Text>
            </View>
          ) : null}

          {/* Phone */}
          <View style={s.field}>
            <Text style={s.label}>Phone Number</Text>
            <View style={s.inputRow}>
              <Text style={s.inputIcon}>📱</Text>
              <TextInput
                style={s.input}
                value={form.phone}
                onChangeText={v => setForm(f => ({ ...f, phone: v }))}
                placeholder="03XXXXXXXXX"
                placeholderTextColor="#475569"
                keyboardType="phone-pad"
                autoCapitalize="none"
              />
            </View>
          </View>

          {/* Password */}
          <View style={s.field}>
            <Text style={s.label}>Password</Text>
            <View style={s.inputRow}>
              <Text style={s.inputIcon}>🔒</Text>
              <TextInput
                style={s.input}
                value={form.password}
                onChangeText={v => setForm(f => ({ ...f, password: v }))}
                placeholder="Enter your password"
                placeholderTextColor="#475569"
                secureTextEntry
              />
            </View>
          </View>

          <TouchableOpacity
            style={[s.btn, loading && s.btnDim]}
            onPress={submit}
            disabled={loading}>
            {loading
              ? <ActivityIndicator color="#fff" />
              : <>
                  <Text style={s.btnTxt}>Sign In</Text>
                  <Text style={{ color: '#fff', fontSize: 18 }}>→</Text>
                </>}
          </TouchableOpacity>
        </View>

        {/* Help Text */}
        <View style={s.helpBox}>
          <Text style={s.helpTxt}>
            Pharmacy riders: use the phone and password from your pharmacy manager.
            Independent riders: register with phone verification, then sign in after admin approval.
          </Text>
        </View>

        {onRegister ? (
          <TouchableOpacity style={s.registerWrap} onPress={onRegister}>
            <Text style={s.registerTxt}>Register as independent rider</Text>
          </TouchableOpacity>
        ) : null}

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#0f172a' },
  scroll:        { flexGrow: 1, paddingHorizontal: 24, paddingTop: 70, paddingBottom: 40, justifyContent: 'center' },
  blob1:         { position: 'absolute', top: -60, right: -60, width: 220, height: 220, borderRadius: 110, backgroundColor: '#10b981', opacity: 0.07 },
  blob2:         { position: 'absolute', bottom: 40, left: -80, width: 200, height: 200, borderRadius: 100, backgroundColor: '#6366f1', opacity: 0.07 },
  brand:         { alignItems: 'center', marginBottom: 40 },
  brandIcon:     { width: 88, height: 88, backgroundColor: '#10b981', borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 16, shadowColor: '#10b981', shadowOpacity: 0.5, shadowRadius: 24, elevation: 10 },
  brandTitle:    { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: 0.5 },
  brandSub:      { fontSize: 15, color: '#64748b', marginTop: 4 },
  brandBadge:    { backgroundColor: '#1e293b', paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, marginTop: 12, borderWidth: 1, borderColor: '#334155' },
  brandBadgeTxt: { fontSize: 12, fontWeight: '700', color: '#10b981', letterSpacing: 1 },
  formCard:      { backgroundColor: '#1e293b', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: '#334155', marginBottom: 16 },
  formTitle:     { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 4 },
  formSub:       { fontSize: 13, color: '#64748b', marginBottom: 24 },
  noticeBox:     { backgroundColor: '#064e3b', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#059669' },
  noticeTxt:     { color: '#a7f3d0', fontSize: 13, lineHeight: 20 },
  errorBox:      { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#450a0a', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#7f1d1d' },
  errorIcon:     { fontSize: 16 },
  errorTxt:      { flex: 1, color: '#fca5a5', fontSize: 13 },
  field:         { marginBottom: 18 },
  label:         { fontSize: 13, fontWeight: '600', color: '#94a3b8', marginBottom: 8 },
  inputRow:      { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0f172a', borderRadius: 14, paddingHorizontal: 16, borderWidth: 1, borderColor: '#334155', height: 54 },
  inputIcon:     { fontSize: 18, marginRight: 10 },
  input:         { flex: 1, color: '#fff', fontSize: 15 },
  btn:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#10b981', borderRadius: 16, paddingVertical: 16, marginTop: 8, shadowColor: '#10b981', shadowOpacity: 0.4, shadowRadius: 12, elevation: 6 },
  btnDim:        { backgroundColor: '#334155', shadowOpacity: 0 },
  btnTxt:        { color: '#fff', fontWeight: '800', fontSize: 16 },
  helpBox:       { backgroundColor: '#1e293b', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#334155' },
  helpTxt:       { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 20 },
  registerWrap:  { marginTop: 20, alignItems: 'center', paddingVertical: 12 },
  registerTxt:   { color: '#38bdf8', fontSize: 15, fontWeight: '700' },
});
