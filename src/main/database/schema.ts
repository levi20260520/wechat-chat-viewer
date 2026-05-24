// WeChat database table and column names

export const TABLES = {
  MSG: 'MSG',
  CONTACT: 'Contact',
  SESSION: 'Session',
  CHAT_ROOM: 'ChatRoom',
  NAME2ID: 'Name2ID',
  MEDIA_MSG: 'MediaMSG'
} as const

export const MSG_COLUMNS = {
  LOCAL_ID: 'local_id',
  MSG_SVR_ID: 'MsgSvrID',
  TALKER_ID: 'TalkerId',
  TYPE: 'Type',
  SUB_TYPE: 'SubType',
  IS_SENDER: 'IsSender',
  CREATE_TIME: 'CreateTime',
  SEQUENCE: 'Sequence',
  STR_CONTENT: 'StrContent',
  COMPRESS_CONTENT: 'CompressContent',
  BYTES_EXTRA: 'BytesExtra',
  DISPLAY_CONTENT: 'DisplayContent',
  STATUS: 'Status'
} as const

export const CONTACT_COLUMNS = {
  USER_NAME: 'UserName',
  ALIAS: 'Alias',
  NICK_NAME: 'NickName',
  REMARK: 'Remark',
  AVATAR_PATH: 'AvatarImgPath',
  TYPE: 'Type'
} as const

// WeChat message Type codes
export enum WeChatMsgType {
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

// File/Link/Quote subtypes for Type=49
export enum WeChatMsgSubType {
  FILE = 6,
  LINK = 5,
  QUOTE = 57,
  FORWARD = 19,
  MINIAPP_1 = 33,
  MINIAPP_2 = 36,
  TRANSFER = 2000
}
