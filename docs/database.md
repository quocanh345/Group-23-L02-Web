# Thiết kế cơ sở dữ liệu

File này giải thích thiết kế CSDL: có những bảng nào, vì sao thiết kế như vậy, ràng buộc nào cần giữ. Định nghĩa chạy thật nằm ở [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).

**Hai file phải luôn khớp nhau.** Đổi bảng, cột, ràng buộc hay quy tắc xóa thì sửa cả `schema.prisma` lẫn file này, kèm migration mới, trong **cùng một PR**. Cách tạo migration xem `README.md` mục 5.

Hệ quản trị: PostgreSQL 18. ORM: Prisma 7.

## Sơ đồ

```mermaid
erDiagram
    users ||--o{ subjects : "tạo"
    users ||--o{ attempts : "làm bài"
    users ||--o{ ai_usage : "gọi AI"
    users ||--o{ password_reset_tokens : "xin đặt lại mật khẩu"
    users ||--o{ study_tasks : "lập kế hoạch"
    subjects ||--o{ questions : "chứa"
    subjects ||--o{ question_sets : "chứa"
    question_sets ||--o{ set_questions : "gồm"
    questions ||--o{ set_questions : "nằm trong"
    questions ||--|{ answer_options : "có"
    question_sets ||--o{ attempts : "được làm"
    attempts ||--o{ attempt_answers : "gồm"
    questions ||--o{ attempt_answers : "được trả lời"
    answer_options |o--o{ attempt_answers : "được chọn"
    questions ||--o{ question_images : "có ảnh"
questions ||--o{ question_ai_solutions : "có lời giải AI"
answer_options |o--o{ question_ai_solutions : "được AI đề xuất"

    users {
        int id PK
        varchar email UK "tối đa 255"
        varchar password_hash "đã mã hóa, NULL nếu chỉ đăng nhập bằng Google"
        varchar google_id UK "mã tài khoản Google, NULL nếu chưa liên kết"
        varchar full_name "tối đa 100"
        user_role role "learner | admin, mặc định learner"
        user_status status "active | locked, mặc định active"
        int session_version "tăng khi thu hồi phiên, mặc định 0"
        timestamptz created_at
    }
    password_reset_tokens {
        int id PK
        int user_id FK "users.id"
        char token_hash UK "SHA-256 của mã, 64 ký tự hex"
        timestamptz expires_at
        timestamptz used_at "NULL khi chưa dùng"
        timestamptz created_at
    }
    subjects {
        int id PK
        int owner_id FK "users.id"
        varchar name "tối đa 150"
        text description "NULL được"
        timestamptz created_at
    }
    question_sets {
        int id PK
        int subject_id FK "subjects.id"
        varchar title "tối đa 200"
        question_set_type type "manual | ai | review, mặc định manual"
        varchar share_code UK "tối đa 32, NULL khi không chia sẻ"
        timestamptz shared_at "NULL khi không chia sẻ"
        timestamptz created_at
    }
    questions {
        int id PK
        int subject_id FK "subjects.id"
        text content
        text explanation "NULL được"
        varchar topic "tối đa 100, NULL được"
        difficulty difficulty "easy | medium | hard, mặc định medium"
        question_source source "manual | ai, mặc định manual"
        text source_excerpt "đoạn trích tài liệu làm căn cứ, NULL nếu nhập tay"
        timestamptz created_at
        timestamptz updated_at "Prisma tự cập nhật"
    }
    set_questions {
        int set_id PK, FK "question_sets.id"
        int question_id PK, FK "questions.id"
        int position "thứ tự câu trong đề"
    }
    answer_options {
        int id PK
        int question_id FK "questions.id"
        text content
        boolean is_correct "mặc định false"
        int position
    }
    attempts {
        int id PK
        int user_id FK "users.id"
        int set_id FK "question_sets.id"
        attempt_mode mode "practice | exam"
        int time_limit_sec "NULL nếu không giới hạn"
        timestamptz started_at
        timestamptz submitted_at "NULL khi đang làm"
        decimal score "NULL khi chưa nộp"
    }
    attempt_answers {
        int id PK
        int attempt_id FK "attempts.id"
        int question_id FK "questions.id"
        int selected_option_id FK "answer_options.id, NULL nếu bỏ trống"
        boolean is_correct
    }
    ai_usage {
        int id PK
        int user_id FK "users.id"
        ai_action action "generate | solve | review"
        timestamptz created_at
    }

    question_ai_solutions {
    int id PK
    int question_id FK "questions.id"
    ai_solution_detail_level detail_level "concise | detailed, mặc định concise"
    ai_solution_status status "solved | insufficient_context, mặc định solved"
    int suggested_option_id FK "answer_options.id, NULL nếu thiếu dữ kiện"
    int suggested_option_position "1..6, NULL nếu thiếu dữ kiện"
    text explanation
    varchar model "tối đa 100"
    char content_hash "SHA-256 nội dung câu hỏi, 64 ký tự hex"
    char options_hash "SHA-256 danh sách và thứ tự lựa chọn, 64 ký tự hex"
    char images_hash "SHA-256 danh sách và dữ liệu hình ảnh, 64 ký tự hex"
    timestamptz created_at
    timestamptz updated_at
}
    study_tasks {
        int id PK
        int user_id FK "users.id"
        varchar date "YYYY-MM-DD, tối đa 10"
        varchar title "tối đa 300"
        varchar time "HH:mm, tối đa 5"
        boolean completed "mặc định false"
        timestamptz created_at
        timestamptz updated_at
    }
```

