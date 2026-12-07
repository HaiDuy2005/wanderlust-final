import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system/legacy';

export const MAX_IMAGES = 10;
const MAX_WIDTH = 1080; // thu nhỏ về tối đa 1080px chiều rộng
const QUALITY = 0.7; // nén JPEG 70%

// ---------- expo-image-picker: chọn nhiều ảnh ----------
export async function pickImages(limit) {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { denied: true, assets: [] };

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 1, // giữ ảnh gốc, nén ở bước sau bằng ImageManipulator
    exif: false,
  });
  if (result.canceled) return { denied: false, assets: [] };
  return { denied: false, assets: result.assets };
}

export async function pickProfileImage() {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  return result.canceled ? null : result.assets[0];
}

export async function takePhoto() {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { denied: true, assets: [] };
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled) return { denied: false, assets: [] };
  return { denied: false, assets: result.assets };
}

// ---------- expo-image-manipulator: nén ảnh ----------
async function fileSize(uri) {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists ? info.size : null;
  } catch {
    return null;
  }
}

// Trả về { uri, originalSize, compressedSize, width, height }
export async function compressImage(asset) {
  const originalSize = asset.fileSize ?? (await fileSize(asset.uri));
  const actions = asset.width && asset.width > MAX_WIDTH ? [{ resize: { width: MAX_WIDTH } }] : [];
  const out = await ImageManipulator.manipulateAsync(asset.uri, actions, {
    compress: QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  const compressedSize = await fileSize(out.uri);
  return { uri: out.uri, originalSize, compressedSize, width: out.width, height: out.height };
}

// Ảnh trong cache có thể bị hệ điều hành xoá -> chép sang thư mục tài liệu của app để lưu lâu dài
export async function persistImage(uri) {
  const dir = FileSystem.documentDirectory + 'photos/';
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const dest = `${dir}${Date.now()}_${Math.floor(Math.random() * 100000)}.jpg`;
  await FileSystem.copyAsync({ from: uri, to: dest });
  return dest;
}

// ---------- expo-location: lấy tọa độ GPS ----------
// status: 'ok' | 'denied' | 'disabled' | 'error'
export async function getCurrentPlace({ includeAddress = true } = {}) {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return { status: 'denied' };

    const enabled = await Location.hasServicesEnabledAsync();
    if (!enabled) return { status: 'disabled' };

    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { latitude, longitude } = pos.coords;

    if (!includeAddress) return { status: 'ok', latitude, longitude };

    let address = '';
    try {
      const [g] = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (g) {
        address = [g.name, g.street, g.district, g.subregion, g.region].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
      }
    } catch {
      // reverse geocode có thể lỗi khi không có mạng: bỏ qua, vẫn có toạ độ
    }
    return { status: 'ok', latitude, longitude, address, accuracy: pos.coords.accuracy };
  } catch (e) {
    return { status: 'error', message: e?.message };
  }
}
