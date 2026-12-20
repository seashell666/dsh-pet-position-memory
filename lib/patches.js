/**
 * dsh-pet-position-memory — 补丁定义
 * ---------------------------------------------------------------------------
 * 给 dsh-pet 的桌面运行时（runtime/electron-helper）打上「记住上次拖动位置」补丁。
 * 补丁以「锚点文本 → 替换文本」的形式声明，幂等：
 *   · 文件里已经有 MARKER 标记 → 跳过（已打过）
 *   · 锚点找不到（dsh-pet 版本变了）→ 这一条跳过并报告，不动文件
 * 基准版本：dsh-pet 0.4.14（runtime/electron-helper 下的三个文件）。
 */

export const PLUGIN_ID = 'dsh-pet-position-memory'

/** 打在三个文件里的标记：看到它就说明这份文件已被本插件打过补丁 */
export const MARKER = '【dsh-pet-position-memory】'

/** 本插件补丁基于的 dsh-pet 版本（仅用于提示，不阻断） */
export const BASE_DSH_PET_VERSION = '0.4.14'

export const PATCH_FILES = [
  {
    // 1) preload.js：把读写位置存档的两个方法暴露到 window.petBridge
    path: 'preload.js',
    edits: [
      {
        find: `  onPointerLeft(cb) {\n    ipcRenderer.on('pet:pointer-left', () => cb());\n  },\n});`,
        replace: `  onPointerLeft(cb) {\n    ipcRenderer.on('pet:pointer-left', () => cb());\n  },\n  // ${MARKER} 记住桌宠最后拖动到的位置（跨重启）\n  // 读写 $DSH_HOME/dsh-pet/desktop-positions.json（按宠物 id 存归一化中心比例 rx/ry）\n  petPosGet(petId) {\n    try {\n      const fs = require('node:fs');\n      const path = require('node:path');\n      const os = require('node:os');\n      const file = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'dsh-pet', 'desktop-positions.json');\n      const all = JSON.parse(fs.readFileSync(file, 'utf8') || '{}');\n      const p = all && all[petId];\n      return p && Number.isFinite(p.rx) && Number.isFinite(p.ry) ? { rx: p.rx, ry: p.ry } : null;\n    } catch {\n      return null;\n    }\n  },\n  petPosSet(petId, pos) {\n    try {\n      const fs = require('node:fs');\n      const path = require('node:path');\n      const os = require('node:os');\n      const dir = path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'dsh-pet');\n      fs.mkdirSync(dir, { recursive: true });\n      const file = path.join(dir, 'desktop-positions.json');\n      let all = {};\n      try {\n        all = JSON.parse(fs.readFileSync(file, 'utf8')) || {};\n      } catch {}\n      if (!all || typeof all !== 'object') all = {};\n      if (pos && Number.isFinite(pos.rx) && Number.isFinite(pos.ry)) all[petId] = { rx: pos.rx, ry: pos.ry };\n      else delete all[petId];\n      fs.writeFileSync(file, JSON.stringify(all), 'utf8');\n    } catch {}\n  },\n});`,
      },
    ],
  },
  {
    // 2) sprite.js：拖拽/抛掷/位置指令的结果落盘；把 customPos 变成访问器
    path: 'sprite.js',
    edits: [
      {
        find: `  sendBounds(px, py) {`,
        replace: `  // ${MARKER} 把当前自定义位置写入本机存档（跨重启记忆；null = 回到角落，清除存档）\n  persistCustomPos() {\n    try {\n      const cur = this._customPos ? { rx: this._customPos.rx, ry: this._customPos.ry } : null;\n      const key = cur ? cur.rx.toFixed(5) + ',' + cur.ry.toFixed(5) : 'null';\n      if (this._posPersistKey === key) return;\n      this._posPersistKey = key;\n      if (window.petBridge && window.petBridge.petPosSet) window.petBridge.petPosSet(this.pet.id, cur);\n    } catch {}\n  }\n\n  sendBounds(px, py) {`,
      },
      {
        find: `    if (w < 40 || h < 40) return null;\n    return { x: vx0 - winX, y: vy0 - winY, w, h };\n  }\n}\n`,
        replace: `    if (w < 40 || h < 40) return null;\n    return { x: vx0 - winX, y: vy0 - winY, w, h };\n  }\n}\n// ${MARKER} 把 customPos 变成访问器：任何一处赋值（拖拽松手 / 抛掷落地 / 位置指令 / 回角落）都会自动持久化到 desktop-positions.json\nObject.defineProperty(PetSprite.prototype, 'customPos', {\n  configurable: true,\n  get() {\n    return this._customPos || null;\n  },\n  set(v) {\n    this._customPos = v;\n    this.persistCustomPos();\n  },\n});\n`,
      },
    ],
  },
  {
    // 3) sprite/init.js：启动时先读上次存档，写进 _customPos（直接写字段，避免触发 setter 清档）
    path: 'sprite/init.js',
    edits: [
      {
        find: `    this.customPos = null; // 拖拽后的会话内位置（{rx, ry} 比例）；restart 回角落`,
        replace: `    // ${MARKER} 拖拽后的位置（{rx, ry} 比例）跨重启记忆：启动时先读上次存档；直接写 _customPos，避免触发 setter 清掉存档\n    this._customPos = null;\n    try {\n      const savedPos = window.petBridge && window.petBridge.petPosGet ? window.petBridge.petPosGet(this.pet.id) : null;\n      if (savedPos && Number.isFinite(savedPos.rx) && Number.isFinite(savedPos.ry) && savedPos.rx >= 0 && savedPos.rx <= 1 && savedPos.ry >= 0 && savedPos.ry <= 1) {\n        this._customPos = { rx: savedPos.rx, ry: savedPos.ry };\n      }\n    } catch {}`,
      },
    ],
  },
]
