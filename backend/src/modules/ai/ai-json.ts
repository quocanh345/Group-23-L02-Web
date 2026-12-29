// Cứu phần còn dùng được của một JSON bị cắt ngang vì model hết token đầu ra
// (finish_reason "length"), ví dụ {"questions":[{...},{...},{"content":"Câu dở
//
// Chỉ giữ các phần tử đã viết xong của mảng nằm ngay trong object ngoài cùng
// (như "questions"), bỏ phần tử đang viết dở rồi đóng ngoặc lại. Không cắt bên
// trong một câu hỏi, để không tạo ra câu thiếu lựa chọn hay thiếu giải thích.
// Trả về null nếu không có phần tử nào viết xong.
export function salvageTruncatedJson(raw: string): string | null {
  const stack: string[] = []
  let inString = false
  let escaped = false
  let cut = -1

  for (let i = 0; i < raw.length; i++) {
    const char = raw[i]

    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }

    if (char === '"') {
      inString = true
    } else if (char === '{' || char === '[') {
      stack.push(char)
    } else if (char === '}' || char === ']') {
      const open = stack.pop()
      if ((char === '}') !== (open === '{')) return null

      // Vừa viết xong một phần tử của mảng cấp 2: {"questions":[ ... ]}
      if (stack.length === 2 && stack[0] === '{' && stack[1] === '[') {
        cut = i + 1
      }
    }
  }

  if (cut === -1) return null

  return `${raw.slice(0, cut)}]}`
}
