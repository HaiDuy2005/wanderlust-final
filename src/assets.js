// Ảnh mẫu đóng gói sẵn trong app (dùng cho dữ liệu seed, chạy được khi offline).
// Trong database, ảnh mẫu được lưu dạng "asset:<tên>", ảnh người dùng chọn lưu dạng "file://...".
export const ASSETS = {
  hagiang: require('../assets/images/ha-giang.jpg'),
  dalat_mist: require('../assets/images/da-lat-mist.jpg'),
  dalat_city: require('../assets/images/da-lat-city.jpg'),
  dalat_golden: require('../assets/images/da-lat-golden.jpg'),
  journal: require('../assets/images/journal.jpg'),
};

export function imageSource(uri) {
  if (!uri) return null;
  if (uri.startsWith('asset:')) return ASSETS[uri.slice(6)] ?? null;
  return { uri };
}
