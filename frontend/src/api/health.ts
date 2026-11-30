export type HealthData = {
  status: 'ok' | 'error'
  database: 'ok' | 'error'
}

export type HealthResponse = {
  data: HealthData
}

const API_URL = import.meta.env.VITE_API_URL

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  if (!API_URL) {
    throw new Error('Chưa cấu hình VITE_API_URL')
  }

  let response: Response

  try {
    response = await fetch(`${API_URL.replace(/\/+$/, '')}/api/health`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
      signal,
    })
  } catch (error) {
    if (signal?.aborted) {
      throw error
    }

    throw new Error('Không thể kết nối đến backend')
  }

  if (response.status !== 200 && response.status !== 503) {
    throw new Error(`Health API trả về HTTP ${response.status}`)
  }

  const result: unknown = await response.json()

  if (
    typeof result !== 'object' ||
    result === null ||
    !('data' in result) ||
    typeof result.data !== 'object' ||
    result.data === null ||
    !('status' in result.data) ||
    !('database' in result.data) ||
    !['ok', 'error'].includes(String(result.data.status)) ||
    !['ok', 'error'].includes(String(result.data.database))
  ) {
    throw new Error('Dữ liệu Health API không hợp lệ')
  }

  return result as HealthResponse
}
