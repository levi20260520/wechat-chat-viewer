import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '../shared/constants/ipc-channels'
import type { SessionDTO, ContactDTO, ContactDetailDTO } from '../shared/types/contact'
import type { MessageDTO, PaginatedMessages } from '../shared/types/message'
import type { ExportFormat, ExportResult, ExportProgress } from '../shared/types/export'

// Reuse types that are still needed
export type DecryptStatus = 'idle' | 'connecting' | 'ready' | 'error'
export interface DecryptResult { decrypted: string[]; failed: string[] }

const api = {
  decryptManual: (params: { dataDir: string; key: string }): Promise<DecryptResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.DECRYPT_MANUAL, params),

  getDecryptStatus: (): Promise<DecryptStatus> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_DECRYPT_STATUS),

  getSessions: (): Promise<SessionDTO[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_SESSIONS),

  getContacts: (): Promise<ContactDTO[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_CONTACTS),

  getMessages: (params: { sessionId: string; offset: number; limit: number }): Promise<PaginatedMessages> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MESSAGES, params),

  searchMessages: (params: { query: string; sessionId?: string; messageTypes?: number[] }): Promise<MessageDTO[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.SEARCH_MESSAGES, params),

  getMessageCount: (sessionId: string): Promise<number> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MESSAGE_COUNT, sessionId),

  getMessageOffset: (params: { sessionId: string; messageId: string }): Promise<number | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MESSAGE_OFFSET, params),

  getSessionStats: (sessionId: string): Promise<{ totalCount: number; mediaCount: number; firstTimestamp: number | null; lastTimestamp: number | null } | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_SESSION_STATS, sessionId),

  getDateOffset: (params: { sessionId: string; timestamp: number }): Promise<number | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_DATE_OFFSET, params),

  getMediaPath: (messageId: string): Promise<string | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MEDIA_PATH, messageId),

  showItemInFolder: (messageId: string): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.SHOW_ITEM_IN_FOLDER, messageId),

  openFile: (messageId: string): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_FILE, messageId),

  showPathInFolder: (filePath: string): void =>
    ipcRenderer.send(IPC_CHANNELS.SHOW_PATH_IN_FOLDER, filePath),

  getContactDetail: (params: { userName: string; talkerId?: number }): Promise<ContactDetailDTO | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_CONTACT_DETAIL, params),

  getMediaMessages: (params: { sessionId: string; offset: number; limit: number }): Promise<{ messages: any[]; total: number; hasMore: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MEDIA_MESSAGES, params),

  exportChat: (params: {
    sessionId: string
    format: ExportFormat
    outputPath: string
    timeRange?: [number, number]
    messageTypes?: number[]
    messageIds?: string[]
  }): Promise<ExportResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_CHAT, params),

  cancelExport: (jobId: string): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.CANCEL_EXPORT, jobId),

  showSaveDialog: (params: { defaultName: string; filters?: { name: string; extensions: string[] }[] }): Promise<{ cancelled: boolean; filePath: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.SHOW_SAVE_DIALOG, params),

  onExportProgress: (callback: (progress: ExportProgress) => void): (() => void) => {
    const handler = (_event: any, progress: ExportProgress): void => callback(progress)
    ipcRenderer.on(IPC_CHANNELS.EXPORT_PROGRESS, handler)
    return () => { ipcRenderer.removeListener(IPC_CHANNELS.EXPORT_PROGRESS, handler) }
  },

  // Window controls
  minimizeWindow: (): void => ipcRenderer.send(IPC_CHANNELS.MINIMIZE_WINDOW),
  maximizeWindow: (): void => ipcRenderer.send(IPC_CHANNELS.MAXIMIZE_WINDOW),
  closeWindow: (): void => ipcRenderer.send(IPC_CHANNELS.CLOSE_WINDOW),
  toggleAlwaysOnTop: (): void => ipcRenderer.send(IPC_CHANNELS.TOGGLE_ALWAYS_ON_TOP),
  onAlwaysOnTopChanged: (callback: (isOnTop: boolean) => void): (() => void) => {
    const handler = (_event: any, isOnTop: boolean): void => callback(isOnTop)
    ipcRenderer.on(IPC_CHANNELS.ALWAYS_ON_TOP_CHANGED, handler)
    return () => { ipcRenderer.removeListener(IPC_CHANNELS.ALWAYS_ON_TOP_CHANGED, handler) }
  },
  onWindowStateChange: (callback: (state: string) => void): (() => void) => {
    const handler = (_event: any, state: string): void => callback(state)
    ipcRenderer.on(IPC_CHANNELS.WINDOW_STATE_CHANGED, handler)
    return () => { ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_STATE_CHANGED, handler) }
  }
}

contextBridge.exposeInMainWorld('wechatAPI', api)

export type WeChatAPI = typeof api
