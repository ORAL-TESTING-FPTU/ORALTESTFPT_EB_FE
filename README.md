# OralBank FE

Next.js frontend quản lý kho câu hỏi ORALTESTFPT. Màn kho đề đọc dữ liệu từ Fastify API và ghi câu hỏi/đáp án vào PostgreSQL thông qua BE.

## Chạy local

Yêu cầu BE chạy tại `http://localhost:3000`; database đã migrate và có dữ liệu seed. Tạo admin bằng `SEED_ADMIN_EMAIL` và `SEED_ADMIN_PASSWORD` theo README của BE.

```bash
npm install
npm run dev
```

Mở `http://localhost:3001` rồi đăng nhập bằng tài khoản BE.

## Cấu hình

Sao chép `.env.example` thành `.env.local`. Nút đăng nhập nhanh gọi BE ngay bằng các tài khoản dev được cấu hình server-side; mật khẩu không được gửi từ trình duyệt. Route này chỉ hoạt động với `next dev`, không hoạt động trong production. Các tài khoản phải tồn tại ở BE; manager cần được provision trước.

```dotenv
API_PROXY_TARGET=http://localhost:3000
QUICK_LOGIN_ADMIN_EMAIL=admin@oraltest.dev
QUICK_LOGIN_ADMIN_PASSWORD=change-me-admin-password
QUICK_LOGIN_MANAGER_EMAIL=
QUICK_LOGIN_MANAGER_PASSWORD=
QUICK_LOGIN_LECTURER_EMAIL=
QUICK_LOGIN_LECTURER_PASSWORD=
```

Đổi thông tin preset cho khớp các tài khoản đã seed/provision trong BE. Không dùng preset mẫu ở môi trường production.

Đăng nhập Google cần `NEXT_PUBLIC_GOOGLE_CLIENT_ID` bằng `GOOGLE_CLIENT_ID` của BE. `NEXT_PUBLIC_GOOGLE_ALLOWED_DOMAIN` giới hạn gợi ý tài khoản ở màn hình Google (mặc định `hyperdatalab.org`); khi chuyển sang FPT, đặt giá trị thành `fpt.edu.vn` cùng với `GOOGLE_ALLOWED_DOMAINS` ở BE/Worker. Trong Google Cloud, tạo OAuth client loại Web application và khai báo origin của FE (local: `http://localhost:3001`) trong Authorized JavaScript origins. BE vẫn xác minh domain trong ID token và chỉ chấp nhận email thuộc tài khoản active có sẵn; không tự tạo tài khoản.

`proxy.ts` chuyển tiếp `/api/v1/*` tới BE và gắn bearer token từ cookie HttpOnly `oralbank_session`. Route handlers trong `app/api/session/*` xử lý login, kiểm tra session và logout. Token không được trả về JavaScript trên trình duyệt.

## Tích hợp

- Đăng nhập qua `POST /api/v1/auth/login`; xác thực session bằng `GET /api/v1/auth/me`; logout qua `POST /api/v1/auth/logout`.
- Nút đăng nhập nhanh gọi BE login với credentials server-side theo role đã chọn; chỉ bật trong môi trường development.
- Trang `/` hiển thị tổng quan số câu hỏi, bộ đề, chủ đề, Unit, phân bố kỹ năng và bộ đề gần đây từ `GET /api/v1/dashboard/summary`.
- Trang `/questions` quản lý kho câu hỏi; endpoint dashboard được triển khai cùng hợp đồng trên Fastify/PostgreSQL và Cloudflare Worker/D1.
- Tải danh sách và chi tiết bộ đề từ `/api/v1/exam-forms`.
- Màn `/exam-forms` hỗ trợ phân trang, xem cấu trúc, tạo, sửa và xóa bộ đề bằng API BE.
- Thêm/sửa/xóa câu hỏi và đáp án bằng các API kho đề; các route này yêu cầu tài khoản đăng nhập.
- Màn “Chủ đề & Unit” dùng API `/topics` và `/units` hiện có.

## Lệnh

```bash
npm run lint
npm run build
```

## Taskfile

Install [Task](https://taskfile.dev/) (Windows: `winget install Task.Task`) and run `task --list-all` to see grouped commands. Common commands: `task app:dev`, `task check:lint`, `task check:typecheck`, and `task verify`.
