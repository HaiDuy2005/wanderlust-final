import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '../theme';
import { Button, Field } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { isConfigured } from '../config';
import { listRecoveryEmailHints } from '../db/userRepo';
import { NetworkError, sendRecoveryCode, updateRecoveredPassword, verifyRecoveryCode, verifyRecoveryLink } from '../sync/supabase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Brand() {
  return (
    <View style={{ alignItems: 'center', marginVertical: 28 }}>
      <View style={s.logo}>
        <Ionicons name="navigate" size={30} color="#fff" />
      </View>
      <Text style={s.brand}>Wanderlust</Text>
      <Text style={s.tag}>Mỗi chuyến đi, một câu chuyện.</Text>
    </View>
  );
}

export function LoginScreen({ navigation, route }) {
  const { login } = useAuth();
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const e = {};
    if (!EMAIL_RE.test(email.trim())) e.email = 'Email không hợp lệ.';
    if (!password) e.password = 'Vui lòng nhập mật khẩu.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setErrors({ form: err.message });
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <Brand />
          <Text style={s.h1}>Chào mừng trở lại</Text>
          <Text style={s.sub}>Đăng nhập để tiếp tục hành trình của bạn.</Text>
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="ban@email.com" keyboardType="email-address" autoCapitalize="none" error={errors.email} />
          <Field label="Mật khẩu" value={password} onChangeText={setPassword} placeholder="Nhập mật khẩu" secure error={errors.password} />
          <TouchableOpacity accessibilityRole="button" style={s.recoveryLink} onPress={() => navigation.navigate('RecoverAccount', { email })}>
            <Text style={s.link}>Quên tài khoản?</Text>
          </TouchableOpacity>
          {errors.form ? <Text style={s.formError}>{errors.form}</Text> : null}
          <Button title="Đăng nhập" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
          <View style={s.switchRow}>
            <Text style={s.switchHint}>Chưa có tài khoản?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={s.link}>Đăng ký</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const e = {};
    if (name.trim().length < 2) e.name = 'Vui lòng nhập họ tên.';
    if (!EMAIL_RE.test(email.trim())) e.email = 'Email không hợp lệ.';
    if (password.length < 6) e.password = 'Mật khẩu tối thiểu 6 ký tự.';
    if (confirm !== password) e.confirm = 'Mật khẩu nhập lại không khớp.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      await register(name, email, password);
    } catch (err) {
      setErrors({ form: err.message });
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <Brand />
          <Text style={s.h1}>Tạo tài khoản</Text>
          <Text style={s.sub}>Bắt đầu ghi lại những chuyến đi của bạn.</Text>
          <Field label="Họ và tên" value={name} onChangeText={setName} placeholder="Nguyễn Văn A" error={errors.name} />
          <Field label="Email" value={email} onChangeText={setEmail} placeholder="ban@email.com" keyboardType="email-address" autoCapitalize="none" error={errors.email} />
          <Field label="Mật khẩu" value={password} onChangeText={setPassword} placeholder="Tối thiểu 6 ký tự" secure error={errors.password} />
          <Field label="Nhập lại mật khẩu" value={confirm} onChangeText={setConfirm} placeholder="Nhập lại mật khẩu" secure error={errors.confirm} />
          {errors.form ? <Text style={s.formError}>{errors.form}</Text> : null}
          <Button title="Đăng ký" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
          <View style={s.switchRow}>
            <Text style={s.switchHint}>Đã có tài khoản?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={s.link}>Đăng nhập</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const recoveryTitles = {
  email: 'Khôi phục tài khoản',
  code: 'Nhập mã xác minh',
  password: 'Đặt mật khẩu mới',
  done: 'Đã đổi mật khẩu',
};

function recoveryError(error, fallback) {
  if (error instanceof NetworkError) return error.message;
  if (error.status === 429) return 'Thao tác quá nhanh. Vui lòng thử lại sau ít phút.';
  return fallback;
}

function sendRecoveryError(error) {
  if (error.code === 'email_address_not_authorized') {
    return 'Dịch vụ gửi thư hiện chỉ hỗ trợ thành viên nhóm Supabase. Hãy liên hệ quản trị viên Wanderlust.';
  }
  if (error.code === 'email_address_invalid') {
    return 'Supabase không chấp nhận địa chỉ email này. Hãy kiểm tra lại email đăng ký.';
  }
  if (error.code === 'captcha_failed') {
    return 'Supabase yêu cầu xác minh CAPTCHA khi gửi email. Hãy liên hệ quản trị viên Wanderlust.';
  }
  const status = Number.isInteger(error.status) && error.status > 0 ? `HTTP ${error.status}` : '';
  const code = typeof error.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(error.code) ? error.code : '';
  const details = [status, code].filter(Boolean).join(' · ');
  const reference = details ? ` (${details})` : '';
  if (error.status >= 500) {
    return `Máy chủ gặp lỗi khi gửi email${reference}. Hãy liên hệ quản trị viên Wanderlust.`;
  }
  return recoveryError(error, `Chưa gửi được email${reference}. Vui lòng thử lại sau.`);
}

export function RecoverAccountScreen({ navigation, route }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [emailHints, setEmailHints] = useState([]);
  const [code, setCode] = useState('');
  const [link, setLink] = useState('');
  const [useLink, setUseLink] = useState(true);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const recoveryToken = useRef(null);

  useEffect(() => {
    let active = true;
    listRecoveryEmailHints().then((hints) => {
      if (active) setEmailHints(hints);
    }).catch(() => {
      // Vẫn có thể nhập email khi dữ liệu trên máy không đọc được.
    });
    return () => { active = false; };
  }, []);

  const sendEmail = async () => {
    const address = email.trim().toLowerCase();
    if (!EMAIL_RE.test(address)) return setErrors({ email: 'Email không hợp lệ.' });
    if (!isConfigured()) return setErrors({ form: 'Chưa cấu hình Supabase cho ứng dụng.' });
    setBusy(true);
    setErrors({});
    try {
      await sendRecoveryCode(address);
      setEmail(address);
      setCode('');
      setLink('');
      setResent(step === 'code');
      setStep('code');
    } catch (error) {
      setErrors({ form: sendRecoveryError(error) });
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async () => {
    if (useLink && !link.trim()) return setErrors({ verification: 'Hãy dán liên kết từ email.' });
    if (!useLink && !/^\d{6,10}$/.test(code)) {
      return setErrors({ verification: 'Hãy nhập đầy đủ mã trong email.' });
    }
    setBusy(true);
    setErrors({});
    try {
      if (useLink) {
        const verified = await verifyRecoveryLink(link);
        recoveryToken.current = verified.accessToken;
        setEmail(verified.email);
      } else {
        recoveryToken.current = await verifyRecoveryCode(email, code);
      }
      setCode('');
      setLink('');
      setStep('password');
    } catch (error) {
      const fallback = useLink
        ? 'Liên kết không hợp lệ, đã dùng hoặc hết hạn. Hãy yêu cầu email mới.'
        : 'Mã không đúng hoặc đã hết hạn. Hãy yêu cầu email mới.';
      const message = error.code === 'invalid_recovery_link' ? error.message : recoveryError(error, fallback);
      setErrors({ verification: message });
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    const validation = {};
    if (password.length < 6) validation.password = 'Mật khẩu tối thiểu 6 ký tự.';
    if (confirm !== password) validation.confirm = 'Mật khẩu nhập lại không khớp.';
    setErrors(validation);
    if (Object.keys(validation).length) return;
    setBusy(true);
    try {
      await updateRecoveredPassword(recoveryToken.current, password);
      recoveryToken.current = null;
      setPassword('');
      setConfirm('');
      setStep('done');
    } catch (error) {
      if (error.status === 401 || error.code === 'session_expired' || error.code === 'session_not_found') {
        recoveryToken.current = null;
        setPassword('');
        setConfirm('');
        setStep('code');
        setErrors({ form: 'Phiên xác minh đã hết hạn. Hãy yêu cầu email mới.' });
      } else if (error.code === 'same_password') {
        setErrors({ password: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
      } else if (error.code === 'weak_password') {
        setErrors({ password: 'Mật khẩu chưa đủ mạnh. Hãy dùng mật khẩu dài hơn và thêm ký tự khác loại.' });
      } else {
        setErrors({ form: recoveryError(error, 'Chưa đổi được mật khẩu. Vui lòng thử lại.') });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <Brand />
          <Text accessibilityRole="header" style={s.h1}>{step === 'code' && useLink ? 'Dán liên kết khôi phục' : recoveryTitles[step]}</Text>
          {step === 'email' && (
            <>
              <Text style={s.sub}>Nhập email bạn dùng để đăng ký Wanderlust.</Text>
              <Field label="Email đăng ký" value={email} onChangeText={setEmail} placeholder="ban@email.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" editable={!busy} error={errors.email} />
              {emailHints.length > 0 && <Text style={s.recoveryHint}>Gợi ý email trên thiết bị này: {emailHints.join(', ')}</Text>}
              <Text style={s.recoveryHint}>Nếu quên địa chỉ, hãy tìm thư từ Wanderlust trong các hộp thư bạn thường dùng.</Text>
            </>
          )}
          {step === 'code' && (
            <>
              <Text accessibilityLiveRegion="polite" style={s.sub}>
                {resent ? 'Đã yêu cầu gửi lại email. Hãy dùng thư mới nhất.' : `Nếu ${email} đã đăng ký, bạn sẽ nhận được email khôi phục. Hãy kiểm tra cả thư rác.`}
              </Text>
              {useLink ? (
                <>
                  <Text style={s.recoveryHint}>Trong email, nhấn giữ nút đặt lại mật khẩu, chọn Sao chép liên kết, rồi dán vào ô bên dưới.</Text>
                  <Field label="Liên kết trong email" value={link} onChangeText={setLink} keyboardType="url" autoCapitalize="none" autoCorrect={false} editable={!busy} error={errors.verification} />
                </>
              ) : (
                <Field label="Mã xác minh" value={code} onChangeText={(value) => setCode(value.replace(/\D/g, ''))} keyboardType="number-pad" autoComplete="one-time-code" maxLength={10} editable={!busy} error={errors.verification} />
              )}
            </>
          )}
          {step === 'password' && (
            <>
              <Text style={s.sub}>Tạo mật khẩu mới để đăng nhập lại Wanderlust.</Text>
              <Field label="Mật khẩu mới" value={password} onChangeText={setPassword} autoComplete="new-password" secure editable={!busy} error={errors.password} />
              <Field label="Nhập lại mật khẩu mới" value={confirm} onChangeText={setConfirm} autoComplete="new-password" secure editable={!busy} error={errors.confirm} />
            </>
          )}
          {step === 'done' && <Text style={s.sub}>Bạn có thể đăng nhập bằng email {email} và mật khẩu mới.</Text>}
          {errors.form ? <Text accessibilityLiveRegion="polite" style={s.formError}>{errors.form}</Text> : null}
          {step === 'email' && <Button title="Gửi email khôi phục" onPress={sendEmail} loading={busy} />}
          {step === 'code' && (
            <>
              <Button title="Xác minh" onPress={verifyEmail} loading={busy} />
              <View style={[s.switchRow, s.recoveryActions]}>
                <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={sendEmail}>
                  <Text style={s.link}>Gửi lại email</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => { setErrors({}); setStep('email'); }}>
                  <Text style={s.link}>Đổi email</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity accessibilityRole="button" disabled={busy} style={s.switchRow} onPress={() => {
                setErrors({});
                setCode('');
                setLink('');
                setUseLink(!useLink);
              }}>
                <Text style={s.link}>{useLink ? 'Nhập mã xác minh' : 'Dán liên kết khôi phục'}</Text>
              </TouchableOpacity>
            </>
          )}
          {step === 'password' && <Button title="Lưu mật khẩu mới" onPress={savePassword} loading={busy} />}
          {step === 'done' ? (
            <Button title="Về đăng nhập" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Login', params: { email } }] })} />
          ) : (
            <Button title="Về đăng nhập" variant="outline" onPress={() => navigation.goBack()} disabled={busy} style={s.backButton} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 24, paddingBottom: 48 },
  logo: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 30, fontFamily: fonts.serif, fontWeight: '700', color: colors.primary, marginTop: 12 },
  tag: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  h1: { fontSize: 26, fontFamily: fonts.serif, fontWeight: '700', color: colors.text },
  sub: { fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: 20 },
  switchHint: { fontSize: 14, color: colors.textMuted },
  link: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 24, alignItems: 'center', columnGap: 5 },
  recoveryLink: { alignSelf: 'flex-end', paddingVertical: 8, marginBottom: 4 },
  recoveryHint: { fontSize: 13, color: colors.textMuted, marginBottom: 12 },
  recoveryActions: { columnGap: 24 },
  backButton: { marginTop: 20 },
  formError: { color: colors.error, fontSize: 13, marginBottom: 12, textAlign: 'center' },
});
