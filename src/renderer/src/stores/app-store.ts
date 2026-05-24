import { create } from 'zustand'

const DENSITY_KEY = 'wechat-viewer-compact-mode'
const LAST_SESSION_KEY = 'wechat-viewer-last-session'

function loadCompactMode(): boolean {
  try {
    return localStorage.getItem(DENSITY_KEY) === 'true'
  } catch {
    return false
  }
}

function saveCompactMode(compact: boolean): void {
  try {
    localStorage.setItem(DENSITY_KEY, String(compact))
  } catch { /* ignore */ }
}

type DecryptStatus = 'idle' | 'connecting' | 'ready' | 'error'

interface AppState {
  decryptStatus: DecryptStatus
  errorMessage: string | null

  // Session selection
  selectedSessionId: string | null
  pendingExportSessionId: string | null

  // Session navigation history
  sessionHistory: string[]
  historyPos: number

  // UI state
  sidebarCollapsed: boolean
  compactMode: boolean
  toast: string | null

  // Actions
  setDecryptStatus: (status: DecryptStatus) => void
  setErrorMessage: (msg: string | null) => void
  setSelectedSessionId: (id: string | null) => void
  setPendingExportSessionId: (id: string | null) => void
  navigateBack: () => string | null
  navigateForward: () => string | null
  toggleSidebar: () => void
  toggleCompactMode: () => void
  showToast: (message: string) => void
}

export const useAppStore = create<AppState>((set, get) => ({
  decryptStatus: 'idle',
  errorMessage: null,
  selectedSessionId: null,
  pendingExportSessionId: null,
  sessionHistory: [],
  historyPos: -1,
  sidebarCollapsed: false,
  compactMode: loadCompactMode(),
  toast: null,

  setDecryptStatus: (status) => set({ decryptStatus: status }),
  setErrorMessage: (msg) => set({ errorMessage: msg }),
  setSelectedSessionId: (id) => {
    try { localStorage.setItem(LAST_SESSION_KEY, id || '') } catch { /* ignore */ }
    set((state) => {
      if (id && id !== state.selectedSessionId) {
        // Push to history: truncate any forward entries, then add
        const hist = state.sessionHistory.slice(0, state.historyPos + 1)
        hist.push(id)
        // Keep last 50 entries
        if (hist.length > 50) hist.shift()
        return { selectedSessionId: id, sessionHistory: hist, historyPos: hist.length - 1 }
      }
      return { selectedSessionId: id }
    })
  },
  setPendingExportSessionId: (id) => set({ pendingExportSessionId: id }),
  navigateBack: () => {
    const { sessionHistory, historyPos } = get()
    if (historyPos <= 0) return null
    const newPos = historyPos - 1
    const id = sessionHistory[newPos]
    try { localStorage.setItem(LAST_SESSION_KEY, id || '') } catch { /* ignore */ }
    set({ selectedSessionId: id, historyPos: newPos })
    return id
  },
  navigateForward: () => {
    const { sessionHistory, historyPos } = get()
    if (historyPos >= sessionHistory.length - 1) return null
    const newPos = historyPos + 1
    const id = sessionHistory[newPos]
    try { localStorage.setItem(LAST_SESSION_KEY, id || '') } catch { /* ignore */ }
    set({ selectedSessionId: id, historyPos: newPos })
    return id
  },
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  toggleCompactMode: () => set((state) => {
    const next = !state.compactMode
    saveCompactMode(next)
    return { compactMode: next }
  }),
  showToast: (message) => set({ toast: message })
}))
