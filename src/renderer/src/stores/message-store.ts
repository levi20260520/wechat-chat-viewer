import { create } from 'zustand'
import type { MessageDTO } from '../../../shared/types/message'

interface MessageState {
  messagesBySession: Record<string, MessageDTO[]>
  loadingState: 'idle' | 'loading' | 'loaded'
  hasMoreBySession: Record<string, boolean>
  totalBySession: Record<string, number>

  setMessages: (sessionId: string, messages: MessageDTO[]) => void
  appendMessages: (sessionId: string, messages: MessageDTO[]) => void
  setLoadingState: (state: 'idle' | 'loading' | 'loaded') => void
  setHasMore: (sessionId: string, hasMore: boolean) => void
  setTotal: (sessionId: string, total: number) => void
  clearSession: (sessionId: string) => void
}

export const useMessageStore = create<MessageState>((set) => ({
  messagesBySession: {},
  loadingState: 'idle',
  hasMoreBySession: {},
  totalBySession: {},

  setMessages: (sessionId, messages) =>
    set((s) => ({
      messagesBySession: { ...s.messagesBySession, [sessionId]: messages }
    })),

  appendMessages: (sessionId, messages) =>
    set((s) => ({
      messagesBySession: {
        ...s.messagesBySession,
        [sessionId]: [...(s.messagesBySession[sessionId] || []), ...messages]
      }
    })),

  setLoadingState: (loadingState) => set({ loadingState }),

  setHasMore: (sessionId, hasMore) =>
    set((s) => ({
      hasMoreBySession: { ...s.hasMoreBySession, [sessionId]: hasMore }
    })),

  setTotal: (sessionId, total) =>
    set((s) => ({
      totalBySession: { ...s.totalBySession, [sessionId]: total }
    })),

  clearSession: (sessionId) =>
    set((s) => {
      const { [sessionId]: _, ...restMessages } = s.messagesBySession
      const { [sessionId]: __, ...restHasMore } = s.hasMoreBySession
      const { [sessionId]: ___, ...restTotal } = s.totalBySession
      return {
        messagesBySession: restMessages,
        hasMoreBySession: restHasMore,
        totalBySession: restTotal
      }
    })
}))
