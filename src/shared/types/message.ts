export enum MessageType {
  TEXT = 1,
  IMAGE = 3,
  VOICE = 34,
  CARD = 42,
  VIDEO = 43,
  EMOJI = 47,
  LOCATION = 48,
  FILE_LINK_QUOTE = 49,
  SYSTEM = 10000,
  SYSTEM_ACTION = 10002
}

export interface MessageDTO {
  id: string
  serverId: string
  talkerId: number
  type: MessageType
  subType: number | null
  isSent: boolean
  timestamp: number
  sortOrder: number
  content: string
  compressedContent: Uint8Array | null
  extraData: Uint8Array | null
  displayText: string | null
  status: number
  // Computed fields
  senderName: string
  mediaPaths: string[]
  isGroupMessage: boolean
  formattedContent: string
}

export interface PaginatedMessages {
  messages: MessageDTO[]
  total: number
  hasMore: boolean
}
