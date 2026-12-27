// Địa chỉ frontend, cùng giá trị với CORS_ORIGIN trong server.ts.
// Dùng để tạo liên kết gửi cho người dùng (chuyển trang sau khi đăng nhập
// Google, liên kết trong email), nên chỉ lấy từ cấu hình, không lấy từ request.
export const getFrontendOrigin = (): string =>
  (process.env.CORS_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '')
