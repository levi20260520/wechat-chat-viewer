import { useState, useCallback, useRef } from 'react'
import type { MessageDTO } from '../../../shared/types/message'

const PAGE_SIZE = 50

export function useMessages(sessionId: string | null) {
  const [messages, setMessages] = useState<MessageDTO[]>([])
  const [loading, setLoading] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [total, setTotal] = useState(0)
  const [highlightMessageId, setHighlightMessageId] = useState<string | null>(null)
  const offsetRef = useRef(0)
  const loadingRef = useRef(false)
  const sessionRef = useRef(sessionId)
  sessionRef.current = sessionId

  const loadMessages = useCallback(async (initialOffset?: number) => {
    if (!sessionId || loadingRef.current) return
    loadingRef.current = true
    setLoading(true)
    try {
      const offset = initialOffset ?? offsetRef.current
      const result = await window.wechatAPI.getMessages({
        sessionId,
        offset,
        limit: PAGE_SIZE
      })
      if (sessionRef.current !== sessionId) return
      setMessages((prev) => [...prev, ...result.messages])
      setHasMore(result.hasMore)
      setTotal(result.total)
      offsetRef.current = offset + result.messages.length
    } finally {
      if (sessionRef.current === sessionId) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }, [sessionId])

  const loadMore = useCallback(() => {
    if (hasMore && !loadingRef.current) loadMessages()
  }, [hasMore, loadMessages])

  const reset = useCallback(() => {
    setMessages([])
    setHasMore(true)
    setTotal(0)
    offsetRef.current = 0
    loadingRef.current = false
    setHighlightMessageId(null)
  }, [])

  const jumpToMessage = useCallback(async (messageId: string) => {
    if (!sessionId) return

    // Find offset of the target message
    const offset = await window.wechatAPI.getMessageOffset({ sessionId, messageId })
    if (offset === null) return

    // Reset and load from that offset
    setMessages([])
    setHasMore(true)
    setTotal(0)
    offsetRef.current = Math.max(0, offset - Math.floor(PAGE_SIZE / 2))
    loadingRef.current = false
    setHighlightMessageId(messageId)

    // Load the page containing the target
    if (!sessionRef.current || sessionRef.current !== sessionId) return
    loadingRef.current = true
    setLoading(true)
    try {
      const result = await window.wechatAPI.getMessages({
        sessionId,
        offset: offsetRef.current,
        limit: PAGE_SIZE
      })
      if (sessionRef.current !== sessionId) return
      setMessages(result.messages)
      setHasMore(result.hasMore)
      setTotal(result.total)
      offsetRef.current = offsetRef.current + result.messages.length
    } finally {
      if (sessionRef.current === sessionId) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }, [sessionId])

  const jumpToDate = useCallback(async (timestamp: number) => {
    if (!sessionId) return

    const offset = await window.wechatAPI.getDateOffset({ sessionId, timestamp })
    if (offset === null) return

    setMessages([])
    setHasMore(true)
    setTotal(0)
    offsetRef.current = Math.max(0, offset - Math.floor(PAGE_SIZE / 2))
    loadingRef.current = false
    setHighlightMessageId(null)

    if (!sessionRef.current || sessionRef.current !== sessionId) return
    loadingRef.current = true
    setLoading(true)
    try {
      const result = await window.wechatAPI.getMessages({
        sessionId,
        offset: offsetRef.current,
        limit: PAGE_SIZE
      })
      if (sessionRef.current !== sessionId) return
      setMessages(result.messages)
      setHasMore(result.hasMore)
      setTotal(result.total)
      offsetRef.current = offsetRef.current + result.messages.length
    } finally {
      if (sessionRef.current === sessionId) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }, [sessionId])

  return { messages, loading, hasMore, total, highlightMessageId, loadMore, loadMessages, reset, jumpToMessage, jumpToDate }
}
