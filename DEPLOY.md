# Deploy RoomieVibe (miễn phí)

| Phần | Dịch vụ | Địa chỉ ví dụ |
|---|---|---|
| Frontend React | Render Static Site | `https://roomievibe.onrender.com` |
| Backend Spring Boot | Render Web Service (Docker, gói Free) | `https://roomievibe-api.onrender.com` |
| MySQL | TiDB Cloud Starter (tương thích MySQL, free 5 GB) | `gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000` |
| Gửi email | Brevo API (free 300 mail/ngày) | |
| Giữ server không ngủ | UptimeRobot (free) | |

Mọi thao tác làm trên trình duyệt. Cấu hình đã có sẵn trong repo: `render.yaml`, `backend/Dockerfile`.

**Không bao giờ commit khóa bí mật.** Mọi khóa chỉ dán vào ô Environment trên Render hoặc file `deploy.local.properties` (đã nằm trong `.gitignore`).

## 1. Database: TiDB Cloud
1. Vào https://tidbcloud.com, đăng nhập bằng GitHub hoặc Google.
2. Tạo cluster loại **Starter**, vùng **AWS Singapore (ap-southeast-1)**.
3. Bấm **Connect**:
   - chọn **Generate password** và lưu lại mật khẩu;
   - ghi lại **Host**, **Port** (4000) và **User** (dạng `xxxx.root`).
4. Mở **SQL Editor** và chạy `CREATE DATABASE roomievibe_db;`
5. Đưa dữ liệu hiện tại lên TiDB:
   - Ghi thông tin kết nối vào file `deploy.local.properties` ở thư mục gốc project:
     ```
     tidb.host=...
     tidb.port=4000
     tidb.user=...
     tidb.password=...
     ```
   - Rồi nhờ Claude chạy bước xuất/nạp DB (dùng `mysqldump` của MySQL trên máy).

## 2. Email: Brevo
1. Đăng ký tại https://www.brevo.com.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: nhập địa chỉ Gmail dùng để gửi, rồi bấm link xác nhận trong hộp thư.
3. **SMTP & API → API Keys → Generate a new API key**, lưu lại key (dạng `xkeysib-...`).

## 3. Đẩy code lên GitHub
Render lấy code từ GitHub, nên code mới phải được push trước.

## 4. Render
1. Vào https://render.com, đăng nhập bằng GitHub.
2. Chọn **New → Blueprint** và chọn repo RoomieVibe. Render đọc `render.yaml` và tạo 2 dịch vụ:
   - `roomievibe-api` (backend);
   - `roomievibe` (frontend).
3. Render hỏi giá trị cho các biến đánh dấu `sync: false`. Bảng dưới liệt kê từng biến; giá trị lấy từ file `backend/src/main/resources/application-local.properties` và `frontend/.env` trên máy.

**Backend (`roomievibe-api`)**

| Biến | Giá trị |
|---|---|
| `SPRING_DATASOURCE_URL` | `jdbc:mysql://<tidb host>:4000/roomievibe_db?sslMode=VERIFY_IDENTITY` |
| `SPRING_DATASOURCE_USERNAME` / `SPRING_DATASOURCE_PASSWORD` | user và mật khẩu TiDB |
| `APP_FRONTEND_URL` | địa chỉ frontend, ví dụ `https://roomievibe.onrender.com` |
| `APP_CORS_ALLOWED_ORIGINS` | giống `APP_FRONTEND_URL` |
| `VNP_RETURNURL` | `<địa chỉ frontend>/wallet/topup-result` |
| `VNP_TMNCODE`, `VNP_HASHSECRET` | `vnp.tmnCode`, `vnp.hashSecret` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | `cloudinary.*` |
| `GEMINI_API_KEY`, `GOONG_API_KEY` | `gemini.api-key`, `goong.api-key` |
| `APP_MAIL_BREVO_API_KEY` | key Brevo ở bước 2 |
| `APP_MAIL_FROM` | email sender đã xác nhận trên Brevo |
| `VNPT_EKYC_TOKEN_ID`, `VNPT_EKYC_TOKEN_KEY`, `VNPT_EKYC_ACCESS_TOKEN` | `vnpt.ekyc.*` |
| `APP_IDENTITY_HASH_SECRET` | `app.identity.hash-secret`; nếu trống thì dùng giá trị `jwt.secret` trên máy, để CCCD đã xác minh vẫn được nhận ra là trùng |

`JWT_SECRET` do Render tự tạo. Người dùng chỉ cần đăng nhập lại một lần.

**Frontend (`roomievibe`)**

| Biến | Giá trị |
|---|---|
| `VITE_API_URL` | `<địa chỉ backend>/api`, ví dụ `https://roomievibe-api.onrender.com/api` |
| `VITE_GOOGLE_CLIENT_ID`, `VITE_GOONG_API_KEY`, `VITE_GOONG_MAPTILES_KEY` | lấy trong `frontend/.env` |

Nếu Render đặt tên khác (ví dụ `roomievibe-api-x1y2.onrender.com`), sửa lại các biến chứa địa chỉ. Với frontend, sau khi đổi biến phải bấm **Manual Deploy**, vì biến chỉ được dùng lúc build.

4. Lần build đầu mất khoảng 5–10 phút. Kiểm tra backend chạy: mở `<địa chỉ backend>/api/health` phải thấy `{"status":"ok"}`.

## 5. Dịch vụ bên ngoài
- **VNPay sandbox:** đổi IPN URL thành `<địa chỉ backend>/api/wallet/topup/ipn`. Sau đó không cần ngrok nữa.
- **Google OAuth** (console.cloud.google.com → Credentials → OAuth client): thêm địa chỉ frontend vào **Authorized JavaScript origins**.
- **Goong:** nếu key có giới hạn tên miền, thêm địa chỉ frontend vào.

## 6. Giữ server thức: UptimeRobot
1. Đăng ký tại https://uptimerobot.com.
2. Tạo monitor:
   - **Add New Monitor → HTTP(s)**;
   - URL `<địa chỉ backend>/api/health`;
   - interval 5 phút.

Gói Free của Render có 750 giờ/tháng, đủ cho 1 server chạy suốt. Nhờ vậy chat, job nhắc hóa đơn, email tóm tắt tin nhắn và IPN VNPay vẫn chạy.

## Lưu ý khi vận hành
- **Token VNPT eKYC chỉ sống khoảng 24 giờ.** Trước khi demo xác minh chủ nhà:
  1. lấy access token mới ở ekyc.vnpt.vn;
  2. sửa biến `VNPT_EKYC_ACCESS_TOKEN` trên Render (Render tự khởi động lại backend).
- **Lần đầu sau một thời gian dài không ai truy cập**, nếu UptimeRobot không chạy, backend mất khoảng 1 phút để khởi động.
- **Đổi code:** push lên GitHub là Render tự build và deploy lại.
