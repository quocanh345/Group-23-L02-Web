// Các trang có bộ lọc (lịch sử làm bài, thống kê) giữ bộ lọc và số trang trên URL,
// nên bấm Back vẫn về đúng chỗ cũ. Giá trị lạ trên URL thì bỏ qua (trả undefined),
// để trang dùng giá trị mặc định thay vì gửi request sai lên server.

export function pickOption<T extends string>(
  value: string | null,
  labels: Record<T, string>,
): T | undefined {
  return value !== null && Object.keys(labels).includes(value)
    ? (value as T)
    : undefined
}

export function toPositiveInt(value: string | null): number | undefined {
  return value !== null && /^[1-9]\d{0,8}$/.test(value)
    ? Number(value)
    : undefined
}

// Trả về bản sao của `current` đã áp các thay đổi; giá trị rỗng hoặc undefined thì xóa tham số đó.
export function withChanges(
  current: URLSearchParams,
  changes: Record<string, string | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(current)

  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value)
    else next.delete(key)
  }

  return next
}
