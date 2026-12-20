# dsh-pet-position-memory

> 让 **dsh-pet** 的桌面大肥鱼记住你上次把它拖到哪儿——重启 DSH 之后，它第一帧就出现在上次的位置，不用再拖一遍。

一个 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）插件：宿主半侧补丁式插件，不改 dsh-pet 本体配置，不改 dsh-pet 源码仓库，只在你本机已安装的 dsh-pet 桌面运行时上打一层幂等的小补丁。

- 作者：seashell666（Shell）
- 许可：MIT
- 适配：dsh-pet **0.4.14**（Windows 桌面模式），DSH **0.3.0-rc.4** 实测
- 插件包名：`dsh-pet-position-memory`

---

## 它解决什么问题

dsh-pet 桌面模式的默认行为：每次重启 DSH，大肥鱼都会回到配置里写的默认角落（`position.corner` / `marginX` / `marginY`），你在会话里拖出来的位置只存在于「本次会话内」——重启就丢，每次都得重拖。

本插件把「当前位置」存进一个本机 JSON 存档，下次桌宠启动时先读存档、直接落位。

- 存档文件：`~/.dsh/dsh-pet/desktop-positions.json`（`$DSH_HOME` 优先，下同）
  ```json
  { "main": { "rx": 0.099, "ry": 0.7898 } }
  ```
  `rx` / `ry` 是宠物中心相对虚拟桌面的归一化坐标（0~1），按宠物 `id` 分别记录（多只宠物互不干扰）。
- 右键菜单的「回到初始位置」照常可用：点了它会把存档一起清掉，下次重启就回到默认角落。

## 安装

> 建议先完全退出 DeepSeek Harness（窗口 + 托盘），装完再打开。

1. 克隆本仓库到本机任意目录（路径里最好别有空格）：

   ```powershell
   git clone https://github.com/seashell666/dsh-pet-position-memory.git
   ```

2. 以 `link:` 方式装进 desktop profile（先在终端里换到仓库所在目录，再执行）：

   ```powershell
   dsh plugin --profile desktop add link:<仓库绝对路径>
   ```

   `dsh` 不在 PATH 里时，用桌面端自带的：`%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd`。

3. 启动 DSH。插件会在启动时自动：
   - 找到本机已安装的 `dsh-pet`（扫描 `~/.dsh/profiles/*/node_modules/dsh-pet`）；
   - 给它的桌面运行时 `runtime/electron-helper/` 下三个文件打补丁（已打过就跳过）；
   - 把结果写进 `~/.dsh/dsh-pet-position-memory/status.json`。

   第一次启动时若桌宠窗口已先一步打开，补丁会在下一次启动/下次桌宠重开时生效。

### 怎么确认生效

- 看状态文件 `~/.dsh/dsh-pet-position-memory/status.json`：`patched` 里有 `preload.js / sprite.js / sprite/init.js` 就说明打上了；第二次启动起应变成 `skipped`（已打过、不重复打）。
- 把桌宠拖到任意位置 → 完全退出 DSH → 重新打开：桌宠应直接出现在上次的位置。

### 卸载

```powershell
dsh plugin --profile desktop remove dsh-pet-position-memory
```

插件本身不改 dsh-pet 的配置文件和 `package.json`。想彻底还原 dsh-pet 运行时：把 `~/.dsh/dsh-pet/patch-backup-position-memory/` 下的三个原文件拷回
`<dsh-pet>/runtime/electron-helper/` 对应位置（`sprite/init.js` 放回 `sprite/` 子目录）。存档 `desktop-positions.json` 删不删都行，留着不影响原版。

## 工作原理

dsh-pet 的桌面宠物跑在一个 Electron 透明窗里（`runtime/electron-helper/`）。它在运行时维护一个 `PetSprite.customPos`（拖拽/抛掷/位置指令后的归一化位置），但只在内存里——初始化时写死 `this.customPos = null`，所以重启即回角落。

本插件对三个文件做**锚点文本替换**（幂等，带标记 `【dsh-pet-position-memory】`）：

| 文件 | 补丁内容 |
|---|---|
| `preload.js` | 在 `window.petBridge` 上暴露 `petPosGet(petId)` / `petPosSet(petId, pos)`，读写 `$DSH_HOME/dsh-pet/desktop-positions.json` |
| `sprite.js` | 新增 `PetSprite.prototype.persistCustomPos()`，把 `customPos` 变成访问器：任何一处赋值（拖拽松手 / 抛掷落地 / 位置指令 / 回角落）都会自动落盘 |
| `sprite/init.js` | 初始化时先读存档、写进 `_customPos`（直接写字段，绕过 setter），下一帧就按存档位置摆放 |

- **第一次改动前自动备份**原文件到 `~/.dsh/dsh-pet/patch-backup-position-memory/`（已有备份不覆盖，留住最早的原版）。
- **幂等**：文件里已有标记就跳过；重复启动不会叠加。
- **自愈**：dsh-pet 升级/重装后运行时文件会回到原版，下一次 DSH 启动时插件会自动重新打上（前提是新版本里三个锚点还在）。
- **不匹配就停手**：如果 dsh-pet 新版本改了锚点文本，对应文件会被跳过并记进 `status.json` 的 `failed`（`anchor-not-found: …`），不会写坏文件；此时把 dsh-pet 版本号反馈到 Issue 即可。

## 数据与隐私

- 只读写本机：`~/.dsh/dsh-pet/desktop-positions.json`、`~/.dsh/dsh-pet/patch-backup-position-memory/`、`~/.dsh/dsh-pet-position-memory/status.json`。
- 不联网、不采集任何数据、不调用模型。

## 已知限制

- 只适配 **桌面模式**（`display: desktop` / `both` 的桌面透明窗）。浏览器 overlay（网页端）里的宠物不走这套运行时，不会记忆。
- 基于 dsh-pet **0.4.14** 的文件锚点；其它版本可能 `anchor-not-found`。
- 「回到初始位置」会清掉这只宠物的存档（符合直觉：回角落 = 不再记旧位置）。

## English

**dsh-pet-position-memory** — a tiny DSH (DeepSeek Harness) plugin that makes the [dsh-pet](https://github.com/PC2005-cloud/dsh-pet) desktop pet remember where you dragged it and restore that position on the next start.

- How: on DSH start, the host-side plugin applies idempotent anchor-based patches to the installed `dsh-pet/runtime/electron-helper/{preload.js, sprite.js, sprite/init.js}` (backup kept in `~/.dsh/dsh-pet/patch-backup-position-memory/`). Positions are stored per pet id in `~/.dsh/dsh-pet/desktop-positions.json` as normalized `{rx, ry}`.
- Install: `git clone https://github.com/seashell666/dsh-pet-position-memory.git` then `dsh plugin --profile desktop add link:<abs-path>` and restart DSH.
- Status: `~/.dsh/dsh-pet-position-memory/status.json`.
- Tested with dsh-pet 0.4.14 on DSH 0.3.0-rc.4 (Windows desktop). License: MIT.

## License

[MIT](./LICENSE) © 2026 seashell666