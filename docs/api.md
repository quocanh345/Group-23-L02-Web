# API – Website ôn tập và thi thử trắc nghiệm tích hợp AI

Hợp đồng API giữa frontend và backend: mỗi endpoint nhận gì, trả gì, lỗi gì.

- **Frontend** dựa vào đây để dựng giao diện với dữ liệu giả trước khi backend xong.
- **Backend** dựa vào đây để viết đúng đầu vào và đầu ra.
- Cách viết chung (định dạng response, mã lỗi, đặt tên đường dẫn) nằm ở [`api_convention.md`](api_convention.md). Đọc file đó trước.
- Tên trường khớp với [`database.md`](database.md) và `backend/prisma/schema.prisma`.

Muốn đổi một endpoint thì sửa file này trong cùng PR với code, để frontend và backend luôn thấy cùng một phiên bản.

## Mục lục

1. [Tổng quan](#1-tổng-quan): đăng nhập, quyền, giới hạn AI, mã lỗi, danh sách endpoint
2. [Đối tượng dữ liệu](#2-đối-tượng-dữ-liệu)
3. [Hệ thống và tài khoản](#3-hệ-thống-và-tài-khoản)
4. [Môn học](#4-môn-học)
5. [Câu hỏi](#5-câu-hỏi)
6. [Đề](#6-đề)
7. [Làm bài](#7-làm-bài)
8. [Thống kê](#8-thống-kê)
9. [AI](#9-ai)
10. [Quản trị](#10-quản-trị)

## Cách đọc tài liệu

- **[Giả định]**: quyết định nhóm chưa chốt. Đổi được, nhưng phải sửa ở mọi chỗ liên quan trong file.
- **Quyền**: một trong bốn mức ở mục 1, ví dụ "Chủ sở hữu".
- **Lỗi**: viết đủ `HTTP + code` khi có mã lỗi riêng (`409 EMAIL_TAKEN`). Các lỗi chung viết tắt bằng số HTTP; mã `code` tương ứng xem bảng ở [`api_convention.md` mục 5](api_convention.md#5-mã-trạng-thái-và-mã-lỗi): `400` là `VALIDATION_ERROR`, `401` là `UNAUTHENTICATED`, `403` là `FORBIDDEN`, `404` là `NOT_FOUND`.
- **"kèm `meta`"**: response dạng danh sách có phân trang, xem [`api_convention.md` mục 4](api_convention.md#4-định-dạng-response).
- Ví dụ JSON trong file có thể **rút gọn**: chỉ giữ các trường cần minh họa.

---

## 1. Tổng quan

### Đăng nhập [Giả định]

Nhóm chốt cách đăng nhập ở issue #8. Hiện tài liệu giả định:

- Đăng nhập thành công thì server đặt cookie **`access_token`** chứa JWT, với `HttpOnly`, `SameSite=Lax`, `Secure` khi chạy production. Hết hạn sau 7 ngày.
- Trình duyệt tự gửi cookie ở mọi request; frontend không tự lưu token.
- Không cần thêm bảng nào trong database.
- Ở mỗi request cần đăng nhập, server còn kiểm tra trong database: tài khoản còn tồn tại, chưa bị khóa, và phiên chưa bị thu hồi (`sessionVersion` trong JWT khớp với `users.session_version`). Sai một trong ba điều kiện thì trả `401 UNAUTHENTICATED` và xóa cookie. Khóa tài khoản sẽ thu hồi mọi phiên đang mở (xem [mục 10](#10-quản-trị)).
- Vai trò cũng được đọc lại từ database ở mỗi request, nên đổi vai trò có hiệu lực ngay, không cần đăng nhập lại.

Nếu nhóm chọn header `Authorization: Bearer <token>` thay cho cookie, chỉ phần này và các endpoint ở mục 3 thay đổi: server trả token trong body, frontend tự lưu và gửi kèm ở mỗi request.

### Quyền truy cập

| Mức            | Ý nghĩa                                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Công khai**  | Không cần đăng nhập                                                                                              |
| **Đăng nhập**  | Phải đăng nhập                                                                                                   |
| **Chủ sở hữu** | Phải đăng nhập và là chủ môn học chứa tài nguyên (hoặc chủ lượt làm bài). Không phải chủ thì trả `404 NOT_FOUND` |
| **Admin**      | `role = admin`                                                                                                   |

Ứng dụng là công cụ ôn tập cá nhân: mỗi người chỉ thấy và làm việc với môn học, câu hỏi, đề, lượt làm bài của chính mình. Admin cũng **không** xem được dữ liệu học tập của người khác qua các API này.

### Giới hạn lượt AI [Giả định]

Nhóm chốt con số này ở issue #9. Hiện tài liệu giả định:

- Mỗi người **20 lượt/ngày**, đọc từ biến môi trường `AI_DAILY_LIMIT` (thêm vào `backend/.env.example` khi làm phần này).
- "Ngày" tính theo giờ Việt Nam: đặt lại lúc 00:00 `Asia/Ho_Chi_Minh` (tức 17:00 UTC hôm trước).
- Mỗi request AI thành công ghi một dòng `ai_usage`. Request bị lỗi phía AI không bị tính.

### Mã lỗi riêng của dự án

Bổ sung cho bảng mã lỗi chung ở [`api_convention.md` mục 5](api_convention.md#5-mã-trạng-thái-và-mã-lỗi). Khi đã có mã riêng thì dùng mã riêng, không dùng mã chung `CONFLICT`.

| HTTP | `code`                      | Khi nào                                                           |
| ---- | --------------------------- | ----------------------------------------------------------------- |
| 409  | `EMAIL_TAKEN`               | Đăng ký bằng email đã tồn tại                                     |
| 409  | `ATTEMPT_ALREADY_SUBMITTED` | Lưu câu trả lời hoặc nộp bài cho lượt đã nộp                      |
| 409  | `TIME_EXPIRED`              | Lưu câu trả lời khi đã hết giờ thi                                |
| 409  | `EMPTY_QUESTION_SET`        | Bắt đầu làm, bật chia sẻ hoặc lưu bản sao một đề không có câu nào |
| 409  | `NO_WRONG_QUESTIONS`        | Tạo đề ôn khi chưa có câu sai nào                                 |
| 409  | `CANNOT_CHANGE_OWN_ROLE`    | Admin tự đổi vai trò của chính mình                               |
| 403  | `ACCOUNT_LOCKED`            | Đăng nhập đúng mật khẩu vào tài khoản bị khóa                     |
| 409  | `CANNOT_CHANGE_OWN_STATUS`  | Admin tự khóa hoặc mở khóa chính mình                             |
| 409  | `LAST_ACTIVE_ADMIN`         | Khóa hoặc hạ vai trò admin đang hoạt động cuối cùng                                    |
| 400  | `INVALID_RESET_TOKEN`       | Mã đặt lại mật khẩu sai, hết hạn hoặc đã dùng                                          |
| 429  | `TOO_MANY_REQUESTS`         | Gửi quá nhiều yêu cầu (đăng ký/đăng nhập, quên/đặt lại mật khẩu, xem/lưu đề chia sẻ) |

Hai mã lỗi của phần AI (`429 AI_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`) nằm trong bảng chung ở `api_convention.md`.

### Danh sách endpoint

| Phương thức          | Đường dẫn                                 | Quyền                | Mô tả                                                                          |
| -------------------- | ----------------------------------------- | -------------------- | ------------------------------------------------------------------------------ |
| GET                  | `/api/health`                             | Công khai            | Kiểm tra server và database                                                    |
| **Tài khoản**        |                                           |                      |                                                                                |
| POST                 | `/api/auth/register`                      | Công khai            | Đăng ký                                                                        |
| POST                 | `/api/auth/login`                         | Công khai            | Đăng nhập                                                                      |
| GET                  | `/api/auth/google`                        | Công khai            | Bắt đầu đăng nhập bằng Google (chuyển trang)                                   |
| GET                  | `/api/auth/google/callback`               | Công khai            | Google chuyển về sau khi chọn tài khoản                                        |
| POST                 | `/api/auth/logout`                        | Đăng nhập            | Đăng xuất                                                                      |
| GET                  | `/api/auth/me`                            | Đăng nhập            | Người đang đăng nhập                                                           |
| PATCH                | `/api/auth/me`                            | Đăng nhập            | Cập nhật tên hiển thị của người đang đăng nhập                                 |
| POST                 | `/api/auth/change-password`               | Đăng nhập            | Đổi mật khẩu                                                                   |
| POST                 | `/api/auth/forgot-password`               | Công khai            | Gửi email đặt lại mật khẩu                                                     |
| POST                 | `/api/auth/reset-password`                | Công khai            | Đặt mật khẩu mới bằng mã trong email                                           |
| **Môn học**          |                                           |                      |                                                                                |
| GET                  | `/api/subjects`                           | Đăng nhập            | Danh sách môn của mình                                                         |
| POST                 | `/api/subjects`                           | Đăng nhập            | Tạo môn                                                                        |
| GET                  | `/api/subjects/:id`                       | Chủ sở hữu           | Chi tiết môn                                                                   |
| PATCH                | `/api/subjects/:id`                       | Chủ sở hữu           | Sửa môn                                                                        |
| DELETE               | `/api/subjects/:id`                       | Chủ sở hữu           | Xóa môn                                                                        |
| **Câu hỏi**          |                                           |                      |                                                                                |
| GET                  | `/api/subjects/:subjectId/questions`      | Chủ sở hữu           | Ngân hàng câu hỏi của môn                                                      |
| POST                 | `/api/subjects/:subjectId/questions`      | Chủ sở hữu           | Thêm một câu                                                                   |
| POST                 | `/api/subjects/:subjectId/questions/bulk` | Chủ sở hữu           | Thêm nhiều câu một lần                                                         |
| POST                 | `/api/questions/parse`                    | Đăng nhập            | Tách văn bản thành câu hỏi (không lưu)                                         |
| GET                  | `/api/questions/:id`                      | Chủ sở hữu           | Chi tiết câu                                                                   |
| PATCH                | `/api/questions/:id`                      | Chủ sở hữu           | Sửa câu, kể cả đáp án và hình minh họa                                         |
| DELETE               | `/api/questions/:id`                      | Chủ sở hữu           | Xóa câu                                                                        |
| **Đề**               |                                           |                      |                                                                                |
| GET                  | `/api/subjects/:subjectId/question-sets`  | Chủ sở hữu           | Danh sách đề của môn                                                           |
| POST                 | `/api/subjects/:subjectId/question-sets`  | Chủ sở hữu           | Tạo đề từ câu có sẵn                                                           |
| GET                  | `/api/question-sets/:id`                  | Chủ sở hữu           | Chi tiết đề kèm câu hỏi                                                        |
| PATCH                | `/api/question-sets/:id`                  | Chủ sở hữu           | Sửa tên, danh sách câu                                                         |
| DELETE               | `/api/question-sets/:id`                  | Chủ sở hữu           | Xóa đề                                                                         |
| POST                 | `/api/question-sets/:id/share`            | Chủ sở hữu           | Bật chia sẻ hoặc tạo lại mã chia sẻ cho đề                                     |
| DELETE               | `/api/question-sets/:id/share`            | Chủ sở hữu           | Tắt chia sẻ đề                                                                 |
| GET                  | `/api/shared-sets/:code`                  | Đăng nhập            | Xem trước thông tin và tối đa 5 câu của đề chia sẻ (ẩn đáp án đúng)            |
| POST                 | `/api/shared-sets/:code/clone`            | Đăng nhập            | Lưu bản sao độc lập của đề chia sẻ vào tài khoản                               |
| **Làm bài**          |                                           |                      |                                                                                |
| POST                 | `/api/attempts`                           | Chủ sở hữu (của đề)  | Bắt đầu ôn tập hoặc thi thử                                                    |
| GET                  | `/api/attempts`                           | Đăng nhập            | Lịch sử làm bài                                                                |
| GET                  | `/api/attempts/:id`                       | Chủ sở hữu           | Chi tiết lượt làm bài                                                          |
| POST                 | `/api/attempts/:id/answers`               | Chủ sở hữu           | Lưu câu trả lời cho một câu                                                    |
| POST                 | `/api/attempts/:id/submit`                | Chủ sở hữu           | Nộp bài                                                                        |
| **Thống kê**         |                                           |                      |                                                                                |
| GET                  | `/api/stats/overview`                     | Đăng nhập            | Tổng quan kết quả, theo chủ đề                                                 |
| GET                  | `/api/stats/today`                        | Đăng nhập            | Số đề tạo, số câu đã làm và lượt nộp hôm nay                                   |
| GET                  | `/api/stats/wrong-questions`              | Đăng nhập            | Danh sách câu hay sai                                                          |
| **AI**               |                                           |                      |                                                                                |
| GET                  | `/api/ai/quota`                           | Đăng nhập            | Số lượt AI còn lại hôm nay                                                     |
| POST                 | `/api/ai/generate-questions`              | Đăng nhập            | AI sinh câu hỏi từ tài liệu (bản nháp, không lưu)                              |
| POST                 | `/api/ai/solve`                           | Chủ sở hữu (của câu) | AI giải một câu, kèm giải thích                                                |
| POST                 | `/api/ai/solve-batch`                     | Chủ sở hữu (mọi câu) | AI giải một nhóm 1–10 câu đã lưu trong một lượt gọi                            |
| POST                 | `/api/ai/solve-drafts`                    | Đăng nhập            | AI đề xuất đáp án cho nhóm 1–10 câu hỏi nháp chưa lưu                          |
| POST                 | `/api/ai/review-sets`                     | Chủ sở hữu (của môn) | Tạo đề ôn từ câu sai, có thể kèm câu mới do AI sinh                            |
| GET                  | `/api/ai/solutions`                       | Chủ sở hữu           | Lấy lời giải AI đã lưu còn khớp phiên bản câu hỏi (theo đề hoặc danh sách câu) |
| **Kế hoạch học tập** |                                           |                      |                                                                                |
| GET                  | `/api/study-tasks`                        | Đăng nhập            | Danh sách công việc trong thời gian biểu                                       |
| POST                 | `/api/study-tasks`                        | Đăng nhập            | Tạo công việc học tập mới                                                      |
| PATCH                | `/api/study-tasks/:id`                    | Chủ sở hữu           | Cập nhật nội dung, giờ hoặc trạng thái hoàn thành                              |
| DELETE               | `/api/study-tasks/:id`                    | Chủ sở hữu           | Xóa công việc học tập                                                          |
| **Quản trị**         |                                           |                      |                                                                                |
| GET                  | `/api/admin/users`                        | Admin                | Danh sách người dùng                                                           |
| PATCH                | `/api/admin/users/:id`                    | Admin                | Đổi vai trò người dùng                                                         |
| PATCH                | `/api/admin/users/:id/status`             | Admin                | Khóa hoặc mở khóa tài khoản                                                    |
| GET                  | `/api/admin/stats/overview`               | Admin                | Tổng quan số liệu toàn hệ thống cho Dashboard Admin                            |
| GET                  | `/api/admin/stats/ai-usage`               | Admin                | Thống kê lượt sử dụng AI theo ngày và chức năng                                |

---

## 2. Đối tượng dữ liệu

### User

| Trường    | Kiểu                     | Ghi chú                                |
| --------- | ------------------------ | -------------------------------------- |
| id        | number                   |                                        |
| email     | string                   |                                        |
| fullName  | string                   |                                        |
| role      | `"learner"` \| `"admin"` |                                        |
| status    | `"active"` \| `"locked"` | Tài khoản bị khóa không đăng nhập được |
| createdAt | string (ISO)             |                                        |

Không bao giờ có `passwordHash`, `googleId` hay `sessionVersion`.

### Subject

| Trường           | Kiểu           | Ghi chú       |
| ---------------- | -------------- | ------------- |
| id               | number         |               |
| name             | string         |               |
| description      | string \| null |               |
| questionCount    | number         | Server tự đếm |
| questionSetCount | number         | Server tự đếm |
| createdAt        | string (ISO)   |               |

### Option

| Trường    | Kiểu    | Ghi chú                              |
| --------- | ------- | ------------------------------------ |
| id        | number  |                                      |
| content   | string  |                                      |
| isCorrect | boolean |                                      |
| position  | number  | Bắt đầu từ 1, theo thứ tự A, B, C... |

### Question

| Trường               | Kiểu                               | Ghi chú                                         |
| -------------------- | ---------------------------------- | ----------------------------------------------- |
| id                   | number                             |                                                 |
| subjectId            | number                             |                                                 |
| content              | string                             |                                                 |
| explanation          | string \| null                     |                                                 |
| topic                | string \| null                     |                                                 |
| difficulty           | `"easy"` \| `"medium"` \| `"hard"` |                                                 |
| source               | `"manual"` \| `"ai"`               |                                                 |
| sourceExcerpt        | string \| null                     | Đoạn trích tài liệu làm căn cứ (câu do AI sinh) |
| options              | Option[]                           | Sắp theo `position`                             |
| createdAt, updatedAt | string (ISO)                       |                                                 |

### QuestionInput

Dùng khi gửi câu hỏi lên (tạo, tạo nhiều, sửa) và khi server trả bản nháp.

| Trường      | Kiểu                                        | Bắt buộc | Ràng buộc                                                                                                        |
| ----------- | ------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| content     | string                                      | có       | 1–5000 ký tự                                                                                                     |
| explanation | string \| null                              | không    | Tối đa 5000 ký tự                                                                                                |
| topic       | string \| null                              | không    | Tối đa 100 ký tự                                                                                                 |
| difficulty  | `"easy"` \| `"medium"` \| `"hard"`          | không    | Mặc định `medium`                                                                                                |
| options     | `{ content: string, isCorrect: boolean }[]` | có       | 2–6 phần tử; `content` 1–1000 ký tự; **đúng 1** phần tử `isCorrect: true`. Thứ tự trong mảng chính là `position` |

### QuestionSetSummary

| Trường        | Kiểu                               | Ghi chú                                          |
| ------------- | ---------------------------------- | ------------------------------------------------ |
| id            | number                             |                                                  |
| subjectId     | number                             |                                                  |
| title         | string                             |                                                  |
| type          | `"manual"` \| `"ai"` \| `"review"` |                                                  |
| shareCode     | string \| null                     | Mã chia sẻ hiện tại, `null` nếu chưa bật chia sẻ |
| sharedAt      | string (ISO) \| null               | Thời điểm bật/đổi mã chia sẻ gần nhất            |
| questionCount | number                             |                                                  |
| createdAt     | string (ISO)                       |                                                  |

### QuestionSet

`QuestionSetSummary` cộng thêm:

| Trường    | Kiểu                                  | Ghi chú                      |
| --------- | ------------------------------------- | ---------------------------- |
| questions | `(Question & { position: number })[]` | Sắp theo `position` trong đề |

### AttemptSummary

| Trường       | Kiểu                             | Ghi chú                                           |
| ------------ | -------------------------------- | ------------------------------------------------- |
| id           | number                           |                                                   |
| set          | `{ id, subjectId, title, type }` |                                                   |
| mode         | `"practice"` \| `"exam"`         |                                                   |
| status       | `"in_progress"` \| `"submitted"` | Server tính từ `submittedAt`                      |
| timeLimitSec | number \| null                   | `null` với `practice`                             |
| startedAt    | string (ISO)                     |                                                   |
| submittedAt  | string (ISO) \| null             |                                                   |
| score        | number \| null                   | Thang 10, 2 chữ số thập phân. `null` khi chưa nộp |

### AttemptQuestion

Một câu trong lượt làm bài.

| Trường                     | Kiểu                          | Có khi nào                        |
| -------------------------- | ----------------------------- | --------------------------------- |
| id                         | number                        | Luôn có                           |
| position                   | number                        | Luôn có                           |
| content, topic, difficulty |                               | Luôn có                           |
| options                    | `{ id, content, position }[]` | Luôn có. **Không có `isCorrect`** |
| selectedOptionId           | number \| null                | Luôn có; `null` nếu chưa chọn     |
| isCorrect                  | boolean                       | Chỉ khi **được phép xem đáp án**  |
| correctOptionId            | number                        | Chỉ khi được phép xem đáp án      |
| explanation                | string \| null                | Chỉ khi được phép xem đáp án      |

**Được phép xem đáp án** khi: lượt đã nộp, **hoặc** chế độ `practice` và câu đó đã được trả lời.
Câu **đã được trả lời** là câu đã có câu trả lời lưu trong lượt, kể cả khi sau đó bỏ chọn.
Ở chế độ `exam` chưa nộp, ba trường cuối **không xuất hiện** trong response (không phải `null`, mà là không có).

### AttemptDetail

`AttemptSummary` cộng thêm:

| Trường         | Kiểu              | Ghi chú                                                                                        |
| -------------- | ----------------- | ---------------------------------------------------------------------------------------------- |
| remainingSec   | number \| null    | Chỉ với `exam` chưa nộp: số giây còn lại, server tính, không âm. Các trường hợp khác là `null` |
| questions      | AttemptQuestion[] | Sắp theo `position`                                                                            |
| correctCount   | number \| null    | Chỉ khi đã nộp                                                                                 |
| totalQuestions | number            |                                                                                                |

### AiQuota

| Trường    | Kiểu         |
| --------- | ------------ |
| limit     | number       |
| used      | number       |
| remaining | number       |
| resetsAt  | string (ISO) |

---

## 3. Hệ thống và tài khoản

### Kiểm tra hệ thống

`GET /api/health` · Quyền: **Công khai**

**200 OK**

```json
{ "data": { "status": "ok", "database": "ok" } }
```

Database không kết nối được thì trả `503` với `{ "data": { "status": "error", "database": "error" } }`. Đây là ngoại lệ duy nhất không dùng định dạng `error`, vì công cụ giám sát đọc trực tiếp trường `status`.

---

### Đăng ký

`POST /api/auth/register` · Quyền: **Công khai**

**Body**

| Trường   | Kiểu   | Bắt buộc | Ràng buộc                                                                                |
| -------- | ------ | -------- | ---------------------------------------------------------------------------------------- |
| email    | string | có       | Đúng định dạng, tối đa 255 ký tự. Server chuyển về chữ thường và bỏ khoảng trắng hai đầu |
| password | string | có       | 8–72 ký tự                                                                               |
| fullName | string | có       | 1–100 ký tự                                                                              |

**201 Created**: trả `User`, đặt cookie đăng nhập luôn.

**Lỗi:** `400 VALIDATION_ERROR`, `409 EMAIL_TAKEN`, `429 TOO_MANY_REQUESTS`

`role` luôn là `learner`. Body có gửi `role` thì bỏ qua. Giới hạn tối đa **10 yêu cầu mỗi IP trong 15 phút** (vượt thì trả `429` kèm header `Retry-After`).

---

### Đăng nhập

`POST /api/auth/login` · Quyền: **Công khai**

**Body:** `email` (string, bắt buộc), `password` (string, bắt buộc)

**200 OK**: trả `User`, đặt cookie.

**Lỗi:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 ACCOUNT_LOCKED`, `429 TOO_MANY_REQUESTS`

Sai email hay sai mật khẩu đều trả cùng một lỗi `401`, thông điệp "Email hoặc mật khẩu không đúng". Tài khoản chỉ đăng nhập bằng Google (chưa có mật khẩu) cũng trả lỗi này.

Tài khoản bị khóa: đúng mật khẩu thì trả `403 ACCOUNT_LOCKED` và không đặt cookie; sai mật khẩu vẫn trả `401` như trên, để người không biết mật khẩu không dò được tài khoản nào đang bị khóa.

Giới hạn trong 15 phút: tối đa **30 yêu cầu mỗi IP** và **10 yêu cầu mỗi email**. Vượt thì trả `429` kèm header `Retry-After`.

---

### Đăng nhập bằng Google

Hai endpoint dưới đây do **trình duyệt mở trực tiếp**, không gọi bằng `fetch`, và luôn trả `302` (chuyển trang) thay vì JSON. Luồng là OAuth 2.0 Authorization Code kèm PKCE; cách cấu hình xem README mục 2, bước 6.

**Bước 1:** `GET /api/auth/google?redirect=<đường dẫn>` · Quyền: **Công khai**

| Tham số    | Bắt buộc | Ghi chú                                                                                                   |
| ---------- | -------- | --------------------------------------------------------------------------------------------------------- |
| `redirect` | không    | Trang mở sau khi đăng nhập xong. Chỉ nhận đường dẫn nội bộ dạng `/...`; giá trị khác thì dùng `/subjects` |

- Đặt cookie tạm `oauth_google` (HttpOnly, đường dẫn `/api/auth/google`, 10 phút) chứa `state` và mã PKCE.
- `302` tới trang chọn tài khoản của Google.

**Bước 2:** `GET /api/auth/google/callback` · Quyền: **Công khai**

Google tự chuyển về đây kèm `code` và `state`. Server kiểm tra `state` với cookie tạm, đổi `code` lấy thông tin tài khoản Google, rồi xử lý tài khoản như sau:

| Trường hợp                                             | Kết quả                                                                          |
| ------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Tài khoản Google đã liên kết                           | Đăng nhập vào tài khoản đó                                                       |
| Email trùng tài khoản có sẵn, Google đã xác minh email | Gộp: gắn Google vào tài khoản đó; mật khẩu cũ (nếu có) vẫn dùng được             |
| Email chưa có trong hệ thống                           | Tạo tài khoản mới: `role = learner`, không có mật khẩu, `fullName` lấy từ Google |
| Tài khoản (đã liên kết hoặc trùng email) đang bị khóa  | Từ chối với mã `account_locked`, không gắn Google vào tài khoản đó               |

Thành công: đặt cookie `access_token` như đăng nhập thường, rồi `302` về `{CORS_ORIGIN}{redirect}`.

Thất bại: `302` về `{CORS_ORIGIN}/login?oauthError=<mã>`:

| Mã                 | Khi nào                                             |
| ------------------ | --------------------------------------------------- |
| `not_configured`   | Server chưa cấu hình đủ 3 biến `GOOGLE_*`           |
| `cancelled`        | Người dùng bấm Hủy ở trang Google                   |
| `invalid_state`    | Cookie tạm hết hạn, bị mất, hoặc `state` không khớp |
| `email_unverified` | Google chưa xác minh email, mà email chưa liên kết  |
| `account_conflict` | Email đã gắn với một tài khoản Google khác          |
| `account_locked`   | Tài khoản bị khóa                                   |
| `failed`           | Gọi Google lỗi, quá 10 giây, hoặc lỗi khác          |

---

### Đăng xuất

`POST /api/auth/logout` · Quyền: **Đăng nhập**

**204 No Content**: xóa cookie.

**Lỗi:** `401 UNAUTHENTICATED`

---

### Người đang đăng nhập

`GET /api/auth/me` · Quyền: **Đăng nhập**

**200 OK**: trả `User`.

**Lỗi:** `401 UNAUTHENTICATED`

---

### Cập nhật tên hiển thị

`PATCH /api/auth/me` · Quyền: **Đăng nhập**

Chỉ cập nhật tên hiển thị của người đang đăng nhập.

**Body**

| Trường   | Kiểu   | Bắt buộc | Quy tắc                                     |
| -------- | ------ | -------- | ------------------------------------------- |
| fullName | string | có       | 1–100 ký tự sau khi bỏ khoảng trắng hai đầu |

Các trường khác như `id`, `email`, `role` được bỏ qua nếu gửi kèm.

**200 OK**: trả `User` sau khi cập nhật, cùng dạng với `GET /api/auth/me`.

**Lỗi:** `400 VALIDATION_ERROR` (`details[].field` là `fullName`),
`401 UNAUTHENTICATED`

---

### Đổi mật khẩu

`POST /api/auth/change-password` · Quyền: **Đăng nhập**

Đổi mật khẩu của tài khoản đang đăng nhập.

**Body**

```json
{
  "currentPassword": "Password123",
  "newPassword": "Password456"
}
```

| Trường            | Kiểu   | Bắt buộc | Ghi chú                                                         |
| ----------------- | ------ | -------- | --------------------------------------------------------------- |
| `currentPassword` | string | Có       | Mật khẩu hiện tại, không vượt quá 72 byte                       |
| `newPassword`     | string | Có       | Tối thiểu 8 ký tự, tối đa 72 byte UTF-8, khác mật khẩu hiện tại |

**204 No Content**: đổi mật khẩu thành công, không có body.

**Lỗi:**

- `400 VALIDATION_ERROR`: dữ liệu không hợp lệ.
  - `field: "currentPassword"` khi mật khẩu hiện tại không đúng, hoặc tài khoản chỉ đăng nhập bằng Google nên chưa có mật khẩu ("Tài khoản này đăng nhập bằng Google, chưa có mật khẩu").
  - `field: "newPassword"` khi mật khẩu mới không đạt yêu cầu hoặc trùng mật khẩu hiện tại.
- `401 UNAUTHENTICATED`: chưa đăng nhập, phiên đăng nhập không hợp lệ hoặc tài khoản không còn tồn tại.

**Ví dụ lỗi 400**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu không hợp lệ",
    "details": [
      {
        "field": "currentPassword",
        "message": "Mật khẩu hiện tại không đúng"
      }
    ]
  }
}
```

**Lưu ý:** Sau khi đổi mật khẩu, người dùng có thể đăng nhập bằng mật khẩu mới.
Server tăng `session_version` và cấp lại cookie mới cho phiên hiện tại; mọi phiên
đang mở trên thiết bị khác bị thu hồi ngay lập tức (`401 UNAUTHENTICATED`).

---

### Quên mật khẩu

`POST /api/auth/forgot-password` · Quyền: **Công khai**

Gửi email hướng dẫn đặt lại mật khẩu. Cần cấu hình gửi email (README bước 7).

**Body:** `email` (string, bắt buộc, cùng quy tắc với đăng nhập)

```json
{ "email": "an@example.com" }
```

**200 OK**: luôn trả cùng một câu, dù email có tài khoản hay không:

```json
{
  "data": {
    "message": "Nếu email này đã đăng ký, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư, kể cả thư rác."
  }
}
```

| Email thuộc                         | Email được gửi                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Tài khoản có mật khẩu               | Liên kết `{CORS_ORIGIN}/reset-password?token=<mã>`, hiệu lực **15 phút**, dùng một lần |
| Tài khoản chỉ đăng nhập bằng Google | Hướng dẫn bấm "Đăng nhập bằng Google", kèm liên kết tới `/login`; không có mã          |
| Không có tài khoản                  | Không gửi gì                                                                           |

- Không để lộ email có tài khoản hay không: cùng nội dung, và mọi phản hồi `200` đều mất khoảng 0,6 giây. Email được gửi sau khi trả lời, nên lỗi gửi mail (chưa cấu hình, sai mật khẩu SMTP...) không làm đổi phản hồi; lỗi chỉ ghi vào log backend, không kèm mã hay liên kết.
- Gửi lại thì mã cũ hết hiệu lực, chỉ liên kết mới nhất dùng được.
- Tài khoản bị khóa vẫn nhận được liên kết, nhưng đặt lại mật khẩu không mở khóa.
- Giới hạn trong 15 phút: tối đa **10 yêu cầu mỗi IP** và **3 yêu cầu mỗi email** (tính cả email không có tài khoản). Vượt thì trả `429` kèm header `Retry-After` (số giây cần chờ). Bộ đếm nằm trong bộ nhớ backend, khởi động lại backend thì đếm lại.

**Lỗi:** `400 VALIDATION_ERROR` (`field: "email"`), `429 TOO_MANY_REQUESTS`

---

### Đặt lại mật khẩu

`POST /api/auth/reset-password` · Quyền: **Công khai**

Trang `/reset-password` của frontend lấy `token` trên URL của liên kết trong email rồi gửi lên cùng mật khẩu mới.

**Body**

```json
{
  "token": "<mã trong liên kết>",
  "newPassword": "Password456"
}
```

| Trường        | Kiểu   | Bắt buộc | Ghi chú                                       |
| ------------- | ------ | -------- | --------------------------------------------- |
| `token`       | string | Có       | Mã trong liên kết, tối đa 200 ký tự           |
| `newPassword` | string | Có       | Cùng quy tắc với đăng ký: 8 ký tự đến 72 byte |

**204 No Content**: đặt mật khẩu thành công, không có body.

- **Không đăng nhập hộ**: không đặt cookie, người dùng tự đăng nhập bằng mật khẩu mới.
- Mọi phiên đang mở của tài khoản bị thu hồi (đăng xuất khỏi mọi thiết bị), các mã khác của tài khoản hết hiệu lực.
- Không đổi trạng thái khóa: tài khoản đang bị khóa vẫn bị khóa.
- Hai yêu cầu cùng một mã gửi cùng lúc: chỉ một yêu cầu thành công, yêu cầu kia nhận `400 INVALID_RESET_TOKEN`.
- Giới hạn 20 yêu cầu mỗi IP trong 15 phút.

**Lỗi:**

- `400 VALIDATION_ERROR`: thiếu `token` hoặc mật khẩu mới không đạt yêu cầu (`field: "newPassword"`).
- `400 INVALID_RESET_TOKEN`: mã sai, hết hạn hoặc đã dùng ("Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được dùng"). Frontend nên cho xin liên kết mới.
- `429 TOO_MANY_REQUESTS`

---

## 4. Môn học

### Danh sách môn

`GET /api/subjects` · Quyền: **Đăng nhập**

Chỉ trả môn do người đang đăng nhập tạo.

**Query**

| Tham số        | Mặc định     | Ghi chú                                              |
| -------------- | ------------ | ---------------------------------------------------- |
| page, pageSize | 1, 20        |                                                      |
| q              |              | Tìm trong `name`                                     |
| sort           | `-createdAt` | Cho phép: `name`, `-name`, `createdAt`, `-createdAt` |

**200 OK**: `data` là `Subject[]`, kèm `meta`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`

---

### Tạo môn

`POST /api/subjects` · Quyền: **Đăng nhập**

**Body**

| Trường      | Kiểu           | Bắt buộc | Ràng buộc         |
| ----------- | -------------- | -------- | ----------------- |
| name        | string         | có       | 1–150 ký tự       |
| description | string \| null | không    | Tối đa 2000 ký tự |

**201 Created**: trả `Subject` (`questionCount` và `questionSetCount` bằng 0).

**Lỗi:** `400 VALIDATION_ERROR`, `401`

---

### Chi tiết môn

`GET /api/subjects/:id` · Quyền: **Chủ sở hữu**

**200 OK**: trả `Subject`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`

---

### Sửa môn

`PATCH /api/subjects/:id` · Quyền: **Chủ sở hữu**

**Body:** `name`, `description`, như khi tạo nhưng đều không bắt buộc. Gửi `description: null` để xóa mô tả.

**200 OK**: trả `Subject`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`

---

### Xóa môn

`DELETE /api/subjects/:id` · Quyền: **Chủ sở hữu**

Xóa luôn toàn bộ câu hỏi, đề và lịch sử làm bài của môn. Frontend phải hỏi xác nhận trước khi gọi.

**204 No Content**

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

## 5. Câu hỏi

### Ngân hàng câu hỏi của môn

`GET /api/subjects/:subjectId/questions` · Quyền: **Chủ sở hữu**

**Query**

| Tham số        | Mặc định     | Ghi chú                                                        |
| -------------- | ------------ | -------------------------------------------------------------- |
| page, pageSize | 1, 20        |                                                                |
| q              |              | Tìm trong `content`                                            |
| topic          |              | Chủ đề chứa chuỗi này, không phân biệt hoa thường              |
| difficulty     |              | `easy` \| `medium` \| `hard`                                   |
| source         |              | `manual` \| `ai`                                               |
| sort           | `-createdAt` | Cho phép: `createdAt`, `-createdAt`, `updatedAt`, `-updatedAt` |

**200 OK**: `data` là `Question[]`, kèm `meta`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND` (môn không tồn tại hoặc không phải của mình)

---

### Thêm một câu

`POST /api/subjects/:subjectId/questions` · Quyền: **Chủ sở hữu**

**Body:** `QuestionInput`. `source` luôn là `manual`.

**Ví dụ request**

```json
{
  "content": "TCP là giao thức thuộc loại nào?",
  "explanation": "TCP thiết lập kết nối trước khi truyền dữ liệu.",
  "topic": "Tầng giao vận",
  "difficulty": "easy",
  "options": [
    { "content": "Không kết nối", "isCorrect": false },
    { "content": "Hướng kết nối", "isCorrect": true },
    { "content": "Quảng bá", "isCorrect": false },
    { "content": "Mã hóa", "isCorrect": false }
  ]
}
```

**201 Created**: trả `Question`.

**Lỗi:** `400 VALIDATION_ERROR` (gồm trường hợp không có hoặc có nhiều hơn một đáp án đúng, khi đó `details` chỉ ra `field: "options"`), `401`, `404 NOT_FOUND`

Câu hỏi và các đáp án được tạo trong **cùng một giao dịch**: lỗi giữa chừng thì không có gì được lưu.

---

### Thêm nhiều câu một lần

`POST /api/subjects/:subjectId/questions/bulk` · Quyền: **Chủ sở hữu**

Dùng sau khi tách văn bản (`/api/questions/parse`) hoặc sau khi AI sinh bản nháp (`/api/ai/generate-questions`) và người dùng đã duyệt, sửa.

**Body**

| Trường    | Kiểu                                              | Bắt buộc | Ràng buộc                                                                    |
| --------- | ------------------------------------------------- | -------- | ---------------------------------------------------------------------------- |
| questions | `(QuestionInput & { source?, sourceExcerpt? })[]` | có       | 1–100 phần tử. `source` mặc định `manual`; `sourceExcerpt` tối đa 2000 ký tự |

**201 Created**: `data` gồm `createdCount` (số câu đã tạo) và `questions` (`Question[]`, cùng thứ tự với mảng gửi lên).

```json
{
  "data": {
    "createdCount": 12,
    "questions": [{ "id": 31, "content": "...", "options": [] }]
  }
}
```

**Lỗi:** `400 VALIDATION_ERROR` (`details[].field` dạng `questions[3].options`), `401`, `404 NOT_FOUND`

Tất cả hoặc không gì cả: một câu sai thì không lưu câu nào.

---

### Tách văn bản thành câu hỏi

`POST /api/questions/parse` · Quyền: **Đăng nhập**

Tách theo quy tắc cố định, **không dùng AI**, **không lưu** gì vào database, không tính lượt AI. Mã nguồn: `backend/src/modules/questions/question.parser.ts`.

**Định dạng cơ bản**

```
Câu 1: TCP là giao thức thuộc loại nào?
A. Không kết nối
B. Hướng kết nối
C. Quảng bá
D. Mã hóa
Đáp án: B
Giải thích: TCP thiết lập kết nối trước khi truyền dữ liệu.
```

**Các định dạng được nhận dạng**

| Thành phần              | Nhận dạng                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đầu câu hỏi             | `Câu 1:`, `Câu hỏi 1.`, `Question 1:` (sau số có thể là `:`, `.`, `)`, `-` hoặc khoảng trắng), hoặc số trần `1.`, `1)` ở đầu dòng. Dạng `Câu 67< HA(67) > :` được hiểu là `Câu 67:`                                                                                                                                              |
| Câu hỏi nhiều dòng      | Các dòng sau đầu câu được nối vào nội dung cho tới lựa chọn đầu tiên                                                                                                                                                                                                                                                             |
| Lựa chọn                | `A.`, `A)`, `(A)` với chữ từ A đến F, nhận cả chữ thường; `A:`, `A-` chỉ nhận chữ hoa. Lựa chọn nhiều dòng thì dòng sau được nối vào lựa chọn đang đọc                                                                                                                                                                           |
| Nhiều lựa chọn một dòng | Tách khi các nhãn cách nhau 2 dấu cách hoặc một Tab (`A. 3    B. 4    C. 5`). Cách nhau một dấu cách thì chỉ tách khi có từ 3 lựa chọn, hoặc 2 lựa chọn rõ ràng (hai số, Có/Không, Đúng/Sai, Yes/No, True/False, hai nhãn trong ngoặc). Lựa chọn cũng có thể nằm ngay cuối dòng câu hỏi (`Câu 2: 1 + 1 = ? A. 1 B. 2 C. 3 D. 4`) |
| Ý nhỏ `a.`, `b.`        | Nhãn viết thường chỉ là lựa chọn khi câu không có lựa chọn viết hoa. Câu có lựa chọn viết hoa thì các dòng `a.`, `b.` phía trên là ý nhỏ, thuộc nội dung câu hỏi                                                                                                                                                                 |
| Dòng đáp án             | `Đáp án: B`, `Đáp án đúng là B`, `Answer: B`, `Correct answer is B`. Có thể ghi kèm nội dung (`Đáp án: B. Hướng kết nối`); nội dung này phải khớp lựa chọn B, không thì có cảnh báo và câu không có đáp án đúng                                                                                                                  |
| Đáp án nằm riêng        | Dòng `Đáp án:` rồi dòng sau chỉ có chữ cái (`B`); hoặc đáp án nằm cuối dòng lựa chọn (`A. 1   B. 2   Đáp án: B`)                                                                                                                                                                                                                 |
| Bảng đáp án cuối đề     | Dòng tiêu đề `Bảng đáp án`, `Đáp án`, `Đáp án tham khảo`, `Answer key` hoặc `Answer`, rồi các mục như `1.A 2-B, Câu 3: A` (một hay nhiều mục mỗi dòng, ngăn cách bằng khoảng trắng, `,`, `;` hoặc `\|`). Mục sai (ví dụ `4.Z`) thì câu đó có cảnh báo                                                                            |
| Dòng giải thích         | `Giải thích:`, `Lời giải:`, `Explanation:`. Các dòng sau được nối vào cho tới câu hỏi kế tiếp                                                                                                                                                                                                                                    |
| Dòng bị bỏ qua          | `HẾT`, `THE END`, dòng toàn `---` hoặc `===`, số trang (`Trang 1/2`, `Page 1 of 2`): bỏ qua, không báo                                                                                                                                                                                                                           |

- Không có đáp án hợp lệ thì mọi lựa chọn đều `isCorrect: false` và có cảnh báo; người dùng phải tự chọn đáp án đúng trước khi lưu.
- Khoảng trắng đầu và cuối mỗi dòng bị bỏ (thụt lề của đoạn mã không được giữ). Ký tự toàn chiều rộng (`：`, `．`, `Ａ`...) được đổi về ký tự thường trước khi tách.

**Body**

| Trường | Kiểu   | Bắt buộc | Ràng buộc     |
| ------ | ------ | -------- | ------------- |
| text   | string | có       | 1–50000 ký tự |

**200 OK**

Ví dụ: văn bản bắt đầu từ câu 5, có một dòng tiêu đề ở đầu, câu hỏi nhiều dòng, có giải thích nhưng không có dòng đáp án.

```
ĐỀ THI THỬ MÔN LẬP TRÌNH
Câu 5: Cho đoạn mã sau
for i in range(3):
    print(i)
Kết quả in ra là gì?
A. 0 1 2
B. 1 2 3
Giải thích: range(3) sinh 0, 1, 2.
```

Kết quả:

```json
{
  "data": {
    "questions": [
      {
        "content": "Cho đoạn mã sau\nfor i in range(3):\nprint(i)\nKết quả in ra là gì?",
        "explanation": "range(3) sinh 0, 1, 2.",
        "options": [
          { "content": "0 1 2", "isCorrect": false },
          { "content": "1 2 3", "isCorrect": false }
        ]
      }
    ],
    "warnings": [
      { "index": 0, "number": 5, "message": "Không có dòng 'Đáp án' hợp lệ" }
    ],
    "skippedLines": [{ "line": 1, "text": "ĐỀ THI THỬ MÔN LẬP TRÌNH" }],
    "sourceRanges": [{ "startLine": 2, "endLine": 8 }]
  }
}
```

| Trường                    | Ý nghĩa                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `questions`               | Theo dạng `QuestionInput` (`content`, `options`), chưa được lưu                                                                                                                       |
| `questions[].explanation` | Nội dung các dòng giải thích của câu. **Không có trường này** khi câu không có giải thích                                                                                             |
| `warnings[].index`        | Vị trí câu trong mảng `questions`, tính từ 0. Dùng để gắn cảnh báo vào đúng câu                                                                                                       |
| `warnings[].number`       | Số thứ tự câu **như ghi trong văn bản**. Khác `index` khi văn bản không bắt đầu từ câu 1 hoặc có số trùng: ví dụ văn bản bắt đầu từ "Câu 5" thì câu đầu có `index: 0`, `number: 5`    |
| `warnings[].message`      | Chỉ có nội dung cảnh báo, không kèm số câu. Một câu có thể có nhiều cảnh báo                                                                                                          |
| `skippedLines`            | Các dòng có chữ nhưng không thuộc câu nào, hoặc là mục không hợp lệ trong bảng đáp án. `line` là số dòng tính từ 1, `text` là nội dung dòng. Frontend hiện để người dùng kiểm tra lại |
| `sourceRanges`            | Mỗi câu một phần tử, cùng thứ tự với `questions`: dòng bắt đầu và kết thúc (tính từ 1, gồm cả hai đầu) của câu trong văn bản gửi lên. Frontend dùng để đối chiếu câu với văn bản gốc  |

Các cảnh báo có thể gặp: không có dòng đáp án hợp lệ; dòng đáp án hoặc bảng đáp án không hợp lệ; nhiều đáp án khác nhau; đáp án không khớp duy nhất một lựa chọn; nội dung sau đáp án khác lựa chọn; số thứ tự câu bị trùng (khi đó không dùng bảng đáp án cho các câu trùng số); không đủ 2–6 lựa chọn; nhãn lựa chọn trùng, không liên tục hoặc sai thứ tự; thiếu nội dung câu hoặc lựa chọn; vượt giới hạn độ dài (nội dung câu và giải thích 5000 ký tự, lựa chọn 1000 ký tự).

Không tìm thấy câu nào thì trả `200` với `questions: []` và các mảng còn lại rỗng (`skippedLines` có thể chứa các dòng đã đọc).

**Lỗi:** `400 VALIDATION_ERROR`, `401`

---

### Chi tiết câu

`GET /api/questions/:id` · Quyền: **Chủ sở hữu**

**200 OK**: trả `Question`.

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

### Sửa câu

`PATCH /api/questions/:id` · Quyền: **Chủ sở hữu**

**Body:** các trường của `QuestionInput` và `images` (tùy chọn), đều không bắt buộc.

- Có gửi `options` thì **thay toàn bộ** danh sách đáp án (ràng buộc như khi tạo). Không gửi thì giữ nguyên.
- Có gửi `images` (`string[]`, tối đa 3 ảnh WebP dạng `data:image/webp;base64,...`, tối đa 512 KB và 2,56 triệu điểm ảnh mỗi ảnh, giới hạn body 3 MB) thì **thay toàn bộ** danh sách hình minh họa của câu (gửi `[]` để xóa hết ảnh). Không gửi thì giữ nguyên ảnh cũ.
- Thay, thêm, xóa hoặc đổi thứ tự ảnh sẽ làm đổi dấu nhận diện phiên bản ảnh (`imagesHash`) và lập tức **làm mất hiệu lực lời giải AI đã lưu** của câu hỏi đó.
- Thay đáp án không làm thay đổi kết quả các bài đã làm: `attempt_answers.isCorrect` đã được lưu lại tại thời điểm làm bài; `selectedOptionId` của các bài cũ trỏ tới đáp án bị xóa sẽ thành `null`.

**200 OK**: trả `Question`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`

---

### Xóa câu

`DELETE /api/questions/:id` · Quyền: **Chủ sở hữu**

Câu bị gỡ khỏi mọi đề chứa nó; các câu trả lời cho câu này trong lịch sử làm bài cũng bị xóa. Điểm của các lượt đã nộp giữ nguyên.

**204 No Content**

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

## 6. Đề

### Danh sách đề của môn

`GET /api/subjects/:subjectId/question-sets` · Quyền: **Chủ sở hữu**

**Query:** `page`, `pageSize`, `type` (`manual` \| `ai` \| `review`), `sort` (mặc định `-createdAt`; cho phép `title`, `-title`, `createdAt`, `-createdAt`)

**200 OK**: `data` là `QuestionSetSummary[]`, kèm `meta`.

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

### Tạo đề

`POST /api/subjects/:subjectId/question-sets` · Quyền: **Chủ sở hữu**

**Body**

| Trường      | Kiểu     | Bắt buộc | Ràng buộc                                                                                                  |
| ----------- | -------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| title       | string   | có       | 1–200 ký tự                                                                                                |
| questionIds | number[] | có       | 1–200 phần tử, không trùng, **mọi câu phải thuộc môn này**. Thứ tự trong mảng chính là thứ tự câu trong đề |

`type` luôn là `manual`.

**201 Created**: trả `QuestionSet`.

**Lỗi:** `400 VALIDATION_ERROR` (câu không tồn tại, không thuộc môn, hoặc bị trùng), `401`, `404 NOT_FOUND`

---

### Chi tiết đề

`GET /api/question-sets/:id` · Quyền: **Chủ sở hữu**

Màn hình **quản lý** đề nên có cả đáp án. Màn hình **làm bài** không dùng endpoint này mà dùng `/api/attempts/:id`.

**200 OK**: trả `QuestionSet`.

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

### Sửa đề

`PATCH /api/question-sets/:id` · Quyền: **Chủ sở hữu**

**Body:** `title`, `questionIds`, ràng buộc như khi tạo nhưng đều không bắt buộc. Có gửi `questionIds` thì thay toàn bộ danh sách và thứ tự câu.

**200 OK**: trả `QuestionSet`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`

---

### Xóa đề

`DELETE /api/question-sets/:id` · Quyền: **Chủ sở hữu**

Xóa đề và các lượt làm đề đó. Câu hỏi vẫn còn trong ngân hàng của môn.

**204 No Content**

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

### Bật hoặc đổi mã chia sẻ đề

`POST /api/question-sets/:id/share` · Quyền: **Chủ sở hữu**

Tạo mã chia sẻ ngẫu nhiên (12 ký tự `base64url`) cho đề. Nếu đề đã có mã và `regenerate` là `false` (mặc định), trả lại mã hiện tại mà không đổi mã. Nếu `regenerate` là `true`, sinh mã mới và vô hiệu hóa liên kết cũ (không ảnh hưởng tới các bản sao người nhận đã lưu).

**Body**

| Trường     | Kiểu    | Bắt buộc | Ràng buộc                                  |
| ---------- | ------- | -------- | ------------------------------------------ |
| regenerate | boolean | không    | Mặc định `false`. Đặt `true` để tạo mã mới |

**200 OK**

```json
{
  "data": {
    "id": 12,
    "shareCode": "Ab3xY9_kLm2N",
    "sharedAt": "2026-12-29T02:20:00.000Z"
  }
}
```

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`, `409 EMPTY_QUESTION_SET` (đề chưa có câu hỏi nào)

---

### Tắt chia sẻ đề

`DELETE /api/question-sets/:id/share` · Quyền: **Chủ sở hữu**

Đặt `shareCode` và `sharedAt` về `null`. Liên kết chia sẻ hiện tại ngừng hoạt động ngay; các bản sao người khác đã lưu về tài khoản không bị ảnh hưởng.

**204 No Content**

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

### Xem trước đề chia sẻ

`GET /api/shared-sets/:code` · Quyền: **Đăng nhập**

Xem thông tin chung và tối đa **5 câu hỏi đầu tiên** của đề được chia sẻ theo mã `code` (`6–32` ký tự `A-Za-z0-9_-`). Hoàn toàn ẩn `isCorrect` và `explanation` để không lộ đáp án. Giới hạn **60 yêu cầu / 10 phút** mỗi tài khoản.

**200 OK**

```json
{
  "data": {
    "shareCode": "Ab3xY9_kLm2N",
    "title": "Ôn tập giữa kỳ Mạng máy tính",
    "type": "manual",
    "subjectName": "Mạng máy tính",
    "authorName": "Nguyễn Văn A",
    "isOwner": false,
    "ownerSetId": null,
    "questionCount": 25,
    "imageCount": 3,
    "sharedAt": "2026-12-29T02:20:00.000Z",
    "previewQuestions": [
      {
        "position": 1,
        "content": "TCP là giao thức thuộc loại nào?",
        "topic": "Tầng giao vận",
        "difficulty": "easy",
        "imageCount": 0,
        "options": [
          { "position": 1, "content": "Không kết nối" },
          { "position": 2, "content": "Hướng kết nối" }
        ]
      }
    ]
  }
}
```

- `ownerSetId` chỉ khác `null` khi `isOwner: true` (chủ đề tự mở link chia sẻ của mình).

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND` (mã không tồn tại hoặc đã tắt chia sẻ), `429 TOO_MANY_REQUESTS`

---

### Lưu bản sao đề chia sẻ về tài khoản

`POST /api/shared-sets/:code/clone` · Quyền: **Đăng nhập**

Sao chép độc lập toàn bộ đề, câu hỏi, đáp án và ảnh minh họa vào một môn học có sẵn hoặc môn học mới của người đang đăng nhập trong cùng một giao dịch. Bản sao không gắn `shareCode` và độc lập hoàn toàn với đề gốc. Giới hạn **20 yêu cầu / 10 phút** mỗi tài khoản.

**Body**

| Trường         | Kiểu   | Bắt buộc       | Ràng buộc                                       |
| -------------- | ------ | -------------- | ----------------------------------------------- |
| subjectId      | number | Chọn 1 trong 2 | ID môn học thuộc quyền sở hữu của người gọi     |
| newSubjectName | string | Chọn 1 trong 2 | 1–150 ký tự; tạo môn mới để chứa đề bản sao     |
| title          | string | không          | 1–200 ký tự; bỏ trống thì giữ nguyên tên đề gốc |

Phải truyền **đúng một** trong hai trường `subjectId` hoặc `newSubjectName` (không được bỏ trống cả hai hoặc truyền cả hai cùng lúc).

**201 Created**: trả `QuestionSet` của bản sao vừa tạo.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND` (mã không tồn tại/đã ngừng chia sẻ, hoặc `subjectId` không thuộc người gọi), `409 EMPTY_QUESTION_SET`, `429 TOO_MANY_REQUESTS`

---

## 7. Làm bài

### Bắt đầu làm bài

`POST /api/attempts` · Quyền: **Chủ sở hữu** (của đề)

**Body**

| Trường       | Kiểu                     | Bắt buộc                                                         | Ràng buộc                           |
| ------------ | ------------------------ | ---------------------------------------------------------------- | ----------------------------------- |
| setId        | number                   | có                                                               |                                     |
| mode         | `"practice"` \| `"exam"` | có                                                               |                                     |
| timeLimitSec | number \| null           | Bắt buộc với `exam`; phải là `null` hoặc bỏ trống với `practice` | Số nguyên 60–10800 (1 phút – 3 giờ) |

Server tự đặt `startedAt`. Người làm bài lấy từ thông tin đăng nhập.

Lượt làm bài gồm **toàn bộ câu của đề**, theo thứ tự trong đề. Muốn chọn số câu, hãy tạo đề gồm đúng các câu đó (mục 6).

**201 Created**: trả `AttemptDetail`. Mọi câu đều chưa có đáp án và giải thích.

```json
{
  "data": {
    "id": 10,
    "set": { "id": 1, "title": "Giữa kỳ", "type": "manual" },
    "mode": "exam",
    "status": "in_progress",
    "timeLimitSec": 1800,
    "startedAt": "2026-11-17T06:30:00.000Z",
    "submittedAt": null,
    "score": null,
    "remainingSec": 1800,
    "totalQuestions": 20,
    "correctCount": null,
    "questions": [
      {
        "id": 5,
        "position": 1,
        "content": "TCP là giao thức thuộc loại nào?",
        "topic": "Tầng giao vận",
        "difficulty": "easy",
        "options": [
          { "id": 17, "content": "Không kết nối", "position": 1 },
          { "id": 18, "content": "Hướng kết nối", "position": 2 },
          { "id": 19, "content": "Quảng bá", "position": 3 },
          { "id": 20, "content": "Mã hóa", "position": 4 }
        ],
        "selectedOptionId": null
      }
    ]
  }
}
```

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND` (đề không tồn tại hoặc không phải của mình), `409 EMPTY_QUESTION_SET`

---

### Lịch sử làm bài

`GET /api/attempts` · Quyền: **Đăng nhập**

Chỉ trả lượt làm bài của chính mình.

**Query**

| Tham số        | Mặc định     | Ghi chú                                                |
| -------------- | ------------ | ------------------------------------------------------ |
| page, pageSize | 1, 20        |                                                        |
| setId          |              | Lọc theo đề                                            |
| subjectId      |              | Lọc theo môn                                           |
| mode           |              | `practice` \| `exam`                                   |
| status         |              | `in_progress` \| `submitted`                           |
| sort           | `-startedAt` | Cho phép: `startedAt`, `-startedAt`, `score`, `-score` |

- Gửi nhiều bộ lọc thì lượt phải thỏa **tất cả**.
- `setId`, `subjectId` không tồn tại hoặc của người khác: trả danh sách rỗng, không trả `404`.
- `status` tính từ `submittedAt`. Thi thử đã quá giờ nhưng chưa nộp vẫn là `in_progress`.
- Sắp theo `score`: lượt chưa nộp (`score: null`) luôn nằm **cuối**, dù sắp tăng hay giảm.
- Hai lượt bằng nhau theo trường đang sắp (cùng điểm, cùng giờ bắt đầu) thì lượt tạo sau đứng trước, để khi chuyển trang không có lượt nào bị lặp hay bị sót.

**200 OK**: `data` là `AttemptSummary[]`, kèm `meta`. Không có câu hỏi; xem chi tiết một lượt bằng `GET /api/attempts/:id`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`

---

### Chi tiết lượt làm bài

`GET /api/attempts/:id` · Quyền: **Chủ sở hữu**

Dùng để làm tiếp một bài dở (tải lại trang không mất bài) và để xem lại bài đã nộp. Việc ẩn hay hiện đáp án theo quy tắc ở đối tượng `AttemptQuestion`.

- `isCorrect` lấy từ câu trả lời đã lưu, không tính lại. Câu chưa trả lời trong lượt đã nộp có `isCorrect: false`.
- `correctCount` đếm trên các câu đang hiển thị.
- **Hạn chế đã biết:** câu hỏi và đáp án lấy theo đề và câu hỏi hiện tại. Sửa đề hoặc sửa câu sau khi làm bài sẽ làm thay đổi nội dung khi xem lại. Sẽ sửa sau.

**200 OK**: trả `AttemptDetail`.

**Lỗi:** `400`, `401`, `404 NOT_FOUND`

---

### Lưu câu trả lời

`POST /api/attempts/:id/answers` · Quyền: **Chủ sở hữu**

Gọi mỗi lần người dùng chọn hoặc đổi đáp án. Chọn lại câu đã trả lời thì **cập nhật** câu trả lời cũ, không tạo thêm.

**Body**

| Trường           | Kiểu           | Bắt buộc | Ràng buộc                                                       |
| ---------------- | -------------- | -------- | --------------------------------------------------------------- |
| questionId       | number         | có       | Phải là câu **thuộc đề** của lượt làm bài này                   |
| selectedOptionId | number \| null | có       | Phải là đáp án **của đúng câu** `questionId`. `null` để bỏ chọn |

Server tự tính và lưu `isCorrect`.

**200 OK**, chế độ `exam`: không tiết lộ đúng sai

```json
{ "data": { "questionId": 5, "selectedOptionId": 18 } }
```

**200 OK**, chế độ `practice`: trả đúng sai và giải thích ngay

```json
{
  "data": {
    "questionId": 5,
    "selectedOptionId": 17,
    "isCorrect": false,
    "correctOptionId": 18,
    "explanation": "TCP thiết lập kết nối trước khi truyền dữ liệu."
  }
}
```

**Lỗi:** `400 VALIDATION_ERROR` (câu không thuộc đề, đáp án không thuộc câu), `401`, `404 NOT_FOUND`, `409 ATTEMPT_ALREADY_SUBMITTED`, `409 TIME_EXPIRED`

Thi thử: câu trả lời gửi tới sau `startedAt + timeLimitSec` cộng **30 giây** (bù độ trễ mạng) bị từ chối với `TIME_EXPIRED`.

---

### Nộp bài

`POST /api/attempts/:id/submit` · Quyền: **Chủ sở hữu**

Không có body. Frontend tự gọi endpoint này khi đồng hồ về 0.

Server:

1. Tạo câu trả lời `selectedOptionId: null, isCorrect: false` cho mọi câu chưa trả lời, để thống kê đủ dữ liệu.
2. Tính `score = số câu đúng / tổng số câu × 10`, làm tròn 2 chữ số thập phân.
3. Đặt `submittedAt`.

Cả ba bước trong **cùng một giao dịch**. Vẫn cho nộp khi đã quá giờ; điểm tính trên các câu đã lưu.

- Số câu đúng và tổng số câu đếm trên các câu **đang có trong đề** lúc nộp, giống `correctCount`.
- Đề không còn câu nào (các câu đã bị xóa khỏi ngân hàng câu hỏi) vẫn nộp được, `score: 0`.
- Hai yêu cầu nộp đến cùng lúc thì chỉ một yêu cầu thành công, yêu cầu kia trả `409 ATTEMPT_ALREADY_SUBMITTED`.

**200 OK**: trả `AttemptDetail` đầy đủ đáp án và giải thích.

**Lỗi:** `400`, `401`, `404 NOT_FOUND`, `409 ATTEMPT_ALREADY_SUBMITTED`

---

## 8. Thống kê

Chỉ thống kê dữ liệu của người đang đăng nhập. Đối với kết quả làm bài,
chỉ tính các lượt **đã nộp**.

### Số liệu hôm nay

`GET /api/stats/today` · Quyền: **Đăng nhập**

Không có query hoặc body.

**200 OK**

```json
{
  "data": {
    "questionSetCount": 3,
    "answeredCount": 45,
    "attemptCount": 2
  }
}
```

- `questionSetCount`: số đề thuộc môn học của người dùng được tạo trong ngày.
- `answeredCount`: tổng số câu trong các lượt nộp trong ngày, bao gồm cả câu bỏ trống, giống `/api/stats/overview`.
- `attemptCount`: số lượt làm bài đã nộp trong ngày, gồm cả luyện tập và thi thử.
- Ngày được tính theo giờ Việt Nam (UTC+7), từ 00:00 hôm nay đến trước 00:00 ngày tiếp theo.
- Lượt bắt đầu từ hôm trước nhưng nộp hôm nay vẫn được tính cho hôm nay.
- Lượt chưa nộp không được tính.
- Chưa có hoạt động thì cả ba số đếm đều bằng 0.

**Lỗi:** `401 UNAUTHENTICATED`

---

### Tổng quan

`GET /api/stats/overview` · Quyền: **Đăng nhập**

**Query:** `subjectId` (không bắt buộc; không truyền thì tính mọi môn), `mode` (`practice` \| `exam`, không bắt buộc)

**200 OK**

```json
{
  "data": {
    "attemptCount": 8,
    "averageScore": 7.15,
    "answeredCount": 160,
    "correctCount": 118,
    "correctRate": 0.74,
    "byTopic": [
      {
        "topic": "Tầng giao vận",
        "answeredCount": 40,
        "correctCount": 22,
        "correctRate": 0.55
      },
      {
        "topic": null,
        "answeredCount": 12,
        "correctCount": 10,
        "correctRate": 0.83
      }
    ]
  }
}
```

- `attemptCount`, `averageScore` tính trên các lượt đã nộp. `averageScore` theo thang 10, làm tròn 2 chữ số thập phân.
- `answeredCount`, `correctCount` đếm câu trả lời của các lượt đó. **Câu bỏ trống tính là đã làm và sai**, giống cách chấm điểm. `correctRate` = `correctCount / answeredCount`, từ 0 đến 1, làm tròn 2 chữ số thập phân.
- `byTopic` gom theo chủ đề **hiện tại** của câu, sắp theo `correctRate` tăng dần (chủ đề yếu nhất lên đầu). Bằng nhau thì chủ đề làm nhiều câu hơn đứng trước, rồi theo tên; `topic: null` là câu chưa gắn chủ đề, xếp sau các chủ đề cùng tỉ lệ.
- `subjectId` lọc theo môn của đề đã làm; `mode` lọc theo chế độ. Gửi cả hai thì lượt phải thỏa cả hai.
- Chưa làm bài nào thì các số đếm bằng 0, `averageScore` và `correctRate` là `null`, `byTopic` là mảng rỗng.
- Câu bị xóa khỏi ngân hàng thì câu trả lời của nó mất theo, nên không còn trong `answeredCount`, `byTopic`. `averageScore` không đổi vì điểm của lượt đã nộp được giữ nguyên.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND` (`subjectId` không tồn tại hoặc không phải của mình)

---

### Câu hay sai

`GET /api/stats/wrong-questions` · Quyền: **Đăng nhập**

**Query**

| Tham số        | Mặc định      | Ghi chú                                                                                         |
| -------------- | ------------- | ----------------------------------------------------------------------------------------------- |
| page, pageSize | 1, 20         |                                                                                                 |
| subjectId      |               | Không bắt buộc                                                                                  |
| topic          |               | Không bắt buộc                                                                                  |
| minWrong       | 1             | Chỉ lấy câu sai ít nhất ngần này lần                                                            |
| sort           | `-wrongCount` | Cho phép: `wrongCount`, `-wrongCount`, `lastWrongAt`, `-lastWrongAt`, `wrongRate`, `-wrongRate` |

**200 OK**

```json
{
  "data": [
    {
      "question": {
        "id": 5,
        "content": "TCP là giao thức thuộc loại nào?",
        "topic": "Tầng giao vận",
        "difficulty": "easy"
      },
      "answeredCount": 4,
      "wrongCount": 3,
      "wrongRate": 0.75,
      "lastWrongAt": "2026-11-17T06:58:00.000Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 15 }
}
```

Mỗi phần tử là một câu hỏi:

- `question` chỉ có `id`, `content`, `topic`, `difficulty`, lấy theo nội dung hiện tại của câu. Không có đáp án và giải thích.
- `answeredCount`: số lượt đã nộp có câu này. `wrongCount`: số lượt trong đó câu này sai. **Câu bỏ trống tính là sai**, giống cách chấm điểm.
- `wrongRate` = `wrongCount / answeredCount`, từ 0 đến 1, làm tròn 2 chữ số thập phân.
- `lastWrongAt` là `submittedAt` của lượt gần nhất làm sai câu đó.

Quy tắc:

- Tính cả ôn tập và thi thử. Lượt chưa nộp không được tính.
- `minWrong` là số nguyên ≥ 1. Câu chỉ hiện khi `wrongCount ≥ minWrong`.
- Câu bị bỏ khỏi đề nhưng vẫn còn trong ngân hàng câu hỏi vẫn được tính. Câu bị xóa khỏi ngân hàng thì không còn dữ liệu để tính.
- `topic` khớp chính xác với chủ đề của câu, phân biệt hoa thường.
- Hai câu bằng nhau theo trường đang sắp thì câu sai gần đây hơn đứng trước, vẫn bằng nữa thì câu có `id` nhỏ hơn đứng trước.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND` (`subjectId` không tồn tại hoặc không phải của mình)

---

## 9. AI

Quy tắc chung cho các endpoint gọi AI:

- API key chỉ nằm ở backend.
- Kiểm tra hết lượt **trước** khi gọi AI; chỉ ghi `ai_usage` khi gọi **thành công**.
- AI phải trả JSON đúng khuôn. Sai khuôn thì thử lại **một lần**; vẫn sai thì trả `502 AI_PROVIDER_ERROR`.
- Thời gian chờ tối đa 60 giây. Frontend phải hiện trạng thái đang xử lý.
- Endpoint nào tốn lượt thì response thành công có kèm `quota` (dạng `AiQuota`) để frontend cập nhật số lượt còn lại.

### Lượt AI còn lại

`GET /api/ai/quota` · Quyền: **Đăng nhập**

**200 OK**

```json
{
  "data": {
    "limit": 20,
    "used": 3,
    "remaining": 17,
    "resetsAt": "2026-11-17T17:00:00.000Z"
  }
}
```

**Lỗi:** `401`

---

### AI sinh câu hỏi từ tài liệu

`POST /api/ai/generate-questions` · Quyền: **Đăng nhập** · Tốn **1 lượt**

Trả **bản nháp**, không lưu. Người dùng xem, sửa, xóa bớt rồi lưu bằng `POST /api/subjects/:subjectId/questions/bulk` với `source: "ai"`.

**Body**

| Trường     | Kiểu                               | Bắt buộc | Ràng buộc                      |
| ---------- | ---------------------------------- | -------- | ------------------------------ |
| text       | string                             | có       | 100–20000 ký tự                |
| count      | number                             | có       | Số nguyên 1–20                 |
| difficulty | `"easy"` \| `"medium"` \| `"hard"` | không    | Không truyền thì AI tự chọn    |
| topic      | string                             | không    | Gợi ý chủ đề, tối đa 100 ký tự |

**200 OK**

```json
{
  "data": {
    "questions": [
      {
        "content": "TCP là giao thức thuộc loại nào?",
        "explanation": "Đoạn văn nêu TCP là giao thức hướng kết nối.",
        "topic": "Tầng giao vận",
        "difficulty": "easy",
        "sourceExcerpt": "TCP là giao thức hướng kết nối, đảm bảo dữ liệu đến đúng thứ tự",
        "options": [
          { "content": "Không kết nối", "isCorrect": false },
          { "content": "Hướng kết nối", "isCorrect": true },
          { "content": "Quảng bá", "isCorrect": false },
          { "content": "Mã hóa", "isCorrect": false }
        ]
      }
    ],
    "quota": {
      "limit": 20,
      "used": 4,
      "remaining": 16,
      "resetsAt": "2026-11-17T17:00:00.000Z"
    }
  }
}
```

Server kiểm tra lại từng câu AI trả về theo ràng buộc của `QuestionInput` và loại bỏ câu sai (ví dụ không có đáp án đúng). Vì vậy số câu trả về có thể ít hơn `count`.

Nếu câu trả lời của AI dài quá giới hạn và bị cắt ngang (thường gặp khi xin nhiều câu khó), server giữ các câu đã viết xong, bỏ câu viết dở, thay vì trả `502`. Trường hợp này số câu cũng có thể ít hơn `count`.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `429 AI_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`

---

### AI giải một câu

`POST /api/ai/solve` · Quyền: **Chủ sở hữu** (của câu) · Tốn **1 lượt** (chỉ trừ khi thực sự gọi AI)

Dùng để kiểm tra đáp án đã lưu có đúng không. **Không tự sửa** câu hỏi; người dùng tự quyết rồi gọi `PATCH /api/questions/:id`.

**Body**

| Trường      | Kiểu                        | Bắt buộc | Ràng buộc                                   |
| ----------- | --------------------------- | -------- | ------------------------------------------- |
| questionId  | number                      | có       | Số nguyên dương thuộc sở hữu của người gọi  |
| detailLevel | `"concise"` \| `"detailed"` | không    | Mức chi tiết lời giải, mặc định `"concise"` |

**200 OK**

```json
{
  "data": {
    "questionId": 5,
    "status": "solved",
    "suggestedOptionId": 18,
    "explanation": "TCP thiết lập kết nối bằng bắt tay ba bước trước khi truyền dữ liệu.",
    "matchesSavedAnswer": true,
    "detailLevel": "concise",
    "model": "gemini-3.8-flash",
    "cached": false,
    "updatedAt": "2026-12-28T10:00:00.000Z",
    "quota": {
      "limit": 20,
      "used": 5,
      "remaining": 15,
      "resetsAt": "2026-12-28T17:00:00.000Z"
    }
  }
}
```

- `matchesSavedAnswer: false` nghĩa là AI chọn khác với đáp án đang lưu. Frontend nên làm nổi bật để người dùng xem lại.
- Nếu câu hỏi đã có lời giải AI hợp lệ khớp phiên bản nội dung, lựa chọn và hình ảnh hiện tại (`cached: true`), server trả ngay từ database mà **không gọi AI và không trừ lượt**.
- Nếu câu hỏi có hình minh họa đính kèm (tối đa 3 ảnh WebP đã cắt, không gửi PDF): server chỉ gửi ảnh tới provider hỗ trợ Vision. Trường hợp dữ liệu ảnh bị thiếu/hỏng hoặc server chỉ cấu hình model văn bản, API trả `200 OK` với `status: "insufficient_context"`, `suggestedOptionId: null`, `matchesSavedAnswer: null`, `model: null`, `updatedAt: null`, không lưu vào cache và **không trừ lượt**.
- Thay đổi nội dung, phương án hoặc hình minh họa (qua `PATCH /api/questions/:id`) sẽ làm lời giải cũ mất hiệu lực ở các lần gọi sau.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`, `429 AI_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`

---

### AI giải nhiều câu theo nhóm

`POST /api/ai/solve-batch` · Quyền: **Chủ sở hữu** (của mọi câu trong nhóm) · Tốn **1 lượt** cho cả nhóm (nếu có gọi AI)

Giải một nhóm câu hỏi đã lưu, ưu tiên tái sử dụng lời giải đã lưu còn khớp phiên bản và chỉ gọi AI cho các câu còn thiếu. **Không tự sửa** câu hỏi trong database; người dùng tự xác nhận rồi gọi `PATCH /api/questions/:id`.

**Body**

| Trường      | Kiểu                        | Bắt buộc | Ràng buộc                                                                                                         |
| ----------- | --------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| questionIds | number[]                    | có       | 1–10 số nguyên dương, không trùng lặp. Tổng độ dài `content` câu hỏi và `content` các lựa chọn tối đa 20000 ký tự |
| detailLevel | `"concise"` \| `"detailed"` | không    | Mức chi tiết lời giải, mặc định `"concise"`                                                                       |

**Ví dụ request**

```json
{
  "questionIds": [5, 8],
  "detailLevel": "concise"
}
```

**200 OK**

```json
{
  "data": {
    "results": [
      {
        "questionId": 5,
        "status": "solved",
        "suggestedOptionId": 18,
        "explanation": "TCP thiết lập kết nối bằng bắt tay ba bước trước khi truyền dữ liệu.",
        "matchesSavedAnswer": true,
        "detailLevel": "concise",
        "model": "gemini-3.8-flash",
        "cached": true,
        "updatedAt": "2026-12-28T09:50:00.000Z"
      },
      {
        "questionId": 8,
        "status": "insufficient_context",
        "suggestedOptionId": null,
        "explanation": "Model AI hiện tại chỉ hỗ trợ văn bản, chưa hỗ trợ đọc hình minh họa. Vui lòng kiểm tra thủ công hoặc cấu hình model hỗ trợ Vision.",
        "matchesSavedAnswer": null,
        "detailLevel": "concise",
        "model": null,
        "cached": false,
        "updatedAt": null
      }
    ],
    "cachedCount": 1,
    "generatedCount": 0,
    "quota": {
      "limit": 20,
      "used": 6,
      "remaining": 14,
      "resetsAt": "2026-12-28T17:00:00.000Z"
    }
  }
}
```

- `results` luôn giữ đúng thứ tự `questionIds` người dùng gửi lên, kể cả khi AI trả về đảo thứ tự.
- `status: "solved"`: AI chọn được phương án (`suggestedOptionId` là ID lựa chọn thuộc câu hỏi, `matchesSavedAnswer` cho biết có khớp đáp án đang lưu hay không).
- `status: "insufficient_context"`: câu hỏi thiếu dữ kiện hoặc cần kiểm tra (thiếu hình minh họa, ảnh hỏng, ảnh mờ hoặc provider hiện tại không hỗ trợ Vision); khi đó `suggestedOptionId` và `matchesSavedAnswer` là `null`, `explanation` nêu rõ lý do.
- **Xử lý riêng nhóm có ảnh (Vision):** các câu chưa có cache hợp lệ được tách thành nhóm **chỉ có văn bản** và nhóm **có hình minh họa**. Nhóm có ảnh chỉ gửi ảnh WebP đã cắt của từng câu tới provider hỗ trợ Vision (không gửi PDF và không fallback sang model chỉ hỗ trợ văn bản).
- **Giới hạn ảnh cho mỗi request AI:** tối đa **3 ảnh/câu**, tối đa **6 ảnh/nhóm** và tổng dung lượng nhị phân ảnh tối đa **3 MB**. Vượt giới hạn trả `400 VALIDATION_ERROR` trước khi kiểm tra quota hay gọi AI.
- **Bảo toàn kết quả khi thiếu ảnh hoặc model không hỗ trợ:** nếu một câu có ảnh bị thiếu/hỏng dữ liệu, server không có model hỗ trợ Vision, hoặc nhóm Vision lỗi trong khi nhóm câu văn bản đã giải thành công, các câu ảnh liên quan được đánh dấu `status: "insufficient_context"` (`model: null`, `updatedAt: null`, **không lưu cache**) còn kết quả các câu khác vẫn được giữ nguyên và lưu lại.
- Server kiểm tra quyền sở hữu với **mọi ID**, giới hạn nội dung, giới hạn ảnh và khả năng Vision **trước** khi kiểm tra lượt hay gọi AI. Nếu có ít nhất 1 ID không tồn tại hoặc của người khác thì trả `404 NOT_FOUND` và không trừ lượt.
- Nhóm không phát sinh cuộc gọi AI nào (toàn bộ lấy từ cache hoặc chỉ gồm câu bị đánh dấu cần kiểm tra do thiếu ảnh/không có model Vision) sẽ **không bị trừ lượt**.
- Nếu AI trả JSON lỗi, thiếu/trùng/lạ `questionId` hoặc nhãn đáp án không thuộc câu hỏi tương ứng, server thử lại 1 lần; vẫn lỗi thì trả `502 AI_PROVIDER_ERROR` và không trừ lượt.

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`, `429 AI_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`

---

### AI đề xuất đáp án cho câu hỏi nháp

`POST /api/ai/solve-drafts` · Quyền: **Đăng nhập** · Tốn **1 lượt** cho cả nhóm (nếu có gọi AI)

Dùng cho đề vừa tách từ văn bản hoặc PDF, có một số câu chưa có đáp án và chưa lưu vào database (chưa có `questionId`). Người dùng chỉ gửi riêng các câu cần đề xuất (1–10 câu mỗi nhóm), xem và duyệt đáp án trên giao diện trước khi lưu đề. Endpoint này **không tạo và không lưu** câu hỏi vào database. Giới hạn JSON body là **6 MB**.

**Body**

| Trường            | Kiểu                        | Bắt buộc | Ràng buộc                                                                                                                                  |
| ----------------- | --------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| drafts            | object[]                    | có       | 1–10 phần tử. Tổng độ dài `content` câu hỏi và `content` các lựa chọn tối đa 20000 ký tự                                                   |
| drafts[].draftId  | string                      | có       | 1–100 ký tự sau khi cắt khoảng trắng hai đầu, **không trùng lặp** trong mảng `drafts`                                                      |
| drafts[].content  | string                      | có       | 1–5000 ký tự sau khi cắt khoảng trắng hai đầu                                                                                              |
| drafts[].options  | object[]                    | có       | 2–6 phần tử; mỗi phần tử có `content` 1–1000 ký tự sau khi cắt khoảng trắng hai đầu                                                        |
| drafts[].hasImage | boolean                     | không    | Mặc định `false`. Đặt `true` nếu câu nháp có ảnh nhưng chưa gửi kèm dữ liệu ảnh để hệ thống đánh dấu cần kiểm tra, tránh AI đoán mò đáp án |
| drafts[].images   | string[]                    | không    | 0–3 ảnh WebP dạng `data:image/webp;base64,...` (tối đa 512 KB/ảnh, không nhận PDF). Tổng cả request tối đa **6 ảnh** và **3 MB**           |
| detailLevel       | `"concise"` \| `"detailed"` | không    | Mức chi tiết lời giải, mặc định `"concise"`                                                                                                |

**Ví dụ request**

```json
{
  "drafts": [
    {
      "draftId": "draft-1",
      "content": "TCP là giao thức thuộc loại nào?",
      "options": [
        { "content": "Không kết nối" },
        { "content": "Hướng kết nối" },
        { "content": "Quảng bá" },
        { "content": "Mã hóa" }
      ]
    },
    {
      "draftId": "draft-2",
      "content": "Quan sát sơ đồ mạng ở hình bên và cho biết thiết bị trung tâm là gì?",
      "options": [
        { "content": "Hub" },
        { "content": "Switch" },
        { "content": "Router" },
        { "content": "Repeater" }
      ],
      "hasImage": true
    }
  ],
  "detailLevel": "concise"
}
```

**200 OK**

```json
{
  "data": {
    "results": [
      {
        "draftId": "draft-1",
        "status": "solved",
        "suggestedOptionIndex": 1,
        "suggestedLabel": "B",
        "explanation": "TCP thiết lập kết nối bằng bắt tay ba bước trước khi truyền dữ liệu."
      },
      {
        "draftId": "draft-2",
        "status": "insufficient_context",
        "suggestedOptionIndex": null,
        "suggestedLabel": null,
        "explanation": "Câu hỏi có đánh dấu hình minh họa nhưng dữ liệu ảnh bị thiếu hoặc không đọc được. Vui lòng kiểm tra và cập nhật lại ảnh."
      }
    ],
    "quota": {
      "limit": 20,
      "used": 7,
      "remaining": 13,
      "resetsAt": "2026-12-26T17:00:00.000Z"
    }
  }
}
```

- `results` luôn giữ đúng thứ tự `drafts` người dùng gửi lên.
- `status: "solved"`: `suggestedOptionIndex` là chỉ số của lựa chọn trong mảng `options` (bắt đầu từ `0`), `suggestedLabel` là nhãn tương ứng (`"A"`–`"F"`).
- `status: "insufficient_context"`: câu hỏi thiếu dữ kiện, đặt `hasImage: true` mà không kèm `images`, hoặc có ảnh nhưng server hiện không có model hỗ trợ Vision; `suggestedOptionIndex` và `suggestedLabel` đều là `null`, `explanation` nêu rõ lý do để người dùng tự kiểm tra.
- Câu nháp có `images` hợp lệ được xử lý thành nhóm Vision riêng tách khỏi câu chỉ có văn bản; định dạng không phải WebP (ví dụ PDF) hoặc vượt giới hạn ảnh (`> 3` ảnh/câu, `> 6` ảnh/request, `> 3 MB`) bị từ chối bằng `400 VALIDATION_ERROR` trước khi kiểm tra quota.
- Request bị từ chối do chưa đăng nhập (`401`), dữ liệu không hợp lệ (`400`), hết lượt (`429`), lỗi phía AI (`502`), hoặc nhóm không phát sinh cuộc gọi AI (ví dụ mọi câu đều thiếu ảnh hoặc server chỉ có model văn bản) đều **không bị trừ lượt**.
- Khi lưu câu hỏi vào ngân hàng hoặc bộ đề, các API lưu câu hỏi vẫn bắt buộc mỗi câu phải có **đúng 1 đáp án đúng**.

**Lỗi:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `429 AI_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`

---

### Tạo đề ôn từ câu sai

`POST /api/ai/review-sets` · Quyền: **Chủ sở hữu** (của môn) · Tốn **1 lượt nếu `newQuestionCount > 0`**, ngược lại không tốn

Server:

1. Nếu có `wrongQuestionIds`, chỉ lấy các câu đã chọn và kiểm tra từng câu thuộc lịch sử làm sai của người dùng trong môn này. Nếu bỏ qua, lấy tối đa `wrongQuestionCount` câu sai nhiều nhất của môn. Cả hai cách đều sắp xếp như `/api/stats/wrong-questions` với `sort=-wrongCount`.
2. Nếu `newQuestionCount > 0`: gửi các câu đó cho AI để sinh thêm câu **mới** cùng chủ đề; lưu vào ngân hàng câu hỏi với `source: "ai"`.
   - Server kiểm tra từng câu AI trả về. Câu sai định dạng, trùng một câu sai ở bước 1, trùng câu mới khác hoặc có hai lựa chọn trùng nội dung thì chỉ bỏ câu đó. AI trả thừa thì lấy `newQuestionCount` câu đầu.
   - Nếu ít nhất một nửa số câu sai viết bằng tiếng Việt, câu mới cũng phải viết bằng tiếng Việt, kể cả câu có code (code giữ nguyên). Câu mới có nội dung hoặc giải thích không phải tiếng Việt cũng bị bỏ như trên.
   - Vì vậy số câu mới **có thể ít hơn** `newQuestionCount`. Chỉ khi không còn câu mới hợp lệ nào thì mới trả `502`.
3. Tạo đề `type: "review"` gồm câu sai trước, câu mới sau.

Các bước lưu trong **cùng một giao dịch**.

**Body**

| Trường             | Kiểu   | Bắt buộc | Ràng buộc                                                 |
| ------------------ | ------ | -------- | --------------------------------------------------------- |
| subjectId          | number | có       |                                                           |
| title              | string | không    | 1–200 ký tự. Mặc định `"Ôn tập câu sai – <ngày>"`         |
| topic              | string | không    | 1–100 ký tự. Nếu có, chỉ lấy các câu sai thuộc chủ đề này |
| wrongQuestionIds   | number[] | không  | Đúng `wrongQuestionCount` ID khác nhau, thuộc môn và chủ đề đã chọn |
| wrongQuestionCount | number | có       | Số nguyên 1–30                                            |
| newQuestionCount   | number | không    | Số nguyên 0–20, mặc định 0                                |

**201 Created**: `data` là `QuestionSet`; nếu có dùng AI thì có thêm trường `quota` (dạng `AiQuota`).

**Lỗi:** `400 VALIDATION_ERROR`, `401`, `404 NOT_FOUND`, `409 NO_WRONG_QUESTIONS`, `429 AI_QUOTA_EXCEEDED`, `502 AI_PROVIDER_ERROR`

AI lỗi (kể cả khi không có câu mới hợp lệ nào) thì **không** tạo đề và **không** tính lượt AI, để người dùng thử lại hoặc đặt `newQuestionCount: 0`.

---

## 10. Quản trị

### Danh sách người dùng

`GET /api/admin/users` · Quyền: **Admin**

**Query:** `page`, `pageSize`, `q` (tìm trong `email` và `fullName`), `role`, `status` (`active` \| `locked`), `sort` (mặc định `-createdAt`). Các bộ lọc dùng kết hợp được với nhau.

**200 OK**: `data` là `User[]` (có `status` của từng người), kèm `meta`.

**Lỗi:** `400`, `401`, `403 FORBIDDEN`

---

### Đổi vai trò người dùng

`PATCH /api/admin/users/:id` · Quyền: **Admin**

**Body:** `role` (`"learner"` \| `"admin"`, bắt buộc)

**200 OK**: trả `User`.

Luôn còn ít nhất một admin đang hoạt động. Hai admin hạ vai trò nhau cùng lúc thì chỉ một lệnh thành công; lệnh kia trả `403` (hoặc `401` nếu người gửi vừa bị khóa).

**Lỗi:** `400`, `401`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CANNOT_CHANGE_OWN_ROLE`, `409 LAST_ACTIVE_ADMIN`

---

### Khóa, mở khóa tài khoản

`PATCH /api/admin/users/:id/status` · Quyền: **Admin**

**Body:** `status` (`"active"` \| `"locked"`, bắt buộc)

```json
{ "status": "locked" }
```

**200 OK**: trả `User` sau khi cập nhật.

| Thao tác           | Ảnh hưởng                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Khóa (`locked`)    | Thu hồi ngay mọi phiên đang mở của tài khoản đó: request kế tiếp nhận `401`. Không đăng nhập được bằng mật khẩu (`403 ACCOUNT_LOCKED`) hay bằng Google (`oauthError=account_locked`) |
| Mở khóa (`active`) | Đăng nhập lại được. Phiên cũ **không** dùng lại được, phải đăng nhập lại                                                                                                             |

- Không xóa môn học, đề hay lịch sử làm bài; không đổi vai trò hay mật khẩu.
- Gửi đúng trạng thái đang có (ví dụ khóa tài khoản đã khóa) thì vẫn trả `200`, không thu hồi phiên thêm lần nữa.
- Luôn còn ít nhất một admin đang hoạt động. Hai admin khóa nhau cùng lúc thì chỉ một lệnh thành công; lệnh kia trả `401` vì người gửi vừa bị khóa.

**Lỗi:**

- `400 VALIDATION_ERROR`: `id` hoặc `status` không hợp lệ (`details[].field` là `status`).
- `401 UNAUTHENTICATED`: chưa đăng nhập, hoặc chính admin gửi yêu cầu vừa bị khóa.
- `403 FORBIDDEN`: không phải admin.
- `404 NOT_FOUND`: không có người dùng này.
- `409 CANNOT_CHANGE_OWN_STATUS`: tự khóa hoặc mở khóa chính mình.
- `409 LAST_ACTIVE_ADMIN`: khóa admin đang hoạt động cuối cùng.

---

### Tổng quan hệ thống

`GET /api/admin/stats/overview` · Quyền: **Admin**

Tổng hợp số liệu vận hành toàn hệ thống (tích lũy từ đầu, phát sinh mới trong ngày hôm nay và chuỗi xu hướng theo ngày giờ Việt Nam `Asia/Ho_Chi_Minh`). Tách biệt hoàn toàn với `GET /api/stats/overview` (chỉ thống kê kết quả cá nhân của người đang đăng nhập).

**Query**

| Tham số | Mặc định | Ghi chú                                                                          |
| ------- | -------- | -------------------------------------------------------------------------------- |
| days    | `7`      | Chỉ cho phép `7` (7 ngày gần nhất) hoặc `30` (30 ngày gần nhất), bao gồm hôm nay |

**200 OK** (rút gọn mảng `daily`)

```json
{
  "data": {
    "days": 7,
    "timezone": "Asia/Ho_Chi_Minh",
    "from": "2026-12-21",
    "to": "2026-12-27",
    "totals": {
      "userCount": 25,
      "lockedUserCount": 2,
      "subjectCount": 18,
      "questionCount": 340,
      "questionSetCount": 42,
      "submittedAttemptCount": 96
    },
    "today": {
      "newUserCount": 3,
      "subjectCount": 2,
      "questionCount": 15,
      "questionSetCount": 4,
      "submittedAttemptCount": 7
    },
    "daily": [
      {
        "date": "2026-12-21",
        "newUserCount": 0,
        "submittedAttemptCount": 0
      },
      {
        "date": "2026-12-27",
        "newUserCount": 3,
        "submittedAttemptCount": 7
      }
    ]
  }
}
```

Quy tắc:

- Ranh giới ngày tính từ `00:00` đến trước `00:00` ngày kế tiếp theo múi giờ `Asia/Ho_Chi_Minh` (UTC+7), dùng chung quy ước ngày với `GET /api/admin/stats/ai-usage` và `GET /api/stats/today`.
- `totals`: tổng tích lũy toàn hệ thống tính tới thời điểm hiện tại. `userCount` gồm mọi vai trò và trạng thái; `lockedUserCount` là số tài khoản hiện đang có `status = "locked"`.
- `today`: số lượng bản ghi mới phát sinh trong ngày `to` (hôm nay theo giờ Việt Nam). `lockedUserCount` là trạng thái hiện tại (không lưu thời điểm khóa) nên chỉ có ở `totals`.
- `submittedAttemptCount` (ở cả `totals`, `today` và `daily`) chỉ đếm các lượt làm bài **đã nộp** (`submittedAt` khác `null`, gồm cả `practice` và `exam`). Lượt chưa nộp không được tính; lượt bắt đầu từ hôm trước nhưng nộp hôm nay được tính cho hôm nay (theo `submittedAt`).
- `daily` luôn có đúng `days` phần tử sắp tăng dần theo `date` từ `from` đến `to`; ngày không có đăng ký mới hoặc lượt nộp mới vẫn xuất hiện với giá trị `0`.
- Chỉ trả số liệu tổng hợp toàn hệ thống, không gửi thông tin định danh cá nhân hay dữ liệu học tập riêng của người học.

**Lỗi:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`

---

### Thống kê lượt sử dụng AI

`GET /api/admin/stats/ai-usage` · Quyền: **Admin**

Tổng hợp số **lượt sử dụng AI đã ghi nhận theo quota** (bảng `ai_usage`) trên toàn hệ thống theo ngày giờ Việt Nam (`Asia/Ho_Chi_Minh`) và theo nhóm chức năng.

**Query**

| Tham số | Mặc định | Ghi chú                                                                                     |
| ------- | -------- | ------------------------------------------------------------------------------------------- |
| days    | `7`      | Chỉ cho phép `1` (hôm nay), `7` (7 ngày gần nhất) hoặc `30` (30 ngày gần nhất), gồm hôm nay |

**200 OK** (rút gọn mảng `daily`)

```json
{
  "data": {
    "days": 7,
    "timezone": "Asia/Ho_Chi_Minh",
    "from": "2026-12-20",
    "to": "2026-12-26",
    "usageCount": 12,
    "uniqueUserCount": 3,
    "byAction": {
      "generate": 5,
      "solve": 4,
      "review": 3
    },
    "daily": [
      {
        "date": "2026-12-20",
        "usageCount": 0,
        "uniqueUserCount": 0,
        "byAction": {
          "generate": 0,
          "solve": 0,
          "review": 0
        }
      },
      {
        "date": "2026-12-26",
        "usageCount": 4,
        "uniqueUserCount": 2,
        "byAction": {
          "generate": 2,
          "solve": 1,
          "review": 1
        }
      }
    ]
  }
}
```

Quy tắc:

- Đơn vị đếm là **lượt sử dụng AI ghi nhận theo quota** (mỗi lần gọi AI thành công có trừ hạn mức ngày tạo 1 bản ghi `ai_usage`), **không phải** số token, chi phí hay số lượng câu hỏi đã sinh/giải.
- Các thao tác không phát sinh cuộc gọi AI (ví dụ: tạo đề ôn với `newQuestionCount = 0`, sử dụng lại kết quả từ cache, yêu cầu bị từ chối hoặc lỗi phía nhà cung cấp AI) không tạo bản ghi `ai_usage` nên không bị đếm. Việc Admin xem báo cáo chỉ đọc dữ liệu, không ghi thêm lượt.
- Ranh giới ngày tính từ `00:00` đến trước `00:00` ngày kế tiếp theo múi giờ `Asia/Ho_Chi_Minh` (UTC+7), đồng nhất với cách đặt lại hạn mức của `GET /api/ai/quota`.
- `uniqueUserCount` ở cấp ngoài là số tài khoản riêng biệt có ít nhất 1 lượt sử dụng AI trong toàn khoảng `[from, to]` (một người dùng nhiều ngày chỉ tính là 1, nên có thể nhỏ hơn tổng `daily[].uniqueUserCount`).
- `daily` luôn có đúng `days` phần tử sắp tăng dần theo `date` từ `from` đến `to`; ngày không có lượt nào vẫn xuất hiện với các số đếm bằng `0`.
- Không trả thông tin định danh cá nhân người học, prompt, nội dung đề hay khóa API.

**Lỗi:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`

---

## 11. Kế hoạch học tập (Thời gian biểu)

### Danh sách công việc học tập

`GET /api/study-tasks` · Quyền: **Đăng nhập**

**Query:** `from` (`YYYY-MM-DD`, tùy chọn), `to` (`YYYY-MM-DD`, tùy chọn). Trả về danh sách công việc của tài khoản hiện tại sắp theo `date`, `time`, `id` tăng dần.

**200 OK**: `{ "data": StudyTask[] }`

### Tạo công việc học tập

`POST /api/study-tasks` · Quyền: **Đăng nhập**

**Body:** `date` (`YYYY-MM-DD`, bắt buộc), `title` (1–300 ký tự, bắt buộc), `time` (`HH:mm`, bắt buộc), `completed` (boolean, mặc định `false`).

**201 Created**: `{ "data": StudyTask }`

### Cập nhật công việc học tập

`PATCH /api/study-tasks/:id` · Quyền: **Chủ sở hữu**

**Body:** Ít nhất một trường trong `date`, `title`, `time`, `completed`.

**200 OK**: `{ "data": StudyTask }`

### Xóa công việc học tập

`DELETE /api/study-tasks/:id` · Quyền: **Chủ sở hữu**

**204 No Content**

**Lỗi chung:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `404 NOT_FOUND`
