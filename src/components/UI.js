import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, fonts } from '../theme';
import { imageSource } from '../assets';

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, badge, accessibilityLabel, style }) {
  const isPrimary = variant === 'primary';
  const isOutline = variant === 'outline';
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      activeOpacity={0.85}
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        s.btn,
        isPrimary && { backgroundColor: colors.primary },
        variant === 'accent' && { backgroundColor: colors.accent },
        isOutline && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.primary },
        variant === 'soft' && { backgroundColor: colors.sage },
        (disabled || loading) && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? '#fff' : colors.primary} />
      ) : (
        <View style={s.row}>
          {icon ? <Ionicons name={icon} size={18} color={isPrimary ? '#fff' : colors.primary} style={{ marginRight: 8 }} /> : null}
          <Text style={[s.btnText, { color: isPrimary ? '#fff' : variant === 'accent' ? colors.text : colors.primary }]}>{title}</Text>
          {badge > 0 ? <Text style={s.btnBadge}>{badge}</Text> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

export function Field({ label, error, secure, multiline, style, inputStyle, right, ...props }) {
  const [hidden, setHidden] = useState(!!secure);
  return (
    <View style={[{ marginBottom: 16 }, style]}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={[s.inputWrap, multiline && { alignItems: 'flex-start' }, error && { borderColor: colors.error }]}>
        <TextInput
          placeholderTextColor={colors.textMuted}
          secureTextEntry={hidden}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[s.input, multiline && { minHeight: 120, paddingTop: 12 }, inputStyle]}
          {...props}
        />
        {secure ? (
          <TouchableOpacity onPress={() => setHidden((h) => !h)} hitSlop={10}>
            <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
          </TouchableOpacity>
        ) : (
          right
        )}
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

export function StarRating({ value = 0, onChange, size = 18 }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const star = (
          <Ionicons name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? colors.accent : colors.border} style={{ marginRight: 2 }} />
        );
        return onChange ? (
          <TouchableOpacity key={n} onPress={() => onChange(n)} hitSlop={6} style={{ padding: 2 }}>
            {star}
          </TouchableOpacity>
        ) : (
          <View key={n}>{star}</View>
        );
      })}
    </View>
  );
}

export function Avatar({ name = '?', uri, size = 40 }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  if (uri) return <Image source={imageSource(uri)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.sage }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.primary, fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function EmptyState({ icon = 'compass-outline', title, text, action }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>
      {title ? <Text style={s.emptyTitle}>{title}</Text> : null}
      <Text style={s.emptyText}>{text}</Text>
      {action}
    </View>
  );
}

export function Loading({ text }) {
  return (
    <View style={[s.empty, { flex: 1 }]}>
      <ActivityIndicator size="large" color={colors.primary} />
      {text ? <Text style={[s.emptyText, { marginTop: 12 }]}>{text}</Text> : null}
    </View>
  );
}

export function Chip({ label, active, onPress, icon }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[s.chip, active && { backgroundColor: colors.primary, borderColor: colors.primary }]}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? '#fff' : colors.textMuted} style={{ marginRight: 4 }} /> : null}
      <Text style={[s.chipText, active && { color: '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function SectionTitle({ children, right }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
      <Text style={s.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  btn: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  btnBadge: { marginLeft: 8, minWidth: 20, paddingHorizontal: 5, paddingVertical: 2, borderRadius: radius.full, overflow: 'hidden', backgroundColor: colors.error, color: '#fff', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
  },
  input: { flex: 1, minHeight: 48, fontSize: 15, color: colors.text },
  error: { color: colors.error, fontSize: 12, marginTop: 4 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 6, fontFamily: fonts.serif, textAlign: 'center' },
  emptyText: { fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 21, marginBottom: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 8,
  },
  chipText: { fontSize: 13, color: colors.text, fontWeight: '500' },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: colors.text, fontFamily: fonts.serif },
});
