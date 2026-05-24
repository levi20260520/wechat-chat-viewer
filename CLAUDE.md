# Project

WeChat SQLite Viewer

本项目是：
“用户手动提供 key 的数据库查看器”

不是：
自动提取微信 key 的工具。

---

# Tech Stack

- Electron
- React
- TypeScript
- Zustand
- TailwindCSS
- better-sqlite3-multiple-ciphers

---

# Architecture

- src/main/
  Electron 主进程 + 数据库层 (index, database/, services/, ipc/, utils/)

- src/preload/
  IPC 桥接 (contextBridge)

- src/renderer/src/
  React 前端 (components/, hooks/, stores/)

- src/shared/
  共享类型、常量、工具函数

- tests/
  测试脚本和 fixtures

---

# Rules

禁止：

- 自动提取微信 key
- 内存扫描
- 注入微信进程
- 自动修改 database/core/*

所有数据库操作：

必须经过 preload.ts IPC。

---

# Coding Style

- 使用 TypeScript
- 尽量避免 any
- UI 使用 TailwindCSS
- 不允许引入 Redux

---

# Current Status

已完成：

- SQLite 数据库解密 (v3/v4/pbkdf2)
- 会话列表 (联系人列表、虚拟滚动、排序/筛选、pin/hide/color label、批量操作)
- 消息展示 (虚拟滚动、日期分隔、多消息类型渲染、图片灯箱、媒体画廊)
- 全文搜索 (全局搜索 + 会话内搜索、大小写敏感/正则、搜索历史)
- 导出 (TXT/CSV/HTML/MD/JSON 5种格式、时间/类型筛选、进度追踪、取消)
- 快捷键、暗色模式、紧凑模式、自适应字体、全屏模式、书签、消息隐藏等

---

# Commands

开发：

```bash
npm install
npm run dev
```

打包：

```bash
npm run build
```
