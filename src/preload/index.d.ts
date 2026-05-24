import type { WeChatAPI } from './index'

declare global {
  interface Window {
    wechatAPI: WeChatAPI
  }
}
