# Wanderlust – Travel Journey & Photo Journal

Đề tài 05: Mạng xã hội và nhật ký hành trình du lịch (nhóm CTRL SHIFT N).
Ứng dụng React Native + Expo, cơ sở dữ liệu **SQLite** (`expo-sqlite`), giao diện theo thiết kế Figma (xanh rừng `#1B4332`, nền ngà `#F8F7F2`, cam `#E9A15B`).

## 1. Cách chạy trên VS Code

Yêu cầu: Node.js 18+ (khuyên dùng 20/22), ứng dụng **Expo Go** trên điện thoại (cập nhật bản mới nhất, hỗ trợ SDK 54). Điện thoại và máy tính dùng chung Wi-Fi.

```powershell
cd D:\wanderlust
npm install
npx expo install --fix     # tự chỉnh phiên bản các thư viện khớp với Expo SDK
npx expo start
```

Quét mã QR bằng Expo Go (Android) hoặc app Camera (iPhone). Nếu lỗi bundler/cache: `npx expo start -c`.
Nếu Wi-Fi chặn kết nối: `npx expo start --tunnel`.

Lần đầu mở app, bấm **Đăng ký** để tạo tài khoản Supabase. Hồ sơ được lưu đệm trong SQLite trên máy. App có sẵn 6 bài viết mẫu (Hà Giang, Đà Lạt, Hội An, Phú Quốc, Cần Thơ, Đà Nẵng).

## 2. Đối chiếu yêu cầu đề tài

| Yêu cầu | Cách thực hiện | File |
|---|---|---|
| Bảng tin đa phương tiện tối ưu bằng **FlatList** | FlatList phân trang (`onEndReached`, LIMIT/OFFSET SQLite), `React.memo` cho thẻ bài, `initialNumToRender`, `windowSize`, `removeClippedSubviews`, `keyExtractor`, kéo để làm mới, carousel ảnh là FlatList ngang | `screens/HomeScreen.js`, `components/PostCard.js` |
| Tạo bài viết kèm hình ảnh và đánh giá | Form tiêu đề, nhật ký, điểm đến, loại hình, nhiều ảnh, chấm 1–5 sao, ngày đi, kiểm tra dữ liệu | `screens/CreatePostScreen.js` |
| Lưu bài yêu thích vào **SQLite** | Bảng `saved_posts` chỉ nằm trong SQLite trên máy; màn "Bộ sưu tập" đọc trực tiếp từ SQLite nên xem được khi offline | `db/database.js`, `db/postRepo.js`, `screens/SavedScreen.js` |
| Tìm kiếm điểm đến | Tìm không phân biệt dấu ("da lat" → "Đà Lạt"), lọc theo loại hình, lịch sử tìm kiếm, bài viết liên quan | `screens/ExploreScreen.js`, `utils/format.js` |
| **expo-location**: tự động lấy toạ độ GPS | Tự lấy khi mở màn Tạo bài + nút "Lấy vị trí hiện tại"; hiển thị vĩ độ/kinh độ, địa chỉ (reverse geocode), bản đồ; xử lý các trạng thái: đang xác định, từ chối quyền, GPS tắt | `utils/media.js` (`getCurrentPlace`) |
| **expo-image-picker**: chọn bộ sưu tập ảnh | Chọn nhiều ảnh (tối đa 10) hoặc chụp bằng camera, xem trước, xoá từng ảnh, xử lý từ chối quyền | `utils/media.js` (`pickImages`) |
| Nén ảnh | `expo-image-manipulator`: thu nhỏ ≤ 1080px, JPEG 70%; hiển thị dung lượng gốc → sau nén | `utils/media.js` (`compressImage`) |
| Bản đồ hành trình | Ghim theo toạ độ bài viết, thẻ chi tiết khi chạm ghim, nút vị trí hiện tại, chuyển Bản đồ/Danh sách, bản đồ cá nhân | `screens/MapScreen.js` |

## 3. Đồng bộ nhiều máy (Supabase) + SQLite

Mọi iPhone đăng nhập cùng hệ thống sẽ thấy chung bài viết, ảnh, vị trí, bình luận và lượt thích.

- **Supabase** (máy chủ trên Internet): đăng ký/đăng nhập, lưu bài viết, lưu ảnh.
- **SQLite** (trên máy): bộ nhớ đệm offline + nơi lưu bài yêu thích. Mọi màn hình chỉ đọc từ SQLite nên app mở nhanh và xem được khi mất mạng.
- Khi đăng bài: lưu vào SQLite ngay -> tải ảnh và bài lên Supabase. Nếu đang offline, bài vẫn lưu trên máy và tự đẩy lên khi có mạng.
- Tự đồng bộ: khi mở app, khi quay lại app, mỗi 30 giây, và khi kéo để làm mới ở Trang chủ.

### Cài đặt Supabase (làm một lần, ~5 phút)

1. Vào https://supabase.com, đăng ký và bấm **New project** (đặt tên bất kỳ, đặt mật khẩu database, chọn region gần nhất, ví dụ Singapore). Đợi project tạo xong.
2. Vào **SQL Editor** → **New query**, dán nội dung `supabase/setup.sql` và bấm **Run**. Sau đó chạy `supabase/friends.sql` để bật kết bạn và `supabase/comment_interactions.sql` để đồng bộ lượt thả tim và trả lời bình luận. Với dự án đang hoạt động, chỉ chạy tệp bổ sung cho tính năng còn thiếu.
3. Vào **Authentication** -> **Sign In / Providers** -> **Email** -> **tắt "Confirm email"** rồi Save. (Nếu để bật, người dùng phải bấm link trong email mới đăng nhập được.)
4. Vào **Project Settings** -> **API** (hoặc nút **Connect**). Copy **Project URL** và **anon key** (hoặc **publishable key**).
5. Mở `src/config.js`, dán vào:
   ```js
   export const SUPABASE_URL = 'https://xxxxxxxx.supabase.co';
   export const SUPABASE_KEY = 'khóa-anon-hoặc-publishable';
   ```