Ký hiệu quan hệ: `||` đúng 1, `|o` 0 hoặc 1, `o{` 0 hoặc nhiều, `|{` 1 hoặc nhiều.

## Ý nghĩa từng bảng

Trong database dùng tên `snake_case`; trong code Prisma dùng tên model và field `camelCase` (ví dụ cột `password_hash` là field `passwordHash`).

| Bảng                    | Model Prisma         | Mỗi dòng là                                                |
| ----------------------- | -------------------- | ---------------------------------------------------------- |
| `users`                 | `User`               | Một tài khoản                                              |
| `subjects`              | `Subject`            | Một môn học do một người tạo                               |
| `questions`             | `Question`           | Một câu hỏi trong ngân hàng câu hỏi của môn                |
| `answer_options`        | `AnswerOption`       | Một lựa chọn (A, B, C...) của một câu hỏi                  |
| `question_sets`         | `QuestionSet`        | Một đề                                                     |
| `set_questions`         | `SetQuestion`        | "Câu X nằm trong đề Y ở vị trí Z"                          |
| `attempts`              | `Attempt`            | Một lần một người làm một đề                               |
| `attempt_answers`       | `AttemptAnswer`      | Một câu đã trả lời trong một lần làm bài                   |
| `ai_usage`              | `AiUsage`            | Một lần gọi AI thành công, dùng để giới hạn lượt theo ngày |
| `password_reset_tokens` | `PasswordResetToken` | Một mã đặt lại mật khẩu đã cấp cho một tài khoản           |
| `study_tasks`           | `StudyTask`          | Một công việc trong thời gian biểu học tập của người dùng  |

## Kiểu dữ liệu

### Quy ước chung

- `id`: số nguyên tự tăng (`SERIAL`).
- Thời gian: `timestamptz` (có múi giờ), độ chính xác mili giây, lưu theo UTC. `created_at` và `started_at` mặc định là thời điểm tạo dòng.
- Chuỗi có giới hạn dùng `varchar(n)`; chuỗi dài (nội dung câu hỏi, giải thích, đoạn trích) dùng `text`.
- `attempts.score`: `decimal(5,2)`, thang 10, 2 chữ số thập phân.

### Độ dài tối đa của cột chuỗi

| Cột                                | Kiểu           |
| ---------------------------------- | -------------- |
| `users.email`                      | `varchar(255)` |
| `users.password_hash`              | `varchar(255)` |
| `users.google_id`                  | `varchar(255)` |
| `users.full_name`                  | `varchar(100)` |
| `subjects.name`                    | `varchar(150)` |
| `question_sets.title`              | `varchar(200)` |
| `question_sets.share_code`         | `varchar(32)`  |
| `questions.topic`                  | `varchar(100)` |
| `password_reset_tokens.token_hash` | `char(64)`     |
| `study_tasks.date`                 | `varchar(10)`  |
| `study_tasks.title`                | `varchar(300)` |
| `study_tasks.time`                 | `varchar(5)`   |

Các cột chuỗi còn lại dùng `text`. Giới hạn độ dài khi nhận dữ liệu từ người dùng (ví dụ nội dung câu hỏi tối đa 5000 ký tự) do API kiểm tra, ghi ở `docs/api.md`.

### Enum

| Enum trong database | Enum trong Prisma | Giá trị                       | Dùng ở cột             | Mặc định          |
| ------------------- | ----------------- | ----------------------------- | ---------------------- | ----------------- |
| `user_role`         | `UserRole`        | `learner`, `admin`            | `users.role`           | `learner`         |
| `user_status`       | `UserStatus`      | `active`, `locked`            | `users.status`         | `active`          |
| `question_set_type` | `QuestionSetType` | `manual`, `ai`, `review`      | `question_sets.type`   | `manual`          |
| `difficulty`        | `Difficulty`      | `easy`, `medium`, `hard`      | `questions.difficulty` | `medium`          |
| `question_source`   | `QuestionSource`  | `manual`, `ai`                | `questions.source`     | `manual`          |
| `attempt_mode`      | `AttemptMode`     | `practice`, `exam`            | `attempts.mode`        | (bắt buộc truyền) |
| `ai_action`         | `AiAction`        | `generate`, `solve`, `review` | `ai_usage.action`      | (bắt buộc truyền) |

