import { create } from 'zustand'
import type { SessionDTO, ContactDTO } from '../../../shared/types/contact'

const HIDDEN_KEY = 'wechat-viewer-hidden-sessions'
const PINNED_KEY = 'wechat-viewer-pinned-sessions'
const BOOKMARKS_KEY = 'wechat-viewer-bookmarked-messages'
const HIDDEN_MESSAGES_KEY = 'wechat-viewer-hidden-messages'
const NOTES_KEY = 'wechat-viewer-session-notes'
const COLORS_KEY = 'wechat-viewer-session-colors'
const NAMES_KEY = 'wechat-viewer-session-names'

function loadHiddenIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveHiddenIds(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids))
  } catch {
    // ignore
  }
}

function loadPinnedIds(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function savePinnedIds(ids: string[]): void {
  try {
    localStorage.setItem(PINNED_KEY, JSON.stringify(ids))
  } catch {
    // ignore
  }
}

function loadBookmarkedIds(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveBookmarkedIds(ids: string[]): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(ids))
  } catch {
    // ignore
  }
}

function loadHiddenMessageIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_MESSAGES_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveHiddenMessageIds(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_MESSAGES_KEY, JSON.stringify(ids))
  } catch {
    // ignore
  }
}

function loadSessionNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NOTES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveSessionNotes(notes: Record<string, string>): void {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes))
  } catch {
    // ignore
  }
}

