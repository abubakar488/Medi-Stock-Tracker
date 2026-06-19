import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { riderAuthAPI } from '../services/api';

/**
 * Android often returns content:// from the picker. React Native FormData + XHR
 * commonly fails before any bytes are sent (shows as "Network Error"). Copy into
 * the app cache as a file:// path so the upload uses the same transport as login.
 */
async function uriForMultipartUpload(uri, suggestedName) {
  if (!uri) return uri;
  const baseDir = FileSystem.cacheDirectory;
  if (!baseDir) return uri;
  const ext =
    suggestedName && suggestedName.includes('.')
      ? suggestedName.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf'
      : 'pdf';
  const dest = `${baseDir}rider_reg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${ext}`;
  // content:// (common on Android) breaks RN networking for multipart; copy to cache.
  if (uri.startsWith('content://')) {
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  }
  // file:// outside Expo cache can still fail multipart on some devices — copy into cache.
  if (Platform.OS === 'android' && uri.startsWith('file://')) {
    const root = baseDir.replace(/\/$/, '');
    const u = uri.replace(/\/$/, '');
    if (!u.startsWith(root)) {
      await FileSystem.copyAsync({ from: uri, to: dest });
      return dest;
    }
  }
  return uri;
}

/** MIME for server validation (matches extension when picker sends octet-stream). */
function docMime(file) {
  const name = file.name || 'document.pdf';
  let type = file.mimeType || '';
  if (!type || type === 'application/octet-stream') {
    const n = name.toLowerCase();
    if (n.endsWith('.pdf')) type = 'application/pdf';
    else if (n.endsWith('.png')) type = 'image/png';
    else if (n.endsWith('.jpg') || n.endsWith('.jpeg')) type = 'image/jpeg';
    else type = 'application/pdf';
  }
  return type;
}

