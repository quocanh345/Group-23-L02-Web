import type { ApiErrorRespone, ErrorDetail } from './types'

const API_URL = import.meta.env.VITE_API_URL

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: object
}

export class ApiError extends Error {
  status: number
  code: string
  details: ErrorDetail[]
  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

// AuthProvider đăng ký hàm này để biết khi phiên đăng nhập hết hạn
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  if (!API_URL) {
    throw new Error('Chưa cấu hình VITE_API_URL')
  }

  const { method = 'GET', body } = options
  //const method = options.method ?? 'GET';
  //const body = options.body;

  let response: Response

  try {
    response = await fetch(`${API_URL.replace(/\/+$/, '')}${path}`, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối đến máy chủ')
  }

  // 401 ở API khác /api/auth/* nghĩa là cookie đã hết hạn hoặc bị xóa.
  // Riêng /api/auth/login trả 401 khi sai mật khẩu, nên bỏ qua cả nhóm /api/auth/.
  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    unauthorizedHandler?.()
  }

  if (!response.ok) {
    const result: ApiErrorRespone | null = await response
      .json()
      .catch(() => null)

    throw new ApiError(
      response.status,
      result?.error?.code ?? 'HTTP_ERROR',
      result?.error?.message ?? `Yêu cầu thất bại (${response.status})`,
      result?.error?.details ?? [],
    )
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export async function apiBlobRequest(
  path: string,
  signal?: AbortSignal,
): Promise<Blob> {
  if (!API_URL) {
    throw new Error('Chưa cấu hình VITE_API_URL')
  }

  let response: Response

  try {
    response = await fetch(`${API_URL.replace(/\/+$/, '')}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'image/webp,image/*,*/*;q=0.8',
      },
      signal,
    })
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof DOMException && error.name === 'AbortError')
    ) {
      throw error
    }

    throw new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối đến máy chủ')
  }

  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    unauthorizedHandler?.()
  }

  if (!response.ok) {
    const result: ApiErrorRespone | null = await response
      .json()
      .catch(() => null)

    throw new ApiError(
      response.status,
      result?.error?.code ?? 'HTTP_ERROR',
      result?.error?.message ?? `Không thể tải hình ảnh (${response.status})`,
      result?.error?.details ?? [],
    )
  }

  const contentType = response.headers.get('content-type') ?? ''
  const blob = await response.blob()

  if (!contentType.startsWith('image/') || blob.size === 0) {
    throw new ApiError(
      response.status,
      'INVALID_IMAGE',
      'Dữ liệu hình minh họa không hợp lệ',
    )
  }

  return blob
}
