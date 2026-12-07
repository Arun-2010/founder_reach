import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { api, type Mode } from '@/lib/api'

export function useMode(): Mode {
  const [params] = useSearchParams()
  return params.get('workspace') === 'demo' ? 'demo' : 'local'
}

export function route(path: string, mode: Mode, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params)
  if (mode === 'demo') query.set('workspace', 'demo')
  return query.size ? path + '?' + query.toString() : path
}

export function useResource<T>(path: string, enabled = true) {
  const mode = useMode()
  return useQuery({ queryKey: [mode, path], queryFn: ({ signal }) => api<T>(mode, path, { signal }), enabled })
}

export function useRefresh() {
  const client = useQueryClient()
  const mode = useMode()
  return () => client.invalidateQueries({ queryKey: [mode] })
}