Thêm giá trị mới vào enum cần một migration mới.

## Quyết định thiết kế

1. **Câu hỏi thuộc môn, không thuộc đề.** Một câu nằm được trong nhiều đề qua bảng trung gian `set_questions`, nên sửa câu một lần là mọi đề cập nhật theo.
2. **Đáp án là bảng riêng**, để `attempt_answers` ghi được chính xác lựa chọn của người dùng.
3. **Lưu từng câu trả lời**, không chỉ lưu điểm, vì thống kê câu sai và đề ôn đều cần dữ liệu này.
4. **Không có bảng thống kê.** Câu hay sai được tính từ `attempt_answers` với `is_correct = false`, nên dữ liệu chỉ nằm một chỗ.
5. **Đề ôn từ câu sai** là một `question_sets` có `type = review`, trỏ lại các câu cũ qua `set_questions`.
6. **Giới hạn lượt AI** bằng cách đếm số dòng `ai_usage` của người dùng trong ngày.
7. **`attempt_answers.is_correct` được lưu lại lúc làm bài**, không tính lại từ đáp án hiện tại. Nhờ vậy sửa đáp án của câu hỏi sau này không làm thay đổi kết quả các bài đã làm.
8. **Đăng nhập bằng Google lưu ngay trên `users`**, không tách bảng riêng, vì dự án chỉ dùng một nhà cung cấp. `google_id` là trường `sub` trong `id_token` của Google: không đổi kể cả khi người dùng đổi email Google. Tài khoản tạo bằng Google có `password_hash = NULL`; tài khoản có sẵn được gộp thì giữ nguyên mật khẩu.
9. **Khóa tài khoản và thu hồi phiên dùng `users.status` và `users.session_version`.** JWT mang theo `session_version` lúc đăng nhập; mỗi request cần đăng nhập đọc lại `status`, `role`, `session_version` của người đó và từ chối nếu tài khoản bị khóa hoặc số không khớp. Muốn thu hồi mọi phiên của một người thì chỉ cần tăng `session_version` lên 1, không cần lưu danh sách token đã cấp. Khóa tài khoản tăng số này trong cùng giao dịch; mở khóa thì không giảm lại, nên phiên cũ không dùng lại được. Khóa không xóa dữ liệu học tập và không đổi vai trò hay mật khẩu.
10. **Mã đặt lại mật khẩu chỉ lưu dạng băm** (`token_hash`, SHA-256), không lưu mã gốc, để lộ database cũng không dùng được mã. Mã gốc chỉ gửi cho người dùng. Mỗi mã dùng một lần (`used_at`) và có hạn (`expires_at`). Quy ước cho tính năng đặt lại mật khẩu:
    - Cấp mã mới thì đánh dấu `used_at` cho các mã cũ còn hiệu lực của người đó, để chỉ mã mới nhất dùng được.
    - Dùng mã: trong **một giao dịch**, đánh dấu `used_at` của mã, cập nhật `password_hash`, tăng `session_version` (đăng xuất mọi nơi) và vô hiệu các mã còn lại của người đó.
    - Đặt lại mật khẩu **không đổi `status`**: tài khoản đang bị khóa vẫn bị khóa, chỉ admin mở khóa được.
    - Mỗi lần cấp mã mới, backend xóa các mã đã hết hạn quá 1 ngày (của mọi tài khoản), nên bảng không phình ra; chỉ mục `expires_at` phục vụ việc này.
11. **Chia sẻ đề dùng `question_sets.share_code` và `question_sets.shared_at`.** Khi bật chia sẻ, backend sinh chuỗi ngẫu nhiên 12 ký tự `base64url` (`UNIQUE`, tối đa 32 ký tự) chống đoán ID; tắt chia sẻ thì đặt cả hai cột về `NULL`. Khi người nhận lưu đề về tài khoản, toàn bộ đề, câu hỏi, đáp án và ảnh minh họa được sao chép độc lập trong một giao dịch nên việc đổi mã, tắt chia sẻ hoặc xóa đề gốc không ảnh hưởng tới các bản sao đã lưu.

## Quy tắc khi xóa

Mọi khóa ngoại dùng `ON DELETE CASCADE` (xóa dòng cha thì xóa luôn dòng con), trừ `attempt_answers.selected_option_id` dùng `ON DELETE SET NULL`.

