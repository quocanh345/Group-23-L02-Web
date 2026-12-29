import { useEffect, useState } from 'react'

type BlockState<T> = {
  data: T | null
  loading: boolean
  error: string | null
}

export function useBlockData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<BlockState<T>>({
    data: null,
    loading: true,
    error: null,
  })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    load()
      .then((data) => {
        if (active) setState({ data, loading: false, error: null })
      })
      .catch((err: unknown) => {
        if (!active) return

        setState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Không tải được dữ liệu.',
        })
      })

    return () => {
      active = false
    }
  }, [load, reloadKey])

  const reload = () => {
    setState({ data: null, loading: true, error: null })
    setReloadKey((key) => key + 1)
  }

  return { ...state, reload }
}
