# Website ôn tập và thi thử trắc nghiệm tích hợp AI

Đồ án nhóm 23: website giúp người học ôn tập và thi thử trắc nghiệm, có AI hỗ trợ sinh đề từ tài liệu và từ các câu đã làm sai.

Tài liệu liên quan:

- [CONTRIBUTING.md](CONTRIBUTING.md): quy ước nhánh, commit, PR. **Đọc trước khi code.**
- [ROADMAP.md](ROADMAP.md): lộ trình và mốc theo tuần.
- [docs/database.md](docs/database.md): thiết kế cơ sở dữ liệu.
- [docs/api.md](docs/api.md): hợp đồng API, mỗi endpoint nhận gì và trả gì.
- [docs/api_convention.md](docs/api_convention.md): quy ước chung khi viết API (định dạng response, mã lỗi, bảo mật).

## Công nghệ

| Phần          | Công nghệ                                                     |
| ------------- | ------------------------------------------------------------- |
| Môi trường    | Node.js 26 LTS (ghi trong `.nvmrc`), npm                      |
| Backend       | Express 5 + TypeScript, chạy dev bằng `tsx`, build bằng `tsc` |
| Cơ sở dữ liệu | PostgreSQL 18 (chạy bằng Docker), Prisma ORM 7                |
| Frontend      | React 19 + Vite 8 + TypeScript                                |
| Kiểm tra code | oxlint (lint) + Prettier (định dạng), dùng chung cấu hình     |

## Cấu trúc thư mục

```
backend/
  prisma/schema.prisma   khai báo model cho Prisma
  prisma7.config.ts      cấu hình Prisma CLI (do prisma init sinh ra)
  src/server.ts          điểm khởi động Express
  src/modules/           mỗi tính năng một thư mục: auth, subjects, questions, ...
frontend/                ứng dụng React (template Vite)
docs/                    tài liệu thiết kế
docker-compose.yml       PostgreSQL cho môi trường dev
package.json             script tiện dụng chạy từ thư mục gốc
```

Backend dùng ES Modules (`"type": "module"`). Khi import một file `.ts` khác trong `src/`, ghi đuôi `.js`, ví dụ `import x from './duong-dan/ten-file.js'`.

## 1. Cài đặt trước

