# Changelog

## 1.0.0 — 2026-12-20

首个版本。

- 新增：DSH 宿主半侧插件 `dsh-pet-position-memory`，启动时自动给已安装的 dsh-pet 桌面运行时（0.4.14）打「位置记忆」补丁。
  - `preload.js`：`window.petBridge.petPosGet / petPosSet`，读写 `~/.dsh/dsh-pet/desktop-positions.json`。
  - `sprite.js`：`persistCustomPos()` + `customPos` 访问器，位置变化自动落盘。
  - `sprite/init.js`：启动时读取存档并恢复位置（第一帧就在上次的位置）。
- 幂等：已打过则跳过；首次改动前备份原文件到 `~/.dsh/dsh-pet/patch-backup-position-memory/`。
- 自愈：dsh-pet 重装/升级后下次启动自动重打；锚点不匹配时只记 `failed`，不写坏文件。
- 状态输出：`~/.dsh/dsh-pet-position-memory/status.json`。
- 实测：DSH 0.3.0-rc.4 + dsh-pet 0.4.14（Windows 桌面模式）；跨重启位置保持通过。