export default function RegisterIndependentScreen({ onBack, onRegistered }) {
  const [step, setStep] = useState(1);
  const [otp, setOtp] = useState('');
  const [otpMethod, setOtpMethod] = useState('email');

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    cnic: '',
    address: '',
    city: '',
    drivingLicenseNumber: '',
    vehicleRegistrationNumber: '',
  });
  const [licenseFile, setLicenseFile] = useState(null);
  const [cnicFile, setCnicFile] = useState(null);
  const [bikeImageFile, setBikeImageFile] = useState(null);
  const [securityFeeFile, setSecurityFeeFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const pickDoc = async (setter) => {
    setError('');
    const res = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    if (!a?.uri) {
      setError('Could not read the selected file.');
      return;
    }
    setter({
      uri: a.uri,
      name: a.name || 'document',
      mimeType: a.mimeType || 'application/octet-stream',
    });
  };

  const sendEmailOtp = async () => {
    setError('');
    setInfo('');
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!licenseFile || !cnicFile) {
      setError('Upload both driving license and CNIC documents.');
      return;
    }
    if (!bikeImageFile || !securityFeeFile) {
      setError('Upload your bike photo and security fee payment screenshot.');
      return;
    }
    if (!form.name.trim() || !form.phone.trim() || !form.cnic.trim()
      || !form.drivingLicenseNumber.trim() || !form.vehicleRegistrationNumber.trim()) {
      setError('Please complete all required fields.');
      return;
    }
    const email = form.email.trim();
    if (otpMethod === 'email' && !email) {
      setError('Email is required for email OTP.');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const licUri = await uriForMultipartUpload(licenseFile.uri, licenseFile.name);
      const cnicUri = await uriForMultipartUpload(cnicFile.uri, cnicFile.name);

      const licenseCertificateBase64 = await FileSystem.readAsStringAsync(licUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const cnicDocumentBase64 = await FileSystem.readAsStringAsync(cnicUri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const bikeUri = await uriForMultipartUpload(bikeImageFile.uri, bikeImageFile.name);
      const secFeeUri = await uriForMultipartUpload(securityFeeFile.uri, securityFeeFile.name);
      const bikeImageBase64 = await FileSystem.readAsStringAsync(bikeUri, { encoding: FileSystem.EncodingType.Base64 });
      const securityFeeBase64 = await FileSystem.readAsStringAsync(secFeeUri, { encoding: FileSystem.EncodingType.Base64 });

      await riderAuthAPI.independentSendRegisterOtp({
        name: form.name.trim(),
        email: email.toLowerCase(),
        otpMethod,
        password: form.password,
        phone: form.phone.trim(),
        cnic: form.cnic.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        drivingLicenseNumber: form.drivingLicenseNumber.trim(),
        vehicleRegistrationNumber: form.vehicleRegistrationNumber.trim(),
        licenseCertificateBase64,
        cnicDocumentBase64,
        licenseMimeType: docMime(licenseFile),
        cnicMimeType: docMime(cnicFile),
        licenseFileName: licenseFile.name || 'license.pdf',
        cnicFileName: cnicFile.name || 'cnic.pdf',
        bikeImageBase64,
        securityFeeBase64,
        bikeImageMimeType: docMime(bikeImageFile),
        securityFeeMimeType: docMime(securityFeeFile),
        bikeImageFileName: bikeImageFile.name || 'bike.jpg',
        securityFeeFileName: securityFeeFile.name || 'security_fee.jpg',
      });
      setStep(2);
      setOtp('');
    } catch (e) {
      const isTimeout = e.code === 'ECONNABORTED' || /timeout/i.test(String(e.message || ''));
      setError(
        isTimeout
          ? 'Request timed out. Check your Wi‑Fi and server URL, then try again.'
          : e.response?.data?.message || e.message || 'Could not send email OTP.'
      );
    } finally {
      setLoading(false);
    }
  };

  const verifyEmailOtp = async () => {
    setError('');
    setInfo('');
    if (!otp.trim()) {
      setError('Enter the code from your email.');
      return;
    }
    setLoading(true);
    try {
      await riderAuthAPI.independentVerifyRegisterOtp({
        phone: form.phone.trim(),
        email: form.email.trim().toLowerCase(),
        otp: otp.trim(),
        otpMethod,
      });
      onRegistered?.();
    } catch (e) {
      const isTimeout = e.code === 'ECONNABORTED' || /timeout/i.test(String(e.message || ''));
      setError(
        isTimeout
          ? 'Request timed out while uploading documents or finishing registration. Try again on a stable connection.'
          : e.response?.data?.message || e.message || 'Verification failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const resendOtp = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await riderAuthAPI.independentResendRegisterOtp({
        phone: form.phone.trim(),
        email: form.email.trim().toLowerCase(),
        otpMethod,
      });
      setInfo(`A new code was sent to your ${otpMethod === 'sms' ? 'phone' : 'email'}.`);
    } catch (e) {
      const isTimeout = e.code === 'ECONNABORTED' || /timeout/i.test(String(e.message || ''));
      setError(
        isTimeout
          ? 'Request timed out. Check your connection and try again.'
          : e.response?.data?.message || e.message || 'Could not resend OTP.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={onBack} style={s.backRow}>
          <Text style={s.backTxt}>← Sign in</Text>
        </TouchableOpacity>

        <Text style={s.title}>Independent rider</Text>
        <Text style={s.sub}>
          {step === 1
            ? 'Enter your details and documents. We will email you a code to confirm your address before your application is sent for admin review.'
            : `Enter the 6-digit code sent to ${otpMethod === 'sms' ? (form.phone.trim() || 'your phone') : (form.email.trim() || 'your email')}.`}
        </Text>

        {info ? (
          <View style={s.infoBox}>
            <Text style={s.infoTxt}>{info}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={s.errorBox}>
            <Text style={s.errorTxt}>{error}</Text>
          </View>
        ) : null}

        {step === 1 && (
          <View style={s.card}>
            <Text style={s.section}>Contact</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <TouchableOpacity
                style={[s.fileBtn, { flex: 1, marginBottom: 0, backgroundColor: otpMethod === 'email' ? '#10b981' : '#0f172a' }]}
                onPress={() => setOtpMethod('email')}
              >
                <Text style={s.fileBtnTxt}>Email OTP</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.fileBtn, { flex: 1, marginBottom: 0, backgroundColor: otpMethod === 'sms' ? '#6366f1' : '#0f172a' }]}
                onPress={() => setOtpMethod('sms')}
              >
                <Text style={s.fileBtnTxt}>SMS OTP</Text>
              </TouchableOpacity>
            </View>
            {otpMethod === 'email' && (
              <Field label="Email *" value={form.email} onChange={v => setForm(f => ({ ...f, email: v }))} keyboardType="email-address" />
            )}
            <Field label="Phone * (for your rider profile & login)" value={form.phone} onChange={v => setForm(f => ({ ...f, phone: v }))} keyboardType="phone-pad" />

            <Text style={s.section}>Account</Text>
            <Field label="Full name *" value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} />
            <Field label="Password *" value={form.password} onChange={v => setForm(f => ({ ...f, password: v }))} secure />
            <Field label="Confirm password *" value={form.confirmPassword} onChange={v => setForm(f => ({ ...f, confirmPassword: v }))} secure />

            <Text style={s.section}>Legal & vehicle</Text>
            <Field label="CNIC *" value={form.cnic} onChange={v => setForm(f => ({ ...f, cnic: v }))} />
            <Field label="Address" value={form.address} onChange={v => setForm(f => ({ ...f, address: v }))} />
            <Field label="City" value={form.city} onChange={v => setForm(f => ({ ...f, city: v }))} />
            <Field label="Driving license number *" value={form.drivingLicenseNumber} onChange={v => setForm(f => ({ ...f, drivingLicenseNumber: v }))} />
            <Field label="Vehicle registration number *" value={form.vehicleRegistrationNumber} onChange={v => setForm(f => ({ ...f, vehicleRegistrationNumber: v }))} />

            <Text style={s.section}>Documents (JPEG, PNG, or PDF)</Text>
            <TouchableOpacity style={s.fileBtn} onPress={() => pickDoc(setLicenseFile)}>
              <Text style={s.fileBtnTxt}>{licenseFile ? `License: ${licenseFile.name}` : 'Upload driving license'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.fileBtn} onPress={() => pickDoc(setCnicFile)}>
              <Text style={s.fileBtnTxt}>{cnicFile ? `CNIC: ${cnicFile.name}` : 'Upload CNIC document'}</Text>
            </TouchableOpacity>

            {/* Bike Image */}
            <Text style={s.section}>Vehicle & Security Fee</Text>
            <TouchableOpacity style={s.fileBtn} onPress={() => pickDoc(setBikeImageFile)}>
              <Text style={s.fileBtnTxt}>
                {bikeImageFile ? `✓ Bike photo: ${bikeImageFile.name}` : '📷 Upload bike/motorcycle photo *'}
              </Text>
            </TouchableOpacity>

            {/* Security Fee Info Box */}
            <View style={s.jazzcashBox}>
              <Text style={s.jazzcashTitle}>💳 Rs.5000 Security Fee Payment Details</Text>
              <Text style={s.jazzcashSub}>Send security fee to this JazzCash account, then upload the payment screenshot below:</Text>
              <View style={s.jazzcashRow}>
                <Text style={s.jazzcashLabel}>JazzCash Number:</Text>
                <Text style={s.jazzcashValue}>+92 032 9441 0312</Text>
              </View>
              <View style={s.jazzcashRow}>
                <Text style={s.jazzcashLabel}>Account Title:</Text>
                <Text style={s.jazzcashValue}>Muhammad Abubakar Yousaf</Text>
              </View>
            </View>
            <TouchableOpacity style={s.fileBtn} onPress={() => pickDoc(setSecurityFeeFile)}>
              <Text style={s.fileBtnTxt}>
                {securityFeeFile ? `✓ Screenshot: ${securityFeeFile.name}` : '📸 Upload security fee screenshot *'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={[s.btn, loading && s.btnDim]} onPress={sendEmailOtp} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>Send code</Text>}
            </TouchableOpacity>
          </View>
        )}

        {step === 2 && (
          <View style={s.card}>
            <Text style={s.label}>{otpMethod === 'sms' ? 'SMS verification code' : 'Email verification code'}</Text>
            <TextInput
              style={s.input}
              placeholder="6-digit code"
              placeholderTextColor="#475569"
              keyboardType="number-pad"
              value={otp}
              onChangeText={setOtp}
            />
            <TouchableOpacity style={[s.btn, loading && s.btnDim]} onPress={verifyEmailOtp} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnTxt}>Verify & submit application</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={resendOtp} style={s.linkBtn} disabled={loading}>
              <Text style={s.linkTxt}>Resend code</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setStep(1); setOtp(''); }} style={s.linkBtn}>
              <Text style={s.linkTxt}>Edit registration details</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, value, onChange, secure, keyboardType }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        style={s.input}
        value={value}
        onChangeText={onChange}
        secureTextEntry={!!secure}
        keyboardType={keyboardType}
        placeholderTextColor="#475569"
        autoCapitalize="none"
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen:     { flex: 1, backgroundColor: '#0f172a' },
  scroll:     { padding: 24, paddingTop: 48, paddingBottom: 40 },
  backRow:    { marginBottom: 16 },
  backTxt:    { color: '#94a3b8', fontSize: 15 },
  title:      { fontSize: 26, fontWeight: '800', color: '#fff', marginBottom: 8 },
  sub:        { fontSize: 14, color: '#64748b', marginBottom: 20, lineHeight: 20 },
  card:       { backgroundColor: '#1e293b', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#334155' },
  section:    { fontSize: 15, fontWeight: '700', color: '#10b981', marginTop: 8, marginBottom: 12 },
  label:      { fontSize: 13, fontWeight: '600', color: '#94a3b8', marginBottom: 8 },
  input:      { backgroundColor: '#0f172a', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, color: '#fff', fontSize: 15, borderWidth: 1, borderColor: '#334155' },
  infoBox:    { backgroundColor: '#064e3b', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#059669' },
  infoTxt:    { color: '#a7f3d0', fontSize: 13 },
  errorBox:   { backgroundColor: '#450a0a', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#7f1d1d' },
  errorTxt:   { color: '#fca5a5', fontSize: 13 },
  btn:        { backgroundColor: '#10b981', borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  btnDim:     { backgroundColor: '#334155' },
  btnTxt:     { color: '#fff', fontWeight: '800', fontSize: 16 },
  fileBtn:    { backgroundColor: '#0f172a', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#334155' },
  fileBtnTxt: { color: '#e2e8f0', fontSize: 14 },
  linkBtn:    { marginTop: 16, alignItems: 'center' },
  linkTxt:    { color: '#38bdf8', fontSize: 14 },
  jazzcashBox: { backgroundColor: '#0c1a0e', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#10b981' },
  jazzcashTitle: { color: '#10b981', fontWeight: '800', fontSize: 14, marginBottom: 8 },
  jazzcashSub: { color: '#94a3b8', fontSize: 12, marginBottom: 10, lineHeight: 18 },
  jazzcashRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  jazzcashLabel: { color: '#64748b', fontSize: 13 },
  jazzcashValue: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