6. Chạy lại app: `npx expo start --tunnel -c`, đăng ký tài khoản. Trên iPhone thứ hai quét cùng mã QR, đăng nhập tài khoản khác là thấy bài của máy thứ nhất.

Khóa anon/publishable là khóa công khai, được bảo vệ bởi các policy RLS trong `setup.sql`, nên đặt trong app là bình thường. **Không** dùng khóa `service_role`.

Nếu dùng Supabase đã thiết lập từ trước khi có tính năng ảnh bìa, chạy `alter table public.profiles add column if not exists cover_url text;` trong **SQL Editor**.

Để kiểm tra kết bạn, dùng hai tài khoản. Từ **Cá nhân → Bạn bè**, tìm tài khoản kia theo tên và gửi lời mời. Đăng nhập tài khoản nhận, kéo xuống để làm mới nếu đang mở màn hình **Bạn bè**, rồi bấm **Chấp nhận** trong **Lời mời đã nhận**. Cả hai tài khoản sẽ thấy nhau trong danh sách sau khi tải lại.

### Khôi phục tài khoản qua email

Trong Expo Go hoặc bản app cài riêng, vào **Đăng nhập → Quên tài khoản? → Gửi email khôi phục**. Với mẫu mặc định của Supabase, nhấn giữ nút đặt lại mật khẩu trong email mới, chọn **Sao chép liên kết**, rồi dán vào Wanderlust để xác minh và đặt mật khẩu mới. Nếu đã mở liên kết trong trình duyệt, hãy yêu cầu email mới và sao chép liên kết từ thư mới.

Dịch vụ gửi thư mặc định của Supabase chỉ gửi đến địa chỉ thành viên nhóm và có giới hạn gửi. Để gửi cho người dùng ngoài nhóm hoặc dùng mẫu mã xác minh, hãy cấu hình **Custom SMTP**. Sau đó có thể mở **Authentication → Email Templates → Reset Password**, đặt tiêu đề `Mã khôi phục tài khoản Wanderlust` và dùng mẫu sau. Người nhận chọn **Nhập mã xác minh** trong app. [Tài liệu Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Quy định sửa mẫu thư ở gói Free](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)

```html
<h2>Khôi phục tài khoản Wanderlust</h2>
<p>Mã xác minh của bạn là <strong>{{ .Token }}</strong>.</p>
<p>Nhập mã này trong ứng dụng Wanderlust. Nếu bạn không yêu cầu mã, hãy bỏ qua email này.</p>
```

Khi quên địa chỉ, app hiển thị gợi ý email đã che ký tự nếu có hồ sơ từng đăng nhập trên thiết bị đó. Để đặt lại mật khẩu, người dùng cần truy cập hộp thư đăng ký.

### Cấu trúc SQLite trên máy (`wanderlust_v2.db`)

```
users(id, remote_id, name, email, bio, city, avatar, created_at)
posts(id, remote_id, user_id, title, content, destination, category, rating,
      travel_date, latitude, longitude, address, created_at)   -- remote_id NULL = chưa đồng bộ
post_images(id, post_id, uri, position)
saved_posts(user_id, post_id, saved_at)        -- bài yêu thích (chỉ trên máy)
likes(user_id, post_id)
comments(id, remote_id, post_id, user_id, content, created_at)
recent_searches(keyword, searched_at)
settings(key, value)                           -- phiên đăng nhập
```

Khoá ngoại có `ON DELETE CASCADE`: xoá bài viết sẽ xoá luôn ảnh, lượt thích, bình luận và mục đã lưu liên quan.
Mật khẩu do Supabase Auth quản lý (băm bcrypt trên máy chủ), app không lưu mật khẩu.

## 4. Cấu trúc thư mục

```
App.js                    điểm vào, khởi tạo DB
src/
  db/        database.js (tạo bảng SQLite), postRepo.js, userRepo.js
  sync/      supabase.js (đăng nhập, REST, tải ảnh), sync.js (đẩy/kéo dữ liệu)
  config.js  điền Supabase URL + key ở đây
  context/   AuthContext.js (đăng nhập, phiên làm việc)
  navigation/AppNavigator.js (Bottom Tabs + Stack)
  screens/   Auth, Home, Explore, CreatePost, PostDetail, Map, Saved, Profile
  components/UI.js (Button, Field, StarRating, Avatar...), PostCard.js, MapPreview.js
  utils/     media.js (GPS, chọn ảnh, nén), format.js, notify.js, usePostActions.js
assets/images/            ảnh mẫu (Hà Giang, Đà Lạt...)
```

## 5. Lưu ý

- Bản cài riêng dùng MapLibre với bản đồ OpenFreeMap, không cần API key. Expo Go dùng `react-native-maps` có sẵn trong Expo Go. Khi không tải được bản đồ, vẫn có thể xem nội dung bài viết và danh sách địa điểm. [Hướng dẫn tích hợp OpenFreeMap](https://openfreemap.org/quick_start/)
- Reverse geocode (đổi toạ độ thành địa chỉ) cần Internet; nếu offline app vẫn lưu toạ độ.
- Ảnh người dùng chọn được nén rồi chép vào thư mục tài liệu của app, sau đó tải lên Supabase Storage; trong bài viết lưu đường dẫn công khai của ảnh.
- Cần Internet để đăng ký/đăng nhập lần đầu và để thấy bài của máy khác. Bài đã tải về vẫn xem được khi offline.