| Khi xóa                       | Bị xóa theo                                                                                                 | Bị đổi                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Một tài khoản (`users`)       | Toàn bộ môn học, câu hỏi, đề, lượt làm bài, câu trả lời, `ai_usage` và `password_reset_tokens` của người đó |                                                                            |
| Một môn học (`subjects`)      | Câu hỏi, đáp án, đề của môn, các lượt làm đề đó và câu trả lời                                              |                                                                            |
| Một đề (`question_sets`)      | Dòng `set_questions` của đề, **các lượt làm đề đó và câu trả lời**                                          | Câu hỏi vẫn còn trong ngân hàng của môn                                    |
| Một câu hỏi (`questions`)     | Đáp án của câu, dòng `set_questions` chứa câu, **mọi câu trả lời cho câu đó trong lịch sử**                 |                                                                            |
| Một đáp án (`answer_options`) |                                                                                                             | `attempt_answers.selected_option_id` thành `NULL`, `is_correct` giữ nguyên |
| Một lượt làm bài (`attempts`) | Các câu trả lời của lượt đó                                                                                 |                                                                            |

Hệ quả cần nhớ khi viết code:

- **Xóa câu hỏi hoặc đề sẽ làm mất lịch sử làm bài liên quan**, nên thống kê câu sai cũng mất theo. Điểm (`attempts.score`) của các lượt đã nộp giữ nguyên nếu chỉ xóa câu hỏi. Frontend phải hỏi xác nhận và nói rõ điều này trước khi xóa.
- **Sửa đáp án bằng cách thay toàn bộ danh sách** (`PATCH /api/questions/:id` có gửi `options`) sẽ xóa các đáp án cũ. Các bài đã làm vẫn giữ đúng hay sai, nhưng không còn biết người dùng đã chọn đáp án nào (`selected_option_id` thành `NULL`).

## Chỉ mục (index)

| Bảng                    | Chỉ mục                 | Phục vụ                             |
| ----------------------- | ----------------------- | ----------------------------------- |
| `subjects`              | `owner_id`              | Danh sách môn của một người         |
| `question_sets`         | `subject_id`            | Danh sách đề của môn                |
| `questions`             | `subject_id`            | Ngân hàng câu hỏi của môn           |
| `answer_options`        | `question_id`           | Lấy đáp án của câu                  |
| `set_questions`         | `question_id`           | Tìm các đề chứa một câu             |
| `attempts`              | `(user_id, started_at)` | Lịch sử làm bài, sắp theo thời gian |
| `attempts`              | `set_id`                | Các lượt làm một đề                 |
| `attempt_answers`       | `question_id`           | Thống kê câu hay sai                |
| `attempt_answers`       | `selected_option_id`    | Đặt `NULL` nhanh khi xóa đáp án     |
| `ai_usage`              | `(user_id, created_at)` | Đếm lượt AI trong ngày              |
| `password_reset_tokens` | `user_id`               | Vô hiệu các mã cũ của một người     |
| `password_reset_tokens` | `expires_at`            | Dọn các mã hết hạn                  |
| `study_tasks`           | `(user_id, date)`       | Lấy danh sách công việc theo ngày   |

Khóa chính và các ràng buộc `UNIQUE` ở mục dưới cũng tự tạo chỉ mục.

## Ràng buộc

### Database tự đảm bảo

- `users.email` là duy nhất.
- `users.google_id` là duy nhất khi có giá trị: một tài khoản Google chỉ gắn với một tài khoản (nhiều dòng `NULL` vẫn được).
- `question_sets.share_code` là duy nhất khi có giá trị: mỗi mã chia sẻ trỏ tới tối đa một đề (nhiều dòng `NULL` vẫn được).
- `password_reset_tokens.token_hash` là duy nhất, nên tra mã chỉ ra đúng một dòng.
- Một câu không xuất hiện hai lần trong cùng một đề: khóa chính kép `(set_id, question_id)` của `set_questions`.
- Mỗi câu chỉ có một câu trả lời trong một lượt làm bài: `UNIQUE(attempt_id, question_id)` của `attempt_answers`. Người dùng đổi đáp án thì cập nhật dòng cũ, không thêm dòng mới.
- Mọi khóa ngoại phải trỏ tới dòng có thật, theo quy tắc xóa ở trên.

### Code phải tự kiểm tra

Database không kiểm tra được các điều sau, nên backend phải kiểm tra trước khi ghi:

- Mỗi câu hỏi có 2–6 đáp án và **đúng 1** đáp án đúng.
- `attempt_answers.question_id` phải thuộc đề của `attempts.set_id` tương ứng.
- `attempt_answers.selected_option_id`, nếu có, phải là đáp án của đúng `question_id` đó.
- `attempts.time_limit_sec` bắt buộc với `exam`, phải là `NULL` với `practice`.
- Luôn còn ít nhất một tài khoản `role = admin` và `status = active`. Mọi thao tác đổi `status` khóa các dòng admin đang hoạt động (`SELECT ... FOR UPDATE`) trong cùng giao dịch, nên hai admin khóa nhau cùng lúc cũng không làm mất admin cuối cùng.
