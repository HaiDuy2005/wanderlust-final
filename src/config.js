// ====== CẤU HÌNH SUPABASE ======
// Lấy 2 giá trị này ở Supabase: Project Settings -> API
//   - Project URL            (dạng https://abcdxyz.supabase.co)
//   - anon key / publishable key (khóa công khai, an toàn để đặt trong app)
// Xem hướng dẫn chi tiết trong README.md (mục "Đồng bộ nhiều máy").
export const SUPABASE_URL = 'https://mlhoyzcepqeeuxoqwhku.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_5UDI_iw63hgqVixwP3UNsw_8sKINPxU';

// Tên bucket lưu ảnh (tạo bởi supabase/setup.sql)
export const BUCKET = 'photos';

// Chu kỳ tự đồng bộ khi app đang mở (mili giây)
export const SYNC_INTERVAL = 30000;

export const isConfigured = () => !SUPABASE_URL.includes('YOUR-PROJECT-ID') && !SUPABASE_KEY.startsWith('YOUR-');