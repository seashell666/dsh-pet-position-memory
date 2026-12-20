/**
 * dsh-pet-position-memory — 补丁引擎
 * ---------------------------------------------------------------------------
 * 找到本机所有装了 dsh-pet 的 profile，给它的桌面运行时（runtime/electron-helper）
 * 的三个文件打上幂等的「位置记忆」补丁；第一次改动前把原文件备份到
 *   $DSH_HOME/dsh-pet/patch-backup-position-memory/<file>
 * 存档文件：$DSH_HOME/dsh-pet/desktop-positions.json（由桌宠渲染端读写）
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { BASE_DSH_PET_VERSION, MARKER, PATCH_FILES, PLUGIN_ID } from './patches.js'

export { BASE_DSH_PET_VERSION, MARKER, PATCH_FILES, PLUGIN_ID }

/** DSH 的用户目录：环境变量 DSH_HOME 优先，否则 ~/.dsh */
export function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

/** 位置存档文件的绝对路径 */
export function positionsFile() {
  return path.join(dshHome(), 'dsh-pet', 'desktop-positions.json')
}

/** 原文件备份目录 */
export function backupDir() {
  return path.join(dshHome(), 'dsh-pet', 'patch-backup-position-memory')
}

/** 在 profiles/<name>/node_modules/dsh-pet 里找已安装的 dsh-pet；找不到返回 [] */
export function findDshPetDirs() {
  const out = []
  const seen = new Set()
  const add = (dir) => {
    try {
      if (!fs.existsSync(path.join(dir, 'package.json'))) return
      const real = fs.realpathSync(dir)
      if (seen.has(real)) return
      seen.add(real)
      out.push(real)
    } catch { /* 忽略不可读目录 */ }
  }

  const profilesDir = path.join(dshHome(), 'profiles')
  let profiles = []
  try {
    profiles = fs.readdirSync(profilesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  } catch { /* 没有 profiles 目录：当作没装 dsh-pet */ }
  for (const p of profiles) add(path.join(profilesDir, p, 'node_modules', 'dsh-pet'))

  // 兜底：$DSH_HOME/node_modules/dsh-pet（非常规安装位置）
  add(path.join(dshHome(), 'node_modules', 'dsh-pet'))
  return out
}

/** 读 dsh-pet 的版本号（读不到返回 null） */
export function readPetVersion(petDir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(petDir, 'package.json'), 'utf8'))
    return typeof pkg.version === 'string' ? pkg.version : null
  } catch {
    return null
  }
}

/**
 * 对单个 dsh-pet 目录应用补丁（同步、幂等、失败不抛）。
 * 返回 { petDir, version, patched:[], skipped:[], failed:[{file, reason}] }
 */
export function patchPetDir(petDir, options = {}) {
  const rt = path.join(petDir, 'runtime', 'electron-helper')
  const report = {
    petDir,
    version: readPetVersion(petDir),
    patched: [],
    skipped: [],
    failed: [],
  }
  for (const pf of PATCH_FILES) {
    const file = path.join(rt, ...pf.path.split('/'))
    let text
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch {
      report.failed.push({ file: pf.path, reason: 'missing-file' })
      continue
    }
    if (text.includes(MARKER)) {
      report.skipped.push(pf.path)
      continue
    }
    let next = text
    const missing = []
    for (const edit of pf.edits) {
      if (!next.includes(edit.find)) {
        missing.push(edit.find.split('\n')[0].trim().slice(0, 60))
        continue
      }
      next = next.replace(edit.find, () => edit.replace)
    }
    if (missing.length) {
      report.failed.push({ file: pf.path, reason: 'anchor-not-found: ' + missing.join(' | ') })
      continue
    }
    // 第一次改这个文件前，备份原文件（已有备份就不覆盖，留住最早的原版）
    try {
      const b = path.join(options.backupDir || backupDir(), ...pf.path.split('/'))
      if (!fs.existsSync(b)) {
        fs.mkdirSync(path.dirname(b), { recursive: true })
        fs.copyFileSync(file, b)
      }
    } catch { /* 备份失败不阻止打补丁 */ }
    // 原子写回
    try {
      const tmp = file + '.dsh-pet-position-memory.tmp'
      fs.writeFileSync(tmp, next, 'utf8')
      fs.renameSync(tmp, file)
      report.patched.push(pf.path)
    } catch (err) {
      report.failed.push({ file: pf.path, reason: 'write-error: ' + String((err && err.message) || err) })
    }
  }
  return report
}

/**
 * 对全部已安装的 dsh-pet 应用补丁；返回汇总报告（永不抛出）。
 */
export function applyToAllPets(options = {}) {
  let dirs = []
  try {
    dirs = findDshPetDirs()
  } catch {
    dirs = []
  }
  const reports = dirs.map((d) => {
    try {
      return patchPetDir(d, options)
    } catch (err) {
      return { petDir: d, version: null, patched: [], skipped: [], failed: [{ file: '*', reason: String((err && err.message) || err) }] }
    }
  })
  return { plugin: PLUGIN_ID, baseVersion: BASE_DSH_PET_VERSION, pets: reports }
}

/** 一行字摘要（日志用） */
export function summarize(report) {
  const parts = []
  for (const r of report.pets) {
    const v = r.version ? `@${r.version}` : ''
    parts.push(`${r.petDir}${v}: patched=[${r.patched.join(',')}] skipped=[${r.skipped.join(',')}] failed=[${r.failed.map((f) => `${f.file}(${f.reason})`).join(', ')}]`)
  }
  if (!parts.length) parts.push('未找到已安装的 dsh-pet（先安装 dsh-pet 插件，再重启 DSH 即可生效）')
  return `[${PLUGIN_ID}] ` + parts.join(' ; ')
}
