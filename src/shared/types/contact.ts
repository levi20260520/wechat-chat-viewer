export interface ContactDTO {
  userName: string
  alias: string | null
  nickName: string
  remark: string | null
  avatarPath: string | null
  type: number
}

export interface SessionDTO {
  id: string
  contactId: string
  displayName: string
  lastMessageTime: number
  lastMessagePreview: string
  unreadCount: number
  isGroup: boolean
  isMuted: boolean
  isPinned: boolean
  memberCount?: number
}

export interface ChatRoomDTO {
  chatRoomId: string
  displayName: string
  memberIds: string[]
  memberCount: number
  ownerId: string
  notice: string | null
}

export interface ContactDetailDTO {
  userName: string
  alias: string | null
  nickName: string
  remark: string | null
  type: number
  isGroup: boolean
  // Group-only fields
  memberCount?: number
  ownerId?: string
  notice?: string | null
  ownMessageCount?: number
}
