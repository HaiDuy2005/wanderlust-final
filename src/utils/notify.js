import { Alert, Platform, ToastAndroid } from 'react-native';

// Thông báo ngắn (toast) – Android dùng ToastAndroid, iOS dùng Alert
export function notify(message) {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
  else Alert.alert('', message);
}
