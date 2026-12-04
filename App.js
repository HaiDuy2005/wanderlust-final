import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import { colors, fonts } from './src/theme';

function Splash({ error }) {
  return (
    <View style={s.splash}>
      <View style={s.logo}>
        <Ionicons name="navigate" size={44} color="#fff" />
      </View>
      <Text style={s.brand}>Wanderlust</Text>
      <Text style={s.tag}>Mỗi chuyến đi, một câu chuyện.</Text>
      {error ? <Text style={s.err}>{error}</Text> : <ActivityIndicator color="#fff" style={{ marginTop: 32 }} />}
    </View>
  );
}

function Root() {
  const { ready, dbError } = useAuth();
  if (!ready || dbError) return <Splash error={dbError} />;
  return <AppNavigator />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AuthProvider>
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', padding: 24 },
  logo: { width: 88, height: 88, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 36, fontFamily: fonts.serif, fontWeight: '700', color: '#fff', marginTop: 16 },
  tag: { fontSize: 14, color: 'rgba(255,255,255,0.75)', marginTop: 6 },
  err: { color: '#FCA5A5', marginTop: 24, textAlign: 'center' },
});
