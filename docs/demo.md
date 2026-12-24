# Kịch bản demo

Kịch bản cho buổi demo EduQuiz, đi theo vòng chính trong `ROADMAP.md`:

```
Tạo đề (thủ công hoặc AI sinh từ tài liệu)
→ Làm bài thi thử
→ Xem kết quả và danh sách câu sai
→ AI sinh đề ôn tập từ các câu sai
```

Tổng thời gian dự kiến: khoảng 14 phút, cộng 1 phút nếu làm bước quản trị.

## 1. Chuẩn bị

Cài máy demo theo [README mục 6](../README.md#6-chạy-bản-demo-trên-máy). Trước buổi demo khoảng 30 phút:

- [ ] Mở Docker Desktop, chạy `npm run db:up`.
- [ ] Chạy `npm --prefix backend run demo:seed` để tài khoản demo về đúng dữ liệu ban đầu. Lệnh này cũng xóa lượt AI đã dùng trong ngày của tài khoản demo.
- [ ] Nếu làm bước 8: chạy `npm --prefix backend run prisma:seed` một lần để có tài khoản `admin@example.com` / `Admin@345`.
- [ ] Chạy `npm run demo` (hoặc `npm run demo:start` nếu đã build).
- [ ] Chạy bước 4 một lần, giữ lại đề AI vừa tạo làm đề dự phòng (xem mục 3). Làm **sau** `demo:seed`, vì `demo:seed` xóa mọi môn và đề của tài khoản demo.
- [ ] Mở sẵn file văn bản ở mục 4 để copy khi làm bước 2, và file tài liệu nguồn cho bước 4.
- [ ] Đăng nhập thử `demo@example.com` / `Demo@345`, mở trang Thống kê thấy 11 lượt đã nộp.
- [ ] Tắt thông báo của máy, phóng to trình duyệt (`Ctrl` `+`) để người xem đọc được.

Trang chủ, Tạo đề tự động và Cài đặt chưa xong nên đang ẩn khỏi menu (#162); Trạng thái hệ thống chỉ hiện với admin. Tạo đề đi đường Danh sách môn → chọn môn → Danh sách đề kiểm tra. Mã môn thay đổi sau mỗi lần `demo:seed`, nên đừng lưu sẵn link có mã môn; đi bằng menu.

## 2. Các bước

| #   | Bước                                     | Người làm          | Thời gian |
| --- | ---------------------------------------- | ------------------ | --------- |
| 0   | Giới thiệu bài toán và vòng chính        | @quocanh345        | 1 phút    |
| 1   | Đăng nhập, xem dữ liệu có sẵn            | @kiv7754           | 1 phút    |
| 2   | Dán văn bản thành câu hỏi                | @duyhoang0176-hash | 2 phút    |
| 3   | Tạo đề thủ công                          | @duyhoang0176-hash | 1,5 phút  |
| 4   | AI sinh câu hỏi từ tài liệu              | @kiv7754           | 2,5 phút  |
| 5   | Thi thử có đồng hồ, nộp bài, xem kết quả | @quocanh345        | 2,5 phút  |
| 6   | Lịch sử và thống kê câu hay sai          | @quocanh345        | 1,5 phút  |
| 7   | AI tạo đề ôn từ câu sai rồi làm đề đó    | @kiv7754           | 2 phút    |
| 8   | (Tùy chọn) Quản trị người dùng           | @duyhoang0176-hash | 1 phút    |
| 9   | Kết thúc, nhận câu hỏi                   | @quocanh345        | 0,5 phút  |

Ai làm bước nào chốt lại sau buổi tập thử; đổi người thì sửa bảng này.

### Bước 0. Giới thiệu

- Bài toán: người học cần đề để ôn và thi thử, soạn đề tay tốn thời gian.
- EduQuiz: tạo đề bằng tay, dán văn bản hoặc nhờ AI; làm bài; xem câu sai; AI tạo đề ôn từ chính các câu sai.
- Nói trước: dữ liệu là tài khoản demo đã dùng 2 tuần.

### Bước 1. Đăng nhập, xem dữ liệu có sẵn

1. Mở http://localhost:5173, đăng nhập `demo@example.com` / `Demo@345`.
2. Trang Danh sách môn có 3 môn: Mạng máy tính, Cơ sở dữ liệu, Lập trình JavaScript.
3. Chọn **Mạng máy tính** → **Ngân hàng câu hỏi →**: 12 câu, có chủ đề và độ khó.

### Bước 2. Dán văn bản thành câu hỏi

1. Ở Ngân hàng câu hỏi của Mạng máy tính, bấm **Nhập nhiều câu hỏi**.
2. Dán văn bản ở mục 4, bấm **Phân tích văn bản**.
3. Chỉ cho người xem 2 câu đã tách đúng đáp án. Có thể bấm **Chỉnh sửa** một câu để cho thấy sửa được trước khi lưu.
4. Bấm **Lưu 2 câu hỏi vào ngân hàng**. Tổng số câu hỏi lên 14.

### Bước 3. Tạo đề thủ công

1. Quay lại chi tiết môn → **Danh sách đề kiểm tra →** → **+ Tạo đề**.
2. Tên đề: `Đề demo trực tiếp`. Chọn 5 câu, trong đó có 2 câu vừa nhập.
3. Bấm **Tạo đề**. Đề mới hiện trong danh sách.

Đề ngắn 5 câu để bước 5 làm nhanh.

### Bước 4. AI sinh câu hỏi từ tài liệu

> Chưa có trên `main`: chờ #50 (API) và #55 (màn hình). Khi merge, @kiv7754 ghi lại các thao tác cụ thể ở đây.

1. Mở màn hình AI sinh câu hỏi, dán tài liệu nguồn ngắn (một đoạn khoảng 300 chữ).
2. Chờ AI trả kết quả. Nói trong lúc chờ: AI đọc tài liệu và sinh câu hỏi kèm đáp án, người dùng duyệt trước khi lưu.
3. Lưu câu hỏi và tạo đề AI.

Chờ quá 30 giây hoặc báo lỗi → làm theo mục 3.

### Bước 5. Thi thử, nộp bài, xem kết quả

1. Bấm menu **Chế độ làm bài**.
2. Chọn môn **Mạng máy tính**, đề **Đề demo trực tiếp (5 câu)**, chọn **Thi thử — Có giới hạn thời gian**, đặt **5** phút.
3. Bấm **Bắt đầu làm bài**. Chỉ cho người xem đồng hồ đếm ngược ở góc phải và lưới số câu bên dưới.
4. Trả lời cả 5 câu, cố ý chọn sai 1–2 câu để có câu sai cho bước 7.
5. Bấm **Nộp bài thi**, bấm **OK** ở hộp xác nhận.
6. Trang Kết quả bài làm: điểm, số câu đúng. Bấm **Câu sai / chưa làm** để lọc, mở **Chi tiết** một câu để xem lời giải thích.

Có thể nói thêm: hết giờ mà chưa nộp thì bài tự nộp.

### Bước 6. Lịch sử và thống kê

1. Menu **Lịch sử làm bài**: lượt vừa nộp ở đầu bảng. Lọc **Thi thử** để thấy các lượt thi thử trước đó; bấm **Xem lại** mở lại kết quả.
2. Menu **Thống kê**: số lượt đã nộp lên 12, điểm trung bình, tỉ lệ đúng.
3. Phần **Theo chủ đề**: chủ đề yếu nhất ở đầu. Bấm **Xem câu sai** của chủ đề đó để lọc danh sách **Câu hay sai** bên dưới.

### Bước 7. AI tạo đề ôn từ câu sai

> Chưa có trên `main`: chờ #54 (API) và #59 (giao diện). Khi merge, @kiv7754 ghi lại các thao tác cụ thể ở đây.

1. Từ danh sách câu hay sai, tạo đề ôn bằng AI.
2. Làm đề ôn đó ở chế độ **Ôn tập**: chọn đáp án là thấy đúng sai và lời giải thích ngay.

Chờ quá 30 giây hoặc báo lỗi → làm theo mục 3.

### Bước 8. (Tùy chọn) Quản trị người dùng

1. **Đăng xuất**, đăng nhập `admin@example.com` / `Admin@345`.
2. Menu **Quản trị hệ thống**: danh sách người dùng, lọc theo vai trò, **Đổi vai trò**.
3. Chỉ đổi vai trò của tài khoản `learner@example.com`, đổi xong thì đổi lại. Không đụng tới tài khoản demo và tài khoản admin đang dùng.

### Bước 9. Kết thúc

- Nhắc lại vòng chính vừa chạy.
- Hướng phát triển: nhập PDF/Word, biểu đồ thống kê, học theo nhóm (phần Mở rộng trong `ROADMAP.md`).

## 3. Khi AI chậm hoặc lỗi

Trước buổi demo:

- Kiểm tra máy demo có Internet và `backend/.env` có đủ key lẫn tên model AI ([README mục 2, bước 5](../README.md#bước-5-cấu-hình-ai)); chạy thử lệnh `generate-questions` ở đó.
- Chạy `demo:seed` để lượt AI trong ngày của tài khoản demo về 0. Còn bao nhiêu lượt thì xem bằng `GET /api/ai/quota`.
- Tạo sẵn một đề AI (bước 4) và một đề ôn từ câu sai (bước 7), đặt tên có chữ "dự phòng".
- Quay lại màn hình cả vòng chính trong buổi tập thử, lưu video trên máy demo.

Trong lúc demo:

| Tình huống                | Làm gì                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| AI trả lời chậm           | Nói về cách AI xử lý trong lúc chờ. Quá 30 giây thì chuyển sang đề dự phòng, nói "đây là đề AI tạo từ cùng tài liệu lúc chuẩn bị". |
| AI báo lỗi hoặc hết lượt  | Không thử lại quá một lần. Chuyển sang đề dự phòng.                                                                                |
| Mất Internet              | Phát Wi-Fi từ điện thoại. Không được thì dùng đề dự phòng; các bước không có AI vẫn chạy bình thường.                              |
| Không mở được đề dự phòng | Mở video quay sẵn, tua tới đoạn AI.                                                                                                |

Không sửa `.env` hay khởi động lại server trong lúc demo.

## 4. Tài liệu dùng khi demo

Văn bản cho bước 2:

```
Câu 1: Giao thức nào dùng để gửi email?
A. SMTP
B. FTP
C. DHCP
D. ARP
Đáp án: A

Câu 2: Cổng mặc định của HTTPS là bao nhiêu?
A. 21
B. 80
C. 443
D. 8080
Đáp án: C
```

Tài liệu nguồn cho bước 4: nhóm chọn một đoạn ngắn thuộc môn Mạng máy tính, lưu thành file trên máy demo trước buổi tập thử.

## 5. Nhật ký tập thử

| Ngày       | Người tham gia                | Môi trường                                        | Kết quả                                                        | Vấn đề cần sửa                                                                    |
| ---------- | ----------------------------- | ------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 20/12/2026 | Chạy tự động (Chrome chạy ẩn) | Bản build như `npm run demo`, dữ liệu `demo:seed` | Bước 1, 2, 3, 5, 6, 8 chạy đúng. Bước 4, 7 chưa có trên `main` | Chưa phải buổi tập của nhóm: cần tập lại với người trình bày thật và đo thời gian |
