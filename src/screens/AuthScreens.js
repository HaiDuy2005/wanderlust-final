import React, { useState } from 'react';
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '../theme';
import { Button, Field } from '../components/UI';
import { useAuth } from '../context/AuthContext';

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

export function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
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
          {errors.form ? <Text style={s.formError}>{errors.form}</Text> : null}
          <Button title="Đăng nhập" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
          <View style={s.switchRow}>
            <Text style={s.sub}>Chưa có tài khoản? </Text>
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
            <Text style={s.sub}>Đã có tài khoản? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={s.link}>Đăng nhập</Text>
            </TouchableOpacity>
          </View>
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
  link: { color: colors.primary, fontWeight: '700', fontSize: 14, marginTop: 4 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 24, alignItems: 'center' },
  formError: { color: colors.error, fontSize: 13, marginBottom: 12, textAlign: 'center' },
});
