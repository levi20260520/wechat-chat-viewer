export const IPC_CHANNELS = {
  // Database connection
  DECRYPT_MANUAL: 'wechat:decrypt-manual' as const,
  GET_DECRYPT_STATUS: 'wechat:get-decrypt-status' as const,
  // Contacts & Sessions
  GET_SESSIONS: 'wechat:get-sessions' as const,
  GET_CONTACTS: 'wechat:get-contacts' as const,

  // Messages
  GET_MESSAGES: 'wechat:get-messages' as const,
  SEARCH_MESSAGES: 'wechat:search-messages' as const,
  GET_MESSAGE_COUNT: 'wechat:get-message-count' as const,
  GET_MESSAGE_OFFSET: 'wechat:get-message-offset' as const,
  GET_SESSION_STATS: 'wechat:get-session-stats' as const,
  GET_DATE_OFFSET: 'wechat:get-date-offset' as const,
  GET_MEDIA_PATH: 'wechat:get-media-path' as const,
  GET_MEDIA_MESSAGES: 'wechat:get-media-messages' as const,
  GET_CONTACT_DETAIL: 'wechat:get-contact-detail' as const,

  // Export
  EXPORT_CHAT: 'wechat:export-chat' as const,
  CANCEL_EXPORT: 'wechat:cancel-export' as const,
  EXPORT_PROGRESS: 'wechat:export-progress' as const,
  SHOW_SAVE_DIALOG: 'dialog:show-save' as const,

  // Shell
  SHOW_ITEM_IN_FOLDER: 'shell:show-item-in-folder' as const,
  SHOW_PATH_IN_FOLDER: 'shell:show-path-in-folder' as const,
  OPEN_FILE: 'shell:open-file' as const,

  // Window controls
  MINIMIZE_WINDOW: 'window:minimize' as const,
  MAXIMIZE_WINDOW: 'window:maximize' as const,
  CLOSE_WINDOW: 'window:close' as const,
  WINDOW_STATE_CHANGED: 'window:state-changed' as const,
  TOGGLE_ALWAYS_ON_TOP: 'window:toggle-always-on-top' as const,
  ALWAYS_ON_TOP_CHANGED: 'window:always-on-top-changed' as const
} as const