function loadSessionColors(): Record<string, string> {
  try {
    const raw = localStorage.getItem(COLORS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveSessionColors(colors: Record<string, string>): void {
  try {
    localStorage.setItem(COLORS_KEY, JSON.stringify(colors))
  } catch {
    // ignore
  }
}

function loadSessionNames(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NAMES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveSessionNames(names: Record<string, string>): void {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names))
  } catch {
    // ignore
  }
}

function applyPinned(sessions: SessionDTO[], pinnedIds: string[]): SessionDTO[] {
  const pinnedSet = new Set(pinnedIds)
  return sessions.map((s) => (pinnedSet.has(s.id) ? { ...s, isPinned: true } : s))
}

interface ContactState {
  sessions: SessionDTO[]
  contacts: ContactDTO[]
  selectedSessionId: string | null
  searchQuery: string
  loading: boolean
  hiddenSessionIds: string[]
  pinnedSessionIds: string[]
  bookmarkedMessageIds: string[]
  hiddenMessageIds: string[]
  lastRefreshTime: number | null
  sessionNotes: Record<string, string>
  sessionColors: Record<string, string>
  sessionNames: Record<string, string>

  setSessions: (sessions: SessionDTO[]) => void
  setContacts: (contacts: ContactDTO[]) => void
  setSelectedSessionId: (id: string | null) => void
  setSearchQuery: (query: string) => void
  setLoading: (loading: boolean) => void
  markAsRead: (sessionId: string) => void
  markAsUnread: (sessionId: string) => void
  markAllAsRead: () => void
  togglePin: (sessionId: string) => void
  toggleBookmark: (messageId: string) => void
  toggleHideMessage: (messageId: string) => void
  hideSession: (sessionId: string) => void
  unhideSession: (sessionId: string) => void
  setSessionNote: (sessionId: string, note: string) => void
  setSessionColor: (sessionId: string, color: string) => void
  setSessionName: (sessionId: string, name: string) => void
  batchMarkAsRead: (sessionIds: string[]) => void
  batchHide: (sessionIds: string[]) => void
  batchPin: (sessionIds: string[], pin: boolean) => void
}

export const useContactStore = create<ContactState>((set) => ({
  sessions: [],
  contacts: [],
  selectedSessionId: null,
  searchQuery: '',
  loading: false,
  hiddenSessionIds: loadHiddenIds(),
  pinnedSessionIds: loadPinnedIds(),
  bookmarkedMessageIds: loadBookmarkedIds(),
  hiddenMessageIds: loadHiddenMessageIds(),
  lastRefreshTime: null,
  sessionNotes: loadSessionNotes(),
  sessionColors: loadSessionColors(),
  sessionNames: loadSessionNames(),

  setSessions: (sessions) =>
    set((state) => ({
      sessions: applyPinned(sessions, state.pinnedSessionIds),
      lastRefreshTime: Date.now()
    })),
  setContacts: (contacts) => set({ contacts }),
  setSelectedSessionId: (id) => set({ selectedSessionId: id }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setLoading: (loading) => set({ loading }),
  markAsRead: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId ? { ...s, unreadCount: 0 } : s
      )
    })),
  markAsUnread: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === sessionId && s.unreadCount === 0 ? { ...s, unreadCount: 1 } : s
      )
    })),
  markAllAsRead: () =>
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.unreadCount > 0 ? { ...s, unreadCount: 0 } : s
      )
    })),
  togglePin: (sessionId) =>
    set((state) => {
      const isPinned = state.pinnedSessionIds.includes(sessionId)
      const nextIds = isPinned
        ? state.pinnedSessionIds.filter((id) => id !== sessionId)
        : [...state.pinnedSessionIds, sessionId]
      savePinnedIds(nextIds)
      return {
        pinnedSessionIds: nextIds,
        sessions: state.sessions.map((s) =>
          s.id === sessionId ? { ...s, isPinned: !isPinned } : s
        )
      }
    }),
  hideSession: (sessionId) =>
    set((state) => {
      const next = [...state.hiddenSessionIds, sessionId]
      saveHiddenIds(next)
      return { hiddenSessionIds: next }
    }),
  unhideSession: (sessionId) =>
    set((state) => {
      const next = state.hiddenSessionIds.filter((id) => id !== sessionId)
      saveHiddenIds(next)
      return { hiddenSessionIds: next }
    }),
  toggleBookmark: (messageId) =>
    set((state) => {
      const isBookmarked = state.bookmarkedMessageIds.includes(messageId)
      const nextIds = isBookmarked
        ? state.bookmarkedMessageIds.filter((id) => id !== messageId)
        : [...state.bookmarkedMessageIds, messageId]
      saveBookmarkedIds(nextIds)
      return { bookmarkedMessageIds: nextIds }
    }),
  toggleHideMessage: (messageId) =>
    set((state) => {
      const isHidden = state.hiddenMessageIds.includes(messageId)
      const nextIds = isHidden
        ? state.hiddenMessageIds.filter((id) => id !== messageId)
        : [...state.hiddenMessageIds, messageId]
      saveHiddenMessageIds(nextIds)
      return { hiddenMessageIds: nextIds }
    }),
  setSessionNote: (sessionId, note) =>
    set((state) => {
      const next = { ...state.sessionNotes, [sessionId]: note }
      if (!note) delete next[sessionId]
      saveSessionNotes(next)
      return { sessionNotes: next }
    }),
  setSessionColor: (sessionId, color) =>
    set((state) => {
      const next = { ...state.sessionColors, [sessionId]: color }
      if (!color) delete next[sessionId]
      saveSessionColors(next)
      return { sessionColors: next }
    }),
  setSessionName: (sessionId, name) =>
    set((state) => {
      const next = { ...state.sessionNames, [sessionId]: name }
      if (!name) delete next[sessionId]
      saveSessionNames(next)
      return { sessionNames: next }
    }),
  batchMarkAsRead: (sessionIds) =>
    set((state) => {
      const idSet = new Set(sessionIds)
      return {
        sessions: state.sessions.map((s) =>
          idSet.has(s.id) ? { ...s, unreadCount: 0 } : s
        )
      }
    }),
  batchHide: (sessionIds) =>
    set((state) => {
      const existing = new Set(state.hiddenSessionIds)
      for (const id of sessionIds) existing.add(id)
      const next = [...existing]
      saveHiddenIds(next)
      return { hiddenSessionIds: next }
    }),
  batchPin: (sessionIds, pin) =>
    set((state) => {
      let nextIds: string[]
      if (pin) {
        const existing = new Set(state.pinnedSessionIds)
        for (const id of sessionIds) existing.add(id)
        nextIds = [...existing]
      } else {
        const removeSet = new Set(sessionIds)
        nextIds = state.pinnedSessionIds.filter((id) => !removeSet.has(id))
      }
      savePinnedIds(nextIds)
      return {
        pinnedSessionIds: nextIds,
        sessions: state.sessions.map((s) =>
          sessionIds.includes(s.id) ? { ...s, isPinned: pin } : s
        )
      }
    })
}))