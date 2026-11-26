# 构建与发布

## 开发运行

Node.js 20+，执行 `npm start`。运行 `npm test` 检查排程、课表解析、本地服务、模型配置与番茄循环。浏览器回归需要 Python Playwright、Chromium、openpyxl；可通过 `CHROMIUM` 环境变量指定浏览器。

## Windows x64 便携包

1. 从 [Electron 官方 Releases](https://github.com/electron/electron/releases) 获取经过 Windows 验收的稳定版 `electron-v<version>-win32-x64.zip` 和该版本的 `SHASUMS256.txt`。核对对应文件的 SHA-256，保留 Electron 及 Chromium 许可证通知。
2. 安装 Python 3.11+，在源码目录执行（用真实文件名和官方摘要替换占位符）：

```powershell
python tools/build-portable.py electron-vVERSION-win32-x64.zip release/StudyPlanner-1.0-Windows-x64.zip --sha256 OFFICIAL_SHA256
```

构建脚本检查运行时哈希、x64 PE 文件头、许可证文件和输出 ZIP CRC。打包不等于 Windows 执行验收；必须在目标机器完整解压验证启动、退出、数据恢复、自启开启/关闭、远程 API 和悬浮窗。不要把原作者的未经核验运行时用于公开发布。

## GitHub 发布

源码根目录上传到仓库主分支；不提交运行时、用户数据、密钥、ZIP 或 EXE。确认原作者和维护者对公开发行及许可证达成一致后，创建 `v1.0.0` 标签和 Release。Release 先设为草稿或预发行版，附件上传完整 Windows ZIP 和 SHA-256 校验文件，正文使用 `RELEASE_NOTES_1.0.0.md`。真实 Windows 验收完成后再标为正式发行。

下载 URL 形式：`https://github.com/OWNER/REPO/releases/download/v1.0.0/StudyPlanner-1.0-Windows-x64.zip`。发布后可将 README 的下载入口替换为实际链接。

## 维护约定

保留现有数据字段和存储键；修改之前检查引用，优先复用 `src/core.js` 与现有服务接口。中文或英文注释解释约束和理由，关键边界采用中英双语；避免长篇文件头、装饰性分隔线及重复实现。用户数据、密钥、原始课表不提交仓库。不要在未经原作者授权时自行指定第一方许可证。
