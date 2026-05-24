# WeChat Chat Viewer

一个 Electron 桌面应用，用于浏览和导出本地微信聊天记录。

**本应用不是自动提取微信密钥的工具。** 用户需要手动提供数据库目录和密钥。

## 功能

- **会话列表** — 按时间/名称/未读数排序，pin/隐藏/颜色标签，分组折叠，批量操作
- **消息展示** — 虚拟滚动、7 种消息类型（文本/图片/视频/语音/贴纸/文件/系统）、灯箱、媒体画廊
- **搜索** — 全局全文搜索 + 会话内搜索，支持大小写敏感和正则
- **筛选** — 按类型/发信人/时间范围/时段/消息长度/链接/已发送/已接收 多维度过滤
- **导出** — TXT / CSV / HTML / Markdown / JSON 5 种格式，支持时间/类型筛选和批量选中导出
- **其他** — 暗色模式、紧凑模式、全屏、书签、消息隐藏、会话笔记、快捷键

## 系统要求

- Windows 10+ (x64)
- Node.js >= 22.12.0 (仅开发)
- 微信数据库目录和数据库密钥（用户需自行获取）

## 开发

```bash
# 安装依赖
npm install

# 启动开发模式
npm run dev

# 类型检查
npm run typecheck
```

## 打包

```bash
# 构建前端和 Electron 代码
npm run build

# 打包为 NSIS 安装包 (release/WeChat Chat Viewer Setup x.x.x.exe)
npm run dist:win

# 仅打包目录 (不生成安装包)
npm run pack
```

## 项目结构

```
src/
├── main/          # Electron 主进程 (数据库层、IPC、服务)
│   ├── database/  # SQLite 查询 (v3/v4/pbkdf2)
│   ├── services/  # 消息、联系人、导出、媒体 服务
│   ├── ipc/       # IPC 处理器
│   └── utils/     # 解压、解密工具
├── preload/       # IPC 桥接 (contextBridge)
├── renderer/src/  # React 前端
│   ├── components/ # UI 组件
│   ├── hooks/     # 自定义 hooks
│   └── stores/    # Zustand 状态管理
└── shared/        # 共享类型、常量、工具
```

## 技术栈

- **Electron** 桌面框架
- **React 19** + TypeScript
- **Zustand** 状态管理
- **TailwindCSS** 样式
- **better-sqlite3-multiple-ciphers** SQLite 解密
- **@tanstack/react-virtual** 虚拟滚动

## 许可

MIT