- **Node.js 26 LTS.** Tải ở [nodejs.org](https://nodejs.org). Nếu dùng nvm: `nvm install` rồi `nvm use` (nvm-windows: `nvm install 26` rồi `nvm use 26`). Kiểm tra bằng `node -v`.
- **Git.**
- **Docker Desktop.** Dùng để chạy PostgreSQL, không cần cài PostgreSQL vào máy. Mở Docker Desktop trước khi chạy các lệnh database.

**Không dùng được Docker?** Có thể cài PostgreSQL 18 trực tiếp từ [postgresql.org](https://www.postgresql.org/download/). Sau khi cài:

1. Tạo một database tên `quiz_app` (bằng pgAdmin hoặc `psql`).
2. Sửa `DATABASE_URL` trong `backend/.env` cho đúng user, mật khẩu và cổng trên máy mình.
3. Bỏ qua các lệnh `npm run db:up` / `npm run db:down` bên dưới.

## 2. Từ clone đến chạy được

### Bước 1: Clone repository và cài thư viện

```bash
# Lấy code về
git clone https://github.com/quocanh345/Group-23-L02-Web.git
cd Group-23-L02-Web

# Cài thư viện cho cả 3 nơi: gốc, backend, frontend
npm install
npm install --prefix backend
npm install --prefix frontend
```

### Bước 2: Tạo file cấu hình môi trường

```bash
# Git Bash / macOS / Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Nếu dùng PowerShell:
#   Copy-Item backend/.env.example backend/.env
#   Copy-Item frontend/.env.example frontend/.env
```

### Bước 3: Cấu hình JWT

Backend sử dụng JWT để xác thực người dùng. Trước khi chạy
Backend, cần cấu hình `JWT_SECRET` và `JWT_EXPIRES_IN`
trong file `backend/.env`.

Tạo khóa bí mật ngẫu nhiên bằng lệnh:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Lệnh trên sinh ra một chuỗi ngẫu nhiên gồm 64 ký tự Hex.

Mở file `backend/.env`, sao chép kết quả vừa tạo vào
`JWT_SECRET` và cấu hình thời gian sống của Access Token:

```dotenv
JWT_SECRET=<chuỗi ngẫu nhiên vừa tạo>
JWT_EXPIRES_IN=7d
```

Lưu ý:

- Thay toàn bộ giá trị mẫu của `JWT_SECRET` bằng chuỗi vừa tạo.
- `JWT_SECRET` phải có độ dài tối thiểu 32 ký tự.
- `JWT_EXPIRES_IN=7d` nghĩa là Access Token hết hạn sau 7 ngày.
- Backend sẽ không khởi động nếu `JWT_SECRET` chưa được
  cấu hình hoặc quá ngắn.
- Không chia sẻ JWT Secret hoặc commit file `.env` lên GitHub.
- Nếu đã có file `backend/.env` từ trước, chỉ cần bổ sung
  hai biến JWT nếu còn thiếu, không ghi đè file hiện tại.

### Bước 4: Khởi động database và ứng dụng

```bash
# Bật PostgreSQL
npm run db:up

# Áp dụng migration vào database và sinh Prisma Client
npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:generate

# Đổ dữ liệu mẫu: tài khoản, môn học, câu hỏi, đề (xem mục 5)
npm --prefix backend run prisma:seed

# Chạy cả backend và frontend
npm run dev
```

Cấu hình database mặc định trong `.env.example` đã khớp
với `docker-compose.yml`. Phần AI cần cấu hình thêm ở bước 5.
**Không bao giờ commit file `.env`.**

Nếu thấy cảnh báo `npm warn install-scripts` khi cài
thư viện thì có thể bỏ qua, dự án vẫn chạy bình thường.

### Bước 5: Cấu hình AI

Chỉ cần khi làm hoặc demo các chức năng AI (sinh câu hỏi từ tài liệu, giải câu hỏi, tạo đề ôn từ câu sai). Điền vào `backend/.env`:

| Biến             | Bắt buộc                   | Ý nghĩa                                                                                |
| ---------------- | -------------------------- | -------------------------------------------------------------------------------------- |
| `AI_API_KEY`     | có                         | Key của **Gemini**, tạo ở [Google AI Studio](https://aistudio.google.com/apikey)       |
| `GEMINI_MODEL`   | có                         | Tên model Gemini, nhóm dùng `gemini-3.8-flash`                                         |
| `GROQ_API_KEY`   | không                      | Key của **Groq**, phương án dự phòng, tạo ở [GroqCloud](https://console.groq.com/keys) |
| `GROQ_MODEL`     | có nếu điền `GROQ_API_KEY` | Tên model Groq, phải hỗ trợ JSON mode; nhóm dùng `openai/gpt-oss-120b`                 |
| `AI_DAILY_LIMIT` | không                      | Số lượt AI mỗi người mỗi ngày, mặc định 20                                             |

Lưu ý:

- Mỗi nhà cung cấp cần **cả key lẫn tên model**. Thiếu một trong hai thì backend coi như không có nhà cung cấp đó; thiếu cả Gemini lẫn Groq thì mọi chức năng AI trả `502 AI_PROVIDER_ERROR`.
- Backend gọi Gemini trước. Có cấu hình Groq thì khi Gemini báo lỗi, quá tải hoặc chậm quá 40 giây, backend chuyển sang Groq. Mỗi yêu cầu chờ tối đa 60 giây.
- Dùng đúng model cả nhóm đã thống nhất (cũng ghi ở `ROADMAP.md` mục 4), để kết quả trên các máy giống nhau:

  ```dotenv
  GEMINI_MODEL=gemini-3.8-flash
  GROQ_MODEL=openai/gpt-oss-120b
  ```

- Mỗi người tự tạo key cho máy mình. Không gửi key qua tin nhắn, không commit.

Xem tên model mà key của mình dùng được (Git Bash; trên PowerShell gõ `curl.exe`):

```bash
curl -H "Authorization: Bearer <AI_API_KEY>" https://generativelanguage.googleapis.com/v1beta/openai/models
curl -H "Authorization: Bearer <GROQ_API_KEY>" https://api.groq.com/openai/v1/models
```

Tên model là giá trị `id` trong kết quả. Nếu `id` có dạng `models/<tên>` thì chỉ điền phần `<tên>`.

**Chạy thử** sau khi điền (khởi động lại backend để đọc `.env` mới). Lệnh cuối tốn 1 lượt AI:

```bash
curl -c cookie.txt -H "Content-Type: application/json" -d '{"email":"learner@example.com","password":"Learner@345"}' http://localhost:3000/api/auth/login
curl -b cookie.txt http://localhost:3000/api/ai/quota
curl -b cookie.txt -H "Content-Type: application/json" -d '{"count":3,"text":"<dán một đoạn tài liệu dài từ 100 ký tự>"}' http://localhost:3000/api/ai/generate-questions
```

Nhận về `questions` là chạy được. Nếu trả `502`, xem log backend:

| Log                                                                        | Nguyên nhân                                                       |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `[AI] Gemini MISSING_CONFIG`                                               | Thiếu `AI_API_KEY` hoặc `GEMINI_MODEL`                            |
| `[AI] generativelanguage.googleapis.com HTTP 400`, `401`, `403` hoặc `404` | Key sai, hoặc tên model sai hay key không dùng được model đó      |
| `... HTTP 429`                                                             | Hết hạn mức miễn phí của nhà cung cấp, thử lại sau hoặc dùng Groq |
| `[AI] Gemini TIMEOUT`                                                      | Gemini trả lời quá chậm                                           |
| `[AI] Gemini INVALID_OUTPUT`                                               | Model trả về sai khuôn JSON; thử model khác                       |

Xóa `cookie.txt` sau khi thử.

### Bước 6: Cấu hình đăng nhập Google

Chỉ cần khi muốn dùng nút "Đăng nhập bằng Google". Chưa cấu hình thì bấm nút sẽ thấy thông báo "chưa được bật", còn đăng nhập bằng mật khẩu vẫn chạy bình thường.

Nếu database đã có từ trước khi có tính năng này, chạy lại migration để thêm cột `google_id`:

```bash
npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:generate
```

**Tạo OAuth client trên Google Cloud** (làm một lần, một người làm rồi chia sẻ cho nhóm qua kênh riêng):

1. Vào [Google Cloud Console](https://console.cloud.google.com/), chọn hoặc tạo một project. Dùng chung project đang lấy key Gemini cũng được.
2. Mở **Google Auth Platform** (bản cũ gọi là **OAuth consent screen**):
   - **Branding:** tên ứng dụng `EduQuiz`, email hỗ trợ là email của mình.
   - **Audience:** chọn **External**, giữ trạng thái **Testing**, rồi thêm email của cả nhóm vào **Test users**. Khi ở chế độ Testing, chỉ các email này đăng nhập được.
3. Vào **Clients** → **Create client** → loại **Web application**. Ở **Authorized redirect URIs** thêm đúng địa chỉ:

   ```text
   http://localhost:3000/api/auth/google/callback
   ```

4. Tạo xong, chép **Client ID** và **Client secret** vào `backend/.env`, rồi khởi động lại backend:

   ```dotenv
   GOOGLE_CLIENT_ID=<Client ID>
   GOOGLE_CLIENT_SECRET=<Client secret>
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
   ```

Lưu ý:

- `GOOGLE_REDIRECT_URI` phải trùng từng ký tự với địa chỉ khai báo ở bước 3. Đổi cổng backend thì sửa cả hai nơi.
- Đăng nhập xong, backend chuyển về địa chỉ trong `CORS_ORIGIN` (mặc định `http://localhost:5173`).
- Client secret là bí mật như key AI: không commit, không dán lên issue hay PR.

**Khi chạy trên tên miền** (bản demo ở `https://eduquiz.id.vn`, frontend và backend chung tên miền):

1. Trên Google Cloud Console, thêm địa chỉ sau vào **Authorized redirect URIs** của cùng client. Giữ lại địa chỉ `localhost` để vẫn thử được trên máy.

   ```text
   https://eduquiz.id.vn/api/auth/google/callback
   ```

2. `backend/.env` trên máy chạy tên miền, rồi khởi động lại backend:

   ```dotenv
   NODE_ENV=production
   CORS_ORIGIN=https://eduquiz.id.vn
   GOOGLE_REDIRECT_URI=https://eduquiz.id.vn/api/auth/google/callback
   ```

   `frontend/.env` đặt `VITE_API_URL=/` để frontend gọi API trên cùng tên miền.

3. Bật tự chuyển `http://` sang `https://` ở nơi quản lý tên miền (Cloudflare: **SSL/TLS** → **Edge Certificates** → **Always Use HTTPS**). Ở production, cookie đăng nhập chỉ gửi qua `https://`, nên ai mở bằng `http://` sẽ không đăng nhập được.
4. Người dùng lúc demo phải có email trong **Test users**, hoặc bấm **Publish app** ở mục **Audience** để mọi tài khoản Google đều đăng nhập được.

Ở production, nếu `CORS_ORIGIN` hoặc `GOOGLE_REDIRECT_URI` lỡ ghi `http://` (trừ `localhost`), backend tự dùng `https://` và in cảnh báo `[Cấu hình] ...` trong log. Thấy cảnh báo này thì sửa lại `.env`.

**Chạy thử:** mở `http://localhost:5173/login`, bấm **Đăng nhập bằng Google**, chọn tài khoản. Vào được trang Danh sách môn là chạy được. Nếu không được:

| Hiện tượng                                                               | Nguyên nhân                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Trang đăng nhập báo "chưa được bật", log `[Google login] not_configured` | Thiếu một trong 3 biến `GOOGLE_*`, hoặc chưa khởi động lại backend |
| Trang Google báo `redirect_uri_mismatch`                                 | `GOOGLE_REDIRECT_URI` khác địa chỉ đã khai báo ở bước 3            |
| Trang Google báo "Access blocked" hoặc ứng dụng chưa được xác minh       | Email đang dùng chưa có trong **Test users**                       |
| Log `[Google login] failed Google trả HTTP 401`                          | Client secret sai                                                  |
| Log `[Google login] invalid_state`                                       | Mở lại link callback cũ hoặc để quá 10 phút; bấm lại nút Google    |

### Bước 7: Cấu hình gửi email

Chỉ cần cho tính năng quên mật khẩu (backend gửi email chứa liên kết đặt lại mật khẩu). Chưa cấu hình thì API vẫn trả lời bình thường nhưng không có email nào được gửi, và log backend báo `[Password reset] Gửi email thất bại`.

**Cách 1: Mailpit (nên dùng khi phát triển và demo).** Mailpit là hộp thư thử nghiệm chạy trên máy: mọi email backend gửi đều nằm trong Mailpit, không gửi ra ngoài, không cần tài khoản.

```bash
# Bật Mailpit (cần Docker đang chạy). Lần đầu sẽ tải image.
docker run -d --rm --name eduquiz-mailpit -p 1025:1025 -p 8025:8025 axllent/mailpit

# Tắt khi không dùng (email trong Mailpit mất theo)
docker stop eduquiz-mailpit
```

Giá trị mặc định trong `backend/.env.example` đã trỏ tới Mailpit (`SMTP_HOST=localhost`, `SMTP_PORT=1025`). Nếu file `backend/.env` tạo trước khi có tính năng này, chép thêm các dòng `SMTP_*` và `MAIL_FROM` từ `.env.example` sang, rồi khởi động lại backend. Xem email đã gửi tại http://localhost:8025.

**Cách 2: Gửi email thật qua Gmail.** Dùng khi muốn email về hộp thư thật.

1. Tài khoản Google phải bật xác minh 2 bước.
2. Vào [App passwords](https://myaccount.google.com/apppasswords), tạo một mật khẩu ứng dụng tên `EduQuiz`, chép chuỗi 16 ký tự.
3. Sửa `backend/.env` rồi khởi động lại backend:

   ```dotenv
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=<địa chỉ Gmail>
   SMTP_PASS=<mật khẩu ứng dụng 16 ký tự>
   MAIL_FROM="EduQuiz <địa chỉ Gmail>"
   ```

Mật khẩu ứng dụng là bí mật như key AI: không commit, không dán lên issue hay PR.

**Chạy thử:** gọi `POST /api/auth/forgot-password` với email của một tài khoản có mật khẩu (ví dụ `learner@example.com` trong dữ liệu mẫu), rồi mở Mailpit hoặc hộp thư. Email có liên kết dạng `http://localhost:5173/reset-password?token=...`, hiệu lực 15 phút.

| Hiện tượng                                                    | Nguyên nhân                                                                                   |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Log `Gửi email thất bại: Chưa cấu hình SMTP_HOST`             | Thiếu `SMTP_HOST` trong `backend/.env`, hoặc chưa khởi động lại backend                       |
| Log `Gửi email thất bại: connect ECONNREFUSED 127.0.0.1:1025` | Mailpit chưa chạy                                                                             |
| Log `Gửi email thất bại: Invalid login: 535 ...`              | Sai `SMTP_USER` hoặc `SMTP_PASS` (Gmail cần mật khẩu ứng dụng, không phải mật khẩu đăng nhập) |
| API trả `429 TOO_MANY_REQUESTS`                               | Gửi quá nhiều yêu cầu trong 15 phút; đợi hoặc khởi động lại backend                           |
| Không thấy email dù log không báo lỗi                         | Email không có tài khoản thì không gửi gì (cố ý); với Gmail, xem cả thư rác                   |

## 3. Địa chỉ khi chạy

| Dịch vụ       | Địa chỉ                                                                     |
| ------------- | --------------------------------------------------------------------------- |
| Frontend      | http://localhost:5173                                                       |
| Backend       | http://localhost:3000 (chưa có route nào, trả về 404 là bình thường)        |
| Prisma Studio | http://localhost:5555 (chạy bằng `npm --prefix backend run prisma:studio`)  |
| Mailpit       | http://localhost:8025 (hộp thư thử nghiệm, xem bước 7)                      |
| PostgreSQL    | `localhost:5432`, user `postgres`, mật khẩu `postgres`, database `quiz_app` |

## Các script

Chạy ở **thư mục gốc**:

| Lệnh                 | Tác dụng                                                 |
| -------------------- | -------------------------------------------------------- |
| `npm run dev`        | Chạy backend và frontend cùng lúc                        |
| `npm run db:up`      | Bật PostgreSQL (Docker)                                  |
| `npm run db:down`    | Tắt PostgreSQL, dữ liệu vẫn được giữ                     |
| `npm run demo`       | Build rồi chạy bản demo (xem mục 6)                      |
| `npm run demo:build` | Chỉ build backend và frontend                            |
| `npm run demo:start` | Chạy bản đã build: backend cổng 3000, frontend cổng 5173 |

Chạy trong **`backend/`** (hoặc thêm `--prefix backend` khi đứng ở gốc):

| Lệnh                      | Tác dụng                                        |
| ------------------------- | ----------------------------------------------- |
| `npm run dev`             | Chạy backend, tự khởi động lại khi sửa code     |
| `npm run build`           | Biên dịch TypeScript ra `dist/`                 |
| `npm start`               | Chạy bản đã build                               |
| `npm run lint`            | Kiểm tra lỗi code bằng oxlint                   |
| `npm run format`          | Định dạng code bằng Prettier                    |
| `npm run format:check`    | Kiểm tra định dạng, không sửa file (CI dùng)    |
| `npm run prisma:migrate`  | Tạo và áp dụng migration (`prisma migrate dev`) |
| `npm run prisma:deploy`   | Chỉ áp dụng migration có sẵn, không tạo mới     |
| `npm run prisma:generate` | Sinh lại Prisma Client                          |
| `npm run prisma:studio`   | Mở Prisma Studio để xem và sửa dữ liệu          |
| `npm run prisma:seed`     | Đổ dữ liệu mẫu vào database (`prisma db seed`)  |
| `npm run demo:seed`       | Nạp lại dữ liệu cho buổi demo (xem mục 5)       |

Chạy trong **`frontend/`**: `dev`, `build`, `preview`, `lint`, `format`, `format:check`.

Mỗi PR vào `main` được GitHub Actions tự kiểm tra (`.github/workflows/ci.yml`): `format:check`, `lint`, `build` cho cả backend và frontend. Check báo đỏ thì không merge được. Sửa nhanh lỗi định dạng bằng `npm run format`.

## 4. Lỗi thường gặp

**Cổng 5432 bị chiếm** (`npm run db:up` báo `port is already allocated` hoặc `bind: ... 5432`)

Thường do máy đã cài sẵn PostgreSQL và nó đang chạy. Kiểm tra bằng `netstat -ano | findstr :5432` (Windows). Chọn một trong hai cách:

- Tắt PostgreSQL cài sẵn: mở `services.msc`, tìm dịch vụ `postgresql-x64-...`, bấm Stop.
- Hoặc đổi cổng cho Docker: tạo file `.env` ở **thư mục gốc** repo với nội dung `POSTGRES_PORT=5433`, chạy lại `npm run db:up`, rồi sửa `DATABASE_URL` trong `backend/.env` thành `...@localhost:5433/quiz_app...`.

**Quên tạo file `.env`**

- Backend dừng ngay với lỗi `node: .env: not found`.
- Lệnh Prisma báo `The datasource.url property is required in your Prisma config file`.

Cách sửa: làm lại bước tạo `.env` từ `.env.example` ở mục 2.

**JWT_SECRET chưa được cấu hình hoặc quá ngắn**

Backend dừng khi khởi động với thông báo:

```text
JWT_SECRET chưa được cấu hình hoặc quá ngắn
```

Nguyên nhân: file `backend/.env` chưa có `JWT_SECRET`
hoặc giá trị có độ dài dưới 32 ký tự.

Cách sửa: tạo khóa bí mật bằng lệnh:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Sao chép kết quả vào `JWT_SECRET` trong `backend/.env`,
đảm bảo `JWT_EXPIRES_IN=7d` đã được cấu hình,
sau đó khởi động lại Backend.

**Docker chưa bật** (`failed to connect to the docker API ... dockerDesktopLinuxEngine`)

Mở Docker Desktop, đợi đến khi báo đang chạy rồi chạy lại lệnh.

**Đổi user hoặc mật khẩu database nhưng không có tác dụng**

PostgreSQL chỉ đọc các biến này ở lần chạy đầu tiên, sau đó dữ liệu đã nằm trong volume. Muốn làm lại từ đầu thì chạy `docker compose down -v` (**xóa toàn bộ dữ liệu** trong database dev) rồi `npm run db:up`.

## 5. Làm việc với database

`docs/database.md` là bản thiết kế của cả nhóm. Prisma schema phải luôn khớp với file này.

**Khi thêm hoặc sửa bảng, cột:**

1. Thêm hoặc sửa model trong `backend/prisma/schema.prisma`.
2. Cập nhật `docs/database.md` **trong cùng PR**.
3. Tạo migration và sinh lại Prisma Client:
   ```bash
   npm --prefix backend run prisma:migrate -- --name ten-thay-doi
   npm --prefix backend run prisma:generate
   ```
4. Commit cả thư mục migration mới trong `backend/prisma/migrations/`.

**Khi pull code về và thấy có migration mới** (thư mục `backend/prisma/migrations/` có thay đổi): chạy lại

```bash
npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:generate
```

Lưu ý:

- Từ Prisma 7, `prisma:migrate` **không còn tự sinh Prisma Client**, nên luôn chạy thêm `prisma:generate`.
- Prisma Client được sinh vào `backend/src/generated/prisma/`, thư mục này không commit.
- Không sửa file migration đã merge vào `main`. Cần đổi gì thì tạo migration mới.
- Prisma 7 cần driver adapter khi tạo `PrismaClient` (với PostgreSQL là `@prisma/adapter-pg`). Xem [tài liệu Prisma 7](https://www.prisma.io/docs/orm/v7).

### Dữ liệu mẫu (seed)

Chạy sau khi đã `prisma:migrate` và `prisma:generate`:

```bash
npm --prefix backend run prisma:seed
```

Script nằm ở `backend/prisma/seed.ts`, tạo sẵn:

| Dữ liệu   | Chi tiết                                                                                   |
| --------- | ------------------------------------------------------------------------------------------ |
| Tài khoản | `admin@example.com` / `Admin@345` (admin), `learner@example.com` / `Learner@345` (learner) |
| Môn học   | "Mạng máy tính", thuộc tài khoản learner                                                   |
| Câu hỏi   | 10 câu, mỗi câu 4 đáp án và đúng 1 đáp án đúng                                             |
| Đề        | "Đề ôn tập Mạng máy tính số 1", gồm cả 10 câu                                              |

Lưu ý:

- Chạy lại nhiều lần không lỗi. Tài khoản đã có thì giữ nguyên (kể cả mật khẩu đã đổi).
- Mỗi lần chạy sẽ **xóa và tạo lại** môn "Mạng máy tính" của learner, kèm câu hỏi và đề trong môn đó. Dữ liệu bạn tự thêm vào môn này sẽ mất, nên muốn giữ thì tạo môn khác.
- Vì tạo lại nên `id` của môn, câu hỏi và đề đổi sau mỗi lần chạy. Đừng ghi cứng các `id` này (trong Postman, frontend...).
- Prisma 7 **không tự chạy seed** sau `prisma:migrate`, phải chạy lệnh trên.
- Tài khoản mẫu chỉ dùng cho môi trường dev.

### Dữ liệu demo

Dùng cho buổi demo, để các trang lịch sử, thống kê và câu hay sai có sẵn số liệu. Chạy sau khi đã `prisma:migrate` và `prisma:generate`:

```bash
npm --prefix backend run demo:seed
```

Script nằm ở `backend/prisma/demo-seed.ts`, tạo sẵn cho tài khoản `demo@example.com` / `Demo@345` (learner):

| Dữ liệu     | Chi tiết                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Môn học     | "Mạng máy tính", "Cơ sở dữ liệu", "Lập trình JavaScript"                                                    |
| Câu hỏi     | 12 câu mỗi môn, có chủ đề, độ khó và giải thích                                                             |
| Đề          | Mỗi môn 2 đề: "Đề 1: Kiến thức cơ bản" (8 câu) và "Đề tổng hợp" (12 câu)                                    |
| Lượt đã nộp | 11 lượt ôn tập và thi thử trong 2 tuần gần nhất, mỗi môn có một chủ đề hay sai (IP, Chuẩn hóa, Bất đồng bộ) |
| Lượt dở     | 1 lượt ôn tập "Mạng máy tính - Đề tổng hợp" đã trả lời 3 câu, để demo "Làm tiếp"                            |

Lưu ý:

- Mỗi lần chạy sẽ **xóa toàn bộ** môn, đề, câu hỏi, lượt làm bài và lượt AI của tài khoản demo rồi tạo lại như ban đầu. Nên chạy lại ngay trước buổi demo. Dữ liệu của tài khoản khác không bị đụng tới.
- Mật khẩu và họ tên của tài khoản demo được đặt lại mỗi lần chạy.
- Ngày làm bài tính lùi từ lúc chạy lệnh, nên chạy lại là các lượt luôn nằm trong 2 tuần gần nhất.
- Không cần chạy `prisma:seed` trước; hai lệnh độc lập với nhau.

## 6. Chạy bản demo trên máy

Buổi demo chạy bản đã build thay cho `npm run dev`: không có hot reload, trang tải nhanh hơn và không tự khởi động lại giữa chừng. Mọi thứ chạy trên máy, chỉ phần AI cần Internet. Kịch bản demo nằm ở [`docs/demo.md`](docs/demo.md).

### Lần đầu trên máy demo

Làm đủ mục 2 (clone, cài thư viện, tạo `backend/.env` và `frontend/.env`, điền `JWT_SECRET`), cấu hình AI theo bước 5 của mục 2 và chạy thử lệnh `generate-questions` ở đó, rồi chạy:

```bash
npm run db:up                               # cần mở Docker Desktop trước
npm --prefix backend run prisma:deploy      # áp dụng migration
npm --prefix backend run prisma:generate    # sinh Prisma Client
npm --prefix backend run demo:seed          # nạp dữ liệu demo
npm run demo                                # build rồi chạy
```

Mở http://localhost:5173 và đăng nhập `demo@example.com` / `Demo@345`. Dừng bằng `Ctrl + C`.

### Trước mỗi buổi demo

1. Mở Docker Desktop, chạy `npm run db:up`.
2. Tắt `npm run dev` nếu đang chạy, vì bản demo dùng cùng cổng 3000 và 5173.
3. `npm --prefix backend run demo:seed` để đưa tài khoản demo về đúng dữ liệu ban đầu.
4. `npm run demo:start` (đã build từ lần trước) hoặc `npm run demo` (build lại).
5. Đăng nhập thử, mở trang Thống kê để chắc chắn có số liệu.

### Khi có bản mới trên `main`

```bash
git pull
npm install && npm install --prefix backend && npm install --prefix frontend
npm --prefix backend run prisma:deploy
npm --prefix backend run prisma:generate
npm --prefix backend run demo:seed
npm run demo
```

So `backend/.env.example` với `backend/.env` của máy demo; có biến mới thì thêm vào `.env`. File `.env` không bao giờ commit.

### Phương án dự phòng

- **Mất Internet:** mọi trang trừ AI vẫn chạy bình thường. Bỏ qua bước AI theo phần "Khi AI chậm hoặc lỗi" trong [`docs/demo.md`](docs/demo.md).
- **Máy demo hỏng:** chuẩn bị sẵn máy thứ hai làm đủ phần "Lần đầu trên máy demo" và chạy thử trước buổi demo.
- **`npm run demo:start` báo cổng đã bị dùng:** còn `npm run dev` hoặc một bản demo khác đang chạy. Tắt nó rồi chạy lại.
- **Đăng nhập báo lỗi máy chủ:** thường do database chưa bật. Mở Docker Desktop, chạy `npm run db:up` rồi tải lại trang.
