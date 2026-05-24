# Release Checklist

## 发布前检查

### 代码质量
- [ ] `npm run typecheck` 通过 (零错误)
- [ ] `npm run build` 通过 (main + preload + renderer)
- [ ] 源代码无 `console.log` / `debugger` / 调试按钮

### 配置检查
- [ ] `package.json` version 版本号正确
- [ ] `package.json` author 已填写
- [ ] `electron-builder.yml` appId 和 productName 正确
- [ ] `electron-builder.yml` icon 路径指向有效文件 (`resources/icon.png`)
- [ ] `electron-builder.yml` copyright 年份正确

### 打包
- [ ] 执行 `npm run dist:win` 成功
- [ ] `release/WeChat Chat Viewer Setup x.x.x.exe` 生成且可安装
- [ ] 安装后桌面快捷方式有效
- [ ] 安装后开始菜单快捷方式有效
- [ ] 应用可正常启动和关闭
- [ ] 测试：连接数据库 → 浏览会话 → 查看消息 → 搜索 → 导出

### 安全
- [ ] 无自动提取密钥代码
- [ ] 无内存扫描代码
- [ ] 无注入微信进程代码
- [ ] 所有数据库操作经过 IPC (contextBridge)
- [ ] `tests/fixtures/` 已加入 `.gitignore` (不提交真实数据库)

### 产出物
- [ ] `release/WeChat Chat Viewer Setup x.x.x.exe` — NSIS 安装包
- [ ] `release/win-unpacked/` — 解压版 (便携运行)

### 清理
- [ ] `node_modules/` 和 `dist*/` 不在版本控制中
- [ ] `release/` 不在版本控制中
- [ ] `tests/fixtures/` 不在版本控制中

## 发布步骤

```bash
# 1. 更新版本号 (package.json)
# 2. 构建
npm run build

# 3. 打包 Windows 安装包
npm run dist:win

# 4. 输出位置
#    安装包: release/WeChat Chat Viewer Setup <version>.exe
#    解压版: release/win-unpacked/

# 5. (可选) 自检
npm run self-check
```
