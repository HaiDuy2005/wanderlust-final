import { Platform } from 'react-native';

// Design tokens lấy từ bản thiết kế Figma "Travel Journal App"
export const colors = {
  primary: '#1B4332', // Forest Green
  primaryLight: '#2D6A4F',
  sage: '#D8E8DF', // Sage Green
  bg: '#F8F7F2', // Ivory
  surface: '#FFFFFF',
  accent: '#E9A15B', // Warm Orange
  text: '#202724', // Charcoal
  textMuted: '#737D77',
  border: '#E5E7EB',
  error: '#DC2626',
  success: '#16A34A',
  overlay: 'rgba(0,0,0,0.35)',
};

export const fonts = {
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }),
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 };

export const shadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  android: { elevation: 2 },
  default: {},
});

export const CATEGORIES = [
  { key: 'all', label: 'Tất cả' },
  { key: 'bien', label: 'Biển' },
  { key: 'nui', label: 'Núi' },
  { key: 'thanhpho', label: 'Thành phố' },
  { key: 'thiennhien', label: 'Thiên nhiên' },
  { key: 'vanhoa', label: 'Văn hóa' },
];
