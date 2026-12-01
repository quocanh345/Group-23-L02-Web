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
