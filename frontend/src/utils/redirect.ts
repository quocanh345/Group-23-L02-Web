export const DEFAULT_REDIRECT = '/dashboard'

// Trang cần quay lại sau khi đăng nhập (do ProtectedRoute lưu vào state).
// Chỉ nhận đường dẫn nội bộ dạng "/..." để không chuyển ra trang ngoài.
export function getRedirectPath(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from

  if (
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//')
  ) {
    return from
  }

  return DEFAULT_REDIRECT
}
