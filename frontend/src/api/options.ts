import { subjectsApi } from './subjects'
import type { PaginatedRespone } from './types'

// Liên kết đến lịch sử và trang làm bài có thể chọn môn hoặc đề ở các trang sau.
export async function loadOptions<T>(
  getPage: (page: number) => Promise<PaginatedRespone<T>>,
) {
  const { data, meta } = await getPage(1)
  const options = [...data]
  const pages = Math.ceil(meta.total / meta.pageSize)
  for (let page = 2; page <= pages; page++) {
    const response = await getPage(page)
    options.push(...response.data)
  }
  return options
}

export function loadSubjects() {
  return loadOptions((page) =>
    subjectsApi.getAll({ page, pageSize: 100, sort: 'name' }),
  )
}
