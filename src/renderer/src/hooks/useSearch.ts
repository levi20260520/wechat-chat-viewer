import { useState, useCallback, useRef } from 'react'
import type { MessageDTO } from '../../../shared/types/message'

export function useSearch() {
  const [results, setResults] = useState<MessageDTO[]>([])
  const [loading, setLoading] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>()

  const search = useCallback(async (query: string, sessionId?: string) => {
    if (!query.trim()) {
      setResults([])
      return
    }

    setLoading(true)
    try {
      const msgs = await window.wechatAPI.searchMessages({
        query: query.trim(),
        sessionId
      })
      setResults(msgs)
    } catch {
      setResults([])
    } finally {
      setLoading(false)
    }
  }, [])

  const debouncedSearch = useCallback(
    (query: string, sessionId?: string) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      timeoutRef.current = setTimeout(() => search(query, sessionId), 300)
    },
    [search]
  )

  const clearResults = useCallback(() => {
    setResults([])
  }, [])

  return { results, loading, search: debouncedSearch, clearResults }
}
