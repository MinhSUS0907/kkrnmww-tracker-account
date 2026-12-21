# KKRNMWW Tracker

Website cộng đồng theo dõi các tài khoản Roblox có **username chứa `kkrnmww`**.

## Tình trạng cấu hình trong project của bạn

Bạn đã tạo hai bảng `roblox_accounts` và `account_notes` bằng SQL ở bước trước. Mã website trong gói này đã được đồng bộ đúng với tên bảng và cột đó.

Trước khi xuất bản website, hãy chạy thêm `supabase/step3_scan_state.sql` trong Supabase SQL Editor. File này chỉ thêm bảng trạng thái quét `scan_state` và bật Realtime cho hai bảng hiện có; không xóa dữ liệu tài khoản hoặc ghi chú.

## Chức năng

- Hai tab: **Tất cả tài khoản** và **Đã ghi chú**.
- Tìm theo username hoặc Roblox User ID.
- Xem thông tin tài khoản và mở hồ sơ Roblox.
- Ghi chú chung: mọi người đọc được; người thêm ghi chú cần đăng nhập bằng tài khoản riêng của website.
- Tên người viết hiển thị dưới dạng mã thành viên rút gọn, không công khai email.
- Cập nhật giao diện khi database nhận thay đổi qua Supabase Realtime.
- Edge Function có thể quét một trang kết quả Roblox mỗi 30 phút sau khi cấu hình Cron.

## Giới hạn dữ liệu Roblox

Roblox đánh dấu `GET /v1/users/search` là Experimental. Kết quả và phân trang do Roblox kiểm soát; API không cam kết trả về mọi tài khoản khớp từ khóa. Website chỉ lưu những tài khoản mà API thực sự trả về. API tìm kiếm cũng không cung cấp ngày tạo tài khoản trong kết quả đang dùng, vì vậy website hiển thị ngày hệ thống phát hiện thay vì đoán ngày tạo.

## Kết nối frontend với Supabase

1. Mở Supabase Dashboard → project của bạn.
2. Mở **Connect** hoặc **Project Settings → API Keys**.
3. Sao chép **Project URL** và **Publishable key**. Nếu project chỉ có legacy key thì dùng `anon` key.
4. Mở `config.js` bằng Notepad.
5. Thay `YOUR_SUPABASE_PROJECT_URL` và `YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY` bằng hai giá trị đã sao chép, lưu file.
6. Không bao giờ đặt `secret` hoặc `service_role` key trong `config.js`, HTML, JavaScript frontend hoặc repository GitHub.

## Bật đăng nhập email

1. Trong Supabase, mở **Authentication → Sign In / Providers** (tên mục có thể thay đổi) và bật Email.
2. Mở **Authentication → URL Configuration**.
3. Sau khi biết URL GitHub Pages ở phần xuất bản, thêm URL đó vào Site URL và Redirect URLs.
4. Người dùng đăng ký bằng email và mật khẩu riêng của website. Không dùng mật khẩu Roblox.

## Bật trạng thái quét và Realtime

1. Trong Supabase → SQL Editor → New query.
2. Mở file `supabase/step3_scan_state.sql`, sao chép toàn bộ, dán vào SQL Editor và bấm Run.
3. Kết quả mong đợi: `Success. No rows returned`.

## Quét Roblox tự động mỗi 30 phút

Phần này cần Supabase CLI và Edge Function. Làm sau khi website đã kết nối database.

1. Cài Supabase CLI theo tài liệu chính thức: https://supabase.com/docs/guides/cli
2. Mở PowerShell trong thư mục `KKRNMWW-Tracker`.
3. Chạy `supabase login`.
4. Chạy `supabase link --project-ref YOUR_PROJECT_REF` (Project Ref nằm trong Project Settings → General).
5. Tạo secret ngẫu nhiên dài và lưu riêng. Chạy `supabase secrets set SCAN_SECRET="YOUR_LONG_RANDOM_SECRET"`.
6. Chạy `supabase functions deploy scan-roblox --no-verify-jwt`.
7. Trong Supabase, bật các extension `pg_cron`, `pg_net` và Vault nếu chưa bật.
8. Mở `supabase/cron.sql`. Thay project ref, publishable/anon key và scan secret đúng theo hướng dẫn trong file.
9. Chạy SQL đó một lần trong SQL Editor.
10. Kiểm tra lịch bằng `select * from cron.job;` và lịch sử bằng `select * from cron.job_run_details order by start_time desc limit 20;`.

## Xuất bản bằng GitHub Pages

1. Tạo repository Public trên GitHub, ví dụ `kkrnmww-tracker`.
2. Giải nén gói ZIP và tải nội dung bên trong thư mục `KKRNMWW-Tracker` lên thư mục gốc repository. Đảm bảo `index.html` nằm ở root.
3. Mở **Settings → Pages**.
4. Chọn **Deploy from a branch**, branch `main`, folder `/ (root)`, rồi Save.
5. Mở URL GitHub Pages mà GitHub cung cấp.
6. Quay lại Supabase → Authentication → URL Configuration, thêm URL website vào Site URL và Redirect URLs.

## Bảo mật

- `config.js` chỉ chứa Project URL và publishable/anon key (key này được thiết kế để dùng ở frontend, nhưng vẫn cần RLS đúng).
- Không chia sẻ `secret`, `service_role`, database password, email cá nhân hoặc mật khẩu.
- Chỉ người đăng nhập mới thêm được ghi chú; policy của database giới hạn sửa/xóa ghi chú theo người tạo.
