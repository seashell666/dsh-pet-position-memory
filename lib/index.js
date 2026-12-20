/**
 * dsh-pet-position-memory — 宿主半侧入口（Cordis 插件）
 * ---------------------------------------------------------------------------
 * DSH 启动加载到本插件时，apply() 会给本机已安装的 dsh-pet 桌面运行时打上
 * 「位置记忆」补丁（幂等；已打过则跳过），并把本次结果写进
 *   $DSH_HOME/dsh-pet-position-memory/status.json
 * 补丁对正在运行的桌宠进程不生效，重启一次 DSH（或桌宠窗口）后生效。
 */
import fs from 'node:fs'
import path from 'node:path'

import { PLUGIN_ID, applyToAllPets, dshHome, summarize } from './patcher.js'

const name = PLUGIN_ID
const inject = []

function writeStatus(report) {
  try {
    const dir = path.join(dshHome(), 'dsh-pet-position-memory')
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, 'status.json')
    fs.writeFileSync(file, JSON.stringify({ plugin: PLUGIN_ID, at: new Date().toISOString(), report }, null, 2) + '\n', 'utf8')
  } catch { /* 状态文件写不进不影响主流程 */ }
}

function apply(ctx) {
  try {
    const report = applyToAllPets()
    writeStatus(report)
    const msg = summarize(report)
    try {
      if (ctx && ctx.logger && typeof ctx.logger.info === 'function') ctx.logger.info(msg)
      else console.log(msg)
    } catch { /* 日志失败不影响加载 */ }
  } catch (err) {
    try {
      const msg = `[${PLUGIN_ID}] apply 失败（已忽略，不影响 DSH 启动）：` + String((err && err.stack) || err)
      if (ctx && ctx.logger && typeof ctx.logger.warn === 'function') ctx.logger.warn(msg)
      else console.warn(msg)
    } catch { /* 忽略 */ }
  }
}

/* 具名导出给 cordis-plugin-loader（它取 exports.default ?? exports） */
const plugin = { name, inject, apply }
export { apply, inject, name }
export default plugin
