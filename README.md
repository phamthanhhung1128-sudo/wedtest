# MUSICVERSE

Website gồm ba khu vực riêng: nghe nhạc, xem phim và diễn đàn. Nhạc và phim do quản trị viên thêm; dự án không cài sẵn tệp nhạc hoặc phim mẫu.

## Cài đặt

Cần Node.js 24 trở lên và MySQL. Sao chép `.env.example` thành `server/.env`, cấu hình kết nối MySQL, `JWT_SECRET` và tài khoản admin. Đổi mật khẩu admin mặc định trước khi đưa website lên mạng.

```sh
npm install
npm --prefix server install
npm --prefix client install --legacy-peer-deps
npm run db:init
npm run db:seed
npm run dev
```

Mở `http://localhost:5173`. `db:init` tạo các bảng chưa có và có thể chạy lại khi nâng cấp. `db:seed` chỉ tạo admin nếu tài khoản chưa tồn tại, không thêm nhạc mẫu và không xóa dữ liệu. Bản nâng cấp này **không tự xóa dữ liệu cũ**: nếu cơ sở dữ liệu cũ có bản ghi trỏ tới các tệp nhạc mẫu đã bỏ khỏi mã nguồn, admin cần xử lý các bản ghi đó thủ công.

## Quản trị nội dung

Đăng nhập bằng tài khoản admin và mở **Quản trị**. Tạo nghệ sĩ trước khi thêm bài hát ở mục **Bài hát**; có thể tải tệp âm thanh và ảnh bìa lên. Mục **Phim** hỗ trợ tải video MP4/WebM/OGV hoặc nhập URL trực tiếp đến tệp video có thể phát trên trình duyệt (không phải trang YouTube hoặc trang xem phim). Có thể thêm ảnh bìa bằng URL hoặc tải lên. `UPLOAD_MAX_MB` giới hạn ảnh/âm thanh, `VIDEO_UPLOAD_MAX_MB` giới hạn video (mặc định 2048 MB). Đảm bảo máy chủ/proxy có đủ dung lượng và cho phép tải tệp lớn.

Tệp người dùng tải lên nằm trong `server/uploads` và không được đưa vào Git. Sao lưu thư mục này cùng cơ sở dữ liệu. Xóa phim chỉ xóa bản ghi, không tự xóa tệp video để tránh mất tệp dùng chung. Diễn đàn cho phép tài khoản đã đăng nhập đăng bài, bình luận; admin có thể xóa bài và bình luận.

```sh
npm --prefix client run build
npm --prefix client test
```
