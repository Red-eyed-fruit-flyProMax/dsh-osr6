/**
 * 外接躯体 2.0 — keyword-driven OSR6 control.
 *
 * The motion runs inside the Host (not the browser), so a keyword in chat is
 * enough to move the device even when no panel is open.
 *
 * @module @local/dsh-body2
 * @author B站UP红眼果蝇ProMax
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'

export const name = 'body2'

const here = path.dirname(fileURLToPath(import.meta.url))
const helperPath = path.join(here, 'helper.ps1')
const PS = 'powershell.exe'
const CENTER = 5000
const AXES = ['L0', 'L1', 'L2', 'R0', 'R1', 'R2']
const BLEND_MS = 300

const MOTIONS = {
  sweep: { label: '上下扫', fn: (t) => ({ L0: CENTER + 2400 * Math.sin(t * 0.0016) }) },
  sway: { label: '左右摆', fn: (t) => ({ L2: CENTER + 2400 * Math.sin(t * 0.0013) }) },
  surge: { label: '前后推', fn: (t) => ({ L1: CENTER + 2200 * Math.sin(t * 0.0011) }) },
  twist: { label: '扭转', fn: (t) => ({ R0: CENTER + 2400 * Math.sin(t * 0.0015) }) },
  roll: { label: '侧倾', fn: (t) => ({ R1: CENTER + 1800 * Math.sin(t * 0.0014) }) },
  pitch: { label: '俯仰', fn: (t) => ({ R2: CENTER + 1800 * Math.sin(t * 0.0012) }) },
  circle: {
    label: '画圆',
    fn: (t) => ({ L0: CENTER + 2000 * Math.sin(t * 0.0013), L2: CENTER + 2000 * Math.cos(t * 0.0013) }),
  },
}

// 内置默认只保留最少的两个词，保证装好就能跑通。
// 完整词表只是写法示例，见 body2-keywords.example.json，复制成 body2-keywords.json 后自行修改。
const DEFAULT_KEYWORDS = {
  start: ['开始'],
  stop: ['停'],
  faster: [],
  slower: [],
  max: [],
  status: [],
  switch: [],
}

// 6× / 8× 硬件跟不上，去掉了
const SPEED_GEARS = [1, 1.6, 2.5, 4]
const DEFAULT_GEAR = 0

export function apply(ctx, config = {}) {
  const raw = config !== null && typeof config === 'object' ? config : {}
  const settings = {
    port: typeof raw.port === 'string' && raw.port !== '' ? raw.port : 'COM4',
    interval: Number.isFinite(raw.interval) ? raw.interval : 50,
  }

  const state = {
    running: false,
    motion: 'sweep',
    combo: [],
    // 'random' = 随机两个（池子非空时在池里抽）
    // 'fixed'  = 我选中的固定动作 + 随机补一条
    mode: 'random',
    // 固定项（最多一条）与候选池（随机挑一条）分开存
    fixed: [],
    pool: [],
    gear: DEFAULT_GEAR,
    phase: 0,
    lastTick: 0,
    startedAt: 0,
    lastPhrase: '',
    blend: null,
    lastValues: { L0: CENTER, L1: CENTER, L2: CENTER, R0: CENTER, R1: CENTER, R2: CENTER },
  }

  const gearRate = () => SPEED_GEARS[state.gear] ?? 1

  let child = null
  let buffer = ''
  let message = ''
  let timer = null
  let tickCount = 0
  let lastFrame = []
  let pendingStatus = null

  // ---- customizable keywords, persisted next to the plugin ----
  const keywordsFile = path.join(here, 'body2-keywords.json')

  // A keyword must be one clean token. Only "/" separates; anything written with
  // spaces, commas or other punctuation is dropped instead of silently becoming a
  // keyword nobody meant to enable (fail safe against runaway motion).
  const INVALID_TOKEN = /[\s,，、;；:|｜/]/u

  const cleanList = (value, fallback, dropped) => {
    if (!Array.isArray(value)) return fallback.slice()
    const kept = []
    for (const item of value) {
      if (typeof item !== 'string') continue
      const token = item.trim()
      if (token === '') continue
      if (INVALID_TOKEN.test(token)) {
        dropped.push(token)
        continue
      }
      kept.push(token)
    }
    if (value.length === 0) return fallback.slice()
    return kept
  }

  function normalizeKeywords(input) {
    const source = input !== null && typeof input === 'object' ? input : {}
    const dropped = []
    const result = {
      start: cleanList(source.start, DEFAULT_KEYWORDS.start, dropped),
      stop: cleanList(source.stop, DEFAULT_KEYWORDS.stop, dropped),
      faster: cleanList(source.faster, DEFAULT_KEYWORDS.faster, dropped),
      slower: cleanList(source.slower, DEFAULT_KEYWORDS.slower, dropped),
      max: cleanList(source.max, DEFAULT_KEYWORDS.max, dropped),
      status: cleanList(source.status, DEFAULT_KEYWORDS.status, dropped),
      switch: cleanList(source.switch, DEFAULT_KEYWORDS.switch, dropped),
    }
    return { keywords: result, dropped }
  }

  function loadKeywords() {
    try {
      const raw = readFileSync(keywordsFile, 'utf8')
      return normalizeKeywords(JSON.parse(raw)).keywords
    } catch {
      return normalizeKeywords(DEFAULT_KEYWORDS).keywords
    }
  }

  function persistKeywords() {
    try {
      writeFileSync(keywordsFile, JSON.stringify(keywords, null, 2), 'utf8')
      return true
    } catch {
      return false
    }
  }

  let keywords = loadKeywords()

  // ---- 角色扮演预设 ----
  // 面板里编辑提示词，保存后注册成一个 agent preset，新建会话时可选。
  const roleplayFile = path.join(here, 'body2-roleplay.json')
  const ROLEPLAY_ID = 'roleplay'
  const DEFAULT_ROLEPLAY = {
    id: ROLEPLAY_ID,
    name: '角色扮演',
    description: '自定义人格提示词的角色扮演会话',
    prompt: '你正在和用户进行角色扮演。请始终保持在角色里，用第一人称回应，语气自然，不跳出设定，也不要提及自己是 AI。',
    enabled: false,
  }

  function normalizeRoleplay(input) {
    const source = input !== null && typeof input === 'object' ? input : {}
    return {
      id: ROLEPLAY_ID,
      name: typeof source.name === 'string' && source.name.trim() !== '' ? source.name.trim().slice(0, 40) : DEFAULT_ROLEPLAY.name,
      description: typeof source.description === 'string' ? source.description.slice(0, 200) : DEFAULT_ROLEPLAY.description,
      prompt: typeof source.prompt === 'string' ? source.prompt : DEFAULT_ROLEPLAY.prompt,
      enabled: source.enabled === true,
    }
  }

  function loadRoleplay() {
    try {
      return normalizeRoleplay(JSON.parse(readFileSync(roleplayFile, 'utf8')))
    } catch {
      return normalizeRoleplay(DEFAULT_ROLEPLAY)
    }
  }

  function persistRoleplay() {
    try {
      writeFileSync(roleplayFile, JSON.stringify(roleplay, null, 2), 'utf8')
      return true
    } catch {
      return false
    }
  }

  let roleplay = loadRoleplay()
  let roleplayDispose = null
  let roleplayError = ''

  async function applyRoleplay() {
    roleplayError = ''
    if (roleplayDispose !== null) {
      try { await roleplayDispose() } catch { /* ignore */ }
      roleplayDispose = null
    }
    if (!roleplay.enabled) return true
    const prompt = roleplay.prompt.trim()
    if (prompt === '') {
      roleplayError = '提示词为空，无法启用'
      return false
    }
    const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined
    if (presets === undefined) {
      roleplayError = '当前 Host 没有 agentPresets 服务，预设无法注册'
      return false
    }
    try {
      roleplayDispose = await presets.register({
        id: roleplay.id,
        name: roleplay.name,
        description: roleplay.description,
        order: 90,
        plugins: [
          {
            id: 'persona',
            name: '@deepseek-ai/dsh-persona',
            config: { prefix: prompt },
          },
        ],
      })
      return true
    } catch (error) {
      roleplayError = error instanceof Error ? error.message : String(error)
      return false
    }
  }

  const roleplayState = () => ({
    id: roleplay.id,
    name: roleplay.name,
    description: roleplay.description,
    prompt: roleplay.prompt,
    enabled: roleplay.enabled,
    registered: roleplayDispose !== null,
    error: roleplayError,
  })

  const isAlive = () => child !== null && child.exitCode === null && !child.killed

  function closeRelay() {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
    if (child !== null) {
      const proc = child
      const pid = proc.pid
      child = null
      try { proc.stdin.write('__CLOSE__\n') } catch { /* ignore */ }
      try { proc.kill() } catch { /* ignore */ }
      // PowerShell 有时不响应 kill，250ms 后按进程树强杀，避免串口被孤儿进程占住。
      if (typeof pid === 'number') {
        setTimeout(() => {
          try {
            const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
              windowsHide: true,
              stdio: 'ignore',
            })
            killer.on('error', () => {})
          } catch { /* ignore */ }
        }, 250)
      }
    }
  }

  function openRelay() {
    return new Promise((resolve, reject) => {
      closeRelay()
      buffer = ''
      message = '正在打开 ' + settings.port
      const proc = spawn(PS, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', helperPath, '-Port', settings.port], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      child = proc
      // 设备被拔掉 / helper 退出后，继续写 stdin 会抛 EPIPE 并炸掉宿主进程。
      proc.stdin.on('error', () => { /* ignore EPIPE */ })
      let settled = false
      const finish = (ok) => {
        if (settled) return
        settled = true
        if (ok) {
          // 每次连上都先回中：设备可能停在上一次断开时的位置。
          writeHome(400)
          resolve(true)
        } else {
          reject(new Error(message || '串口打开失败'))
        }
      }
      proc.stdout.setEncoding('utf8')
      proc.stdout.on('data', (chunk) => {
        buffer += chunk
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const text = line.trim()
          if (text === '') continue
          if (text.startsWith('READY')) {
            message = '已连接 ' + settings.port
            finish(true)
          } else if (text.startsWith('ERR')) {
            message = text.slice(3).trim()
            finish(false)
          }
        }
      })
      proc.stderr.setEncoding('utf8')
      proc.stderr.on('data', () => { /* ignore */ })
      proc.on('error', (error) => {
        message = '启动失败: ' + (error instanceof Error ? error.message : String(error))
        finish(false)
      })
      proc.on('exit', () => {
        if (child === proc) child = null
        finish(false)
      })
      setTimeout(() => finish(false), 9000)
    })
  }

  // 一次性把六轴写回中位。串口一打开就调用，避免设备延续上一次断开时的位置。
  function writeHome(ms) {
    if (!isAlive()) return false
    const iv = String(Math.max(50, Math.min(2000, Math.round(Number.isFinite(ms) ? ms : 400)))).padStart(3, '0')
    const lines = AXES.map((key) => key + String(CENTER).padStart(4, '0') + 'I' + iv)
    writeLines(['DSTOP'])
    writeLines(lines)
    lastFrame = lines
    state.lastValues = { L0: CENTER, L1: CENTER, L2: CENTER, R0: CENTER, R1: CENTER, R2: CENTER }
    for (const key of AXES) manual.values[key] = CENTER
    return true
  }

  function writeLines(lines) {
    if (!isAlive() || child === null) return false
    const payload = lines.filter((line) => line !== '').join('\n')
    if (payload === '') return false
    try {
      child.stdin.write(payload + '\n')
      return true
    } catch {
      return false
    }
  }

  const clamp = (v) => Math.max(0, Math.min(9999, Math.round(v)))

  // ---- 手动控轴 ----
  // 手动模式会暂停关键词驱动的运动，由面板直接写六轴位置。
  const MANUAL_INTERVAL = 80
  const MANUAL_MIN_GAP = 25
  const manual = {
    active: false,
    values: { L0: CENTER, L1: CENTER, L2: CENTER, R0: CENTER, R1: CENTER, R2: CENTER },
    lastAt: 0,
    queued: null,
    flushTimer: null,
  }

  function manualLines(interval) {
    const raw = Number.isFinite(interval) ? interval : MANUAL_INTERVAL
    const iv = String(Math.max(20, Math.min(2000, Math.round(raw)))).padStart(3, '0')
    const lines = []
    for (const key of AXES) {
      lines.push(key + String(clamp(manual.values[key])).padStart(4, '0') + 'I' + iv)
    }
    return lines
  }

  function enterManual() {
    if (state.running) {
      state.running = false
      state.lastPhrase = 'manual'
    }
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
    state.blend = null
    manual.active = true
    state.lastValues = { ...manual.values }
  }

  function leaveManual() {
    manual.active = false
  }

  // 拖动滑块时高频调用：低于最小间隔只更新数值，稍后补发最后一帧。
  function pushManual(interval) {
    if (!isAlive()) return false
    enterManual()
    const now = Date.now()
    if (now - manual.lastAt < MANUAL_MIN_GAP) {
      manual.queued = interval ?? MANUAL_INTERVAL
      if (manual.flushTimer === null) {
        manual.flushTimer = setTimeout(() => {
          manual.flushTimer = null
          if (manual.queued === null || !isAlive()) return
          const iv = manual.queued
          manual.queued = null
          manual.lastAt = Date.now()
          lastFrame = manualLines(iv)
          writeLines(lastFrame)
        }, MANUAL_MIN_GAP + 5)
      }
      return true
    }
    manual.lastAt = now
    manual.queued = null
    lastFrame = manualLines(interval)
    writeLines(lastFrame)
    return true
  }

  function setManual(axis, value, interval) {
    if (AXES.includes(axis)) {
      manual.values[axis] = clamp(value)
    } else if (axis === '*') {
      for (const key of AXES) manual.values[key] = clamp(value)
    }
    return pushManual(interval)
  }

  function setManualMany(values, interval) {
    if (values !== null && typeof values === 'object') {
      for (const key of AXES) {
        if (Number.isFinite(values[key])) manual.values[key] = clamp(values[key])
      }
    }
    return pushManual(interval)
  }

  // ---- auto connect: try for 30 s after load, then give up and wait for the panel ----
  const AUTO_WINDOW_MS = 30000
  const auto = { state: 'idle', deadline: 0, busy: false, timer: null }

  function stopAutoTimer() {
    if (auto.timer !== null) {
      clearTimeout(auto.timer)
      auto.timer = null
    }
  }

  function autoInfo() {
    return {
      state: auto.state,
      remainingMs: auto.state === 'searching' ? Math.max(0, auto.deadline - Date.now()) : 0,
      windowMs: AUTO_WINDOW_MS,
    }
  }

  async function autoAttempt() {
    if (auto.busy) return
    auto.busy = true
    try {
      await openRelay()
      auto.state = 'connected'
      stopAutoTimer()
      message = '自动连接成功 ' + settings.port
    } catch {
      if (Date.now() >= auto.deadline) {
        auto.state = 'timeout'
        message = '自动连接超时，可在组件里手动连接'
        stopAutoTimer()
      } else {
        auto.tries = (auto.tries ?? 0) + 1
        const wait = Math.min(8000, 1500 * Math.pow(1.8, Math.min(auto.tries, 5)))
        auto.timer = setTimeout(() => { autoAttempt() }, wait)
      }
    } finally {
      auto.busy = false
    }
  }

  // ---- preference pool: favourite motion combos, persisted next to the plugin ----
  // 从 7 条轨迹里随机抽 2 条一共 21 种，靠"换模式"刷很痛苦。这里把常用组合存下来，
  // 随机时优先在池里抽，面板上也能直接点。
  const favoritesFile = path.join(here, 'body2-favorites.json')
  const FAVORITE_LIMIT = 24
  const FAVORITE_MAX_AXES = 3

  function normalizeFavorites(input) {
    const list = Array.isArray(input) ? input : []
    const seen = new Set()
    const out = []
    for (const item of list) {
      if (item === null || typeof item !== 'object') continue
      const combo = Array.isArray(item.combo)
        ? item.combo.filter((id, index, arr) => MOTIONS[id] !== undefined && arr.indexOf(id) === index)
          .slice(0, FAVORITE_MAX_AXES)
        : []
      if (combo.length === 0) continue
      const key = comboKey(combo)
      if (seen.has(key)) continue
      seen.add(key)
      const id = typeof item.id === 'string' && item.id !== '' ? item.id.slice(0, 40) : key
      const fallbackName = combo.map((name) => MOTIONS[name].label).join('+')
      const name = typeof item.name === 'string' && item.name.trim() !== ''
        ? item.name.trim().slice(0, 24)
        : fallbackName
      const gear = Number.isFinite(item.gear)
        ? Math.max(0, Math.min(SPEED_GEARS.length - 1, Math.round(item.gear)))
        : null
      out.push({ id, name, combo, gear })
      if (out.length >= FAVORITE_LIMIT) break
    }
    return out
  }

  function loadFavorites() {
    try {
      return normalizeFavorites(JSON.parse(readFileSync(favoritesFile, 'utf8')))
    } catch {
      return []
    }
  }

  function persistFavorites(list) {
    try {
      writeFileSync(favoritesFile, JSON.stringify(list, null, 2), 'utf8')
      return true
    } catch {
      return false
    }
  }

  let favorites = loadFavorites()

  // 组合键与顺序无关：sweep+twist 和 twist+sweep 是同一条。
  function comboKey(combo) {
    return Array.isArray(combo) ? [...combo].sort().join('+') : ''
  }

  function favoriteById(id) {
    return favorites.find((item) => item.id === id || comboKey(item.combo) === id) ?? null
  }

  function currentFavoriteId() {
    if (state.motion !== 'combo' || !Array.isArray(state.combo) || state.combo.length === 0) return null
    const hit = favorites.find((item) => comboKey(item.combo) === comboKey(state.combo))
    return hit ? hit.id : null
  }

  function normalizeFixed(input) {
    const list = Array.isArray(input) ? input : []
    return list
      .filter((id, index, arr) => MOTIONS[id] !== undefined && arr.indexOf(id) === index)
      .slice(0, 1)
  }

  function normalizePool(input) {
    const list = Array.isArray(input) ? input : []
    return list
      .filter((id, index, arr) => MOTIONS[id] !== undefined && arr.indexOf(id) === index)
      .slice(0, FAVORITE_MAX_AXES)
  }

  // 固定项 + 候选池里随机挑一条。候选里如果只剩固定项自己，就不补。
  function pickFixedPlusOne(exclude) {
    const banned = new Set(Array.isArray(exclude) ? exclude : [])
    const fixed = state.fixed.filter((id) => MOTIONS[id] !== undefined).slice(0, 1)
    const pool = state.pool.filter((id) => MOTIONS[id] !== undefined)
    const available = pool.filter((id) => !fixed.includes(id))
    // 换模式时会排除当前组合；如果排除完就没得挑了，允许重复用同一条，
    // 否则「候选只有一条」时换模式会把随机项丢掉，变成只剩固定项。
    let candidates = available.filter((id) => !banned.has(id))
    if (candidates.length === 0) candidates = available
    if (fixed.length === 0 && candidates.length === 0) return pickRandomPair(exclude)
    if (fixed.length === 0) {
      return [candidates[Math.floor(Math.random() * candidates.length)]]
    }
    if (candidates.length === 0) return fixed.slice()
    const spare = candidates[Math.floor(Math.random() * candidates.length)]
    return fixed.concat([spare])
  }

  // 池子非空时只在池里抽，池空退回全量随机。
  function pickPair(exclude) {
    if (state.mode === 'fixed') return pickFixedPlusOne(exclude)
    const banned = new Set(Array.isArray(exclude) ? exclude : [])
    const bannedKey = [...banned].sort().join('+')
    if (favorites.length > 0) {
      const others = favorites.filter((item) => comboKey(item.combo) !== bannedKey)
      const pool = others.length > 0 ? others : favorites
      const pick = pool[Math.floor(Math.random() * pool.length)]
      return pick.combo.slice()
    }
    return pickRandomPair(exclude)
  }

  async function runFavorite(entry, phrase) {
    if (entry === null) return false
    if (Number.isFinite(entry.gear)) state.gear = entry.gear
    return startMotion('combo', phrase ?? 'favorite', entry.combo)
  }

  function startAutoConnect() {
    if (auto.state === 'searching') return
    auto.state = 'searching'
    auto.tries = 0
    auto.deadline = Date.now() + AUTO_WINDOW_MS
    message = '正在自动寻找 ' + settings.port + ' …'
    autoAttempt()
  }

  function frameLines() {
    const elapsed = state.phase
    const values = {}
    const combo = Array.isArray(state.combo) ? state.combo : []
    if (state.motion === 'combo' && combo.length > 0) {
      const acc = {}
      for (const id of combo) {
        const spec = MOTIONS[id]
        if (spec === undefined) continue
        const part = spec.fn(elapsed)
        for (const key of Object.keys(part)) acc[key] = (acc[key] ?? 0) + (part[key] - CENTER)
      }
      for (const key of Object.keys(acc)) values[key] = clamp(CENTER + acc[key])
    } else {
      const spec = MOTIONS[state.motion] ?? MOTIONS.sweep
      const targets = spec.fn(elapsed)
      for (const key of Object.keys(targets)) values[key] = clamp(targets[key])
    }

    // Soft hand-off: after a mode change the new trajectory starts somewhere else,
    // so glide from the last sent position instead of jumping.
    const out = {}
    for (const key of AXES) out[key] = values[key] ?? CENTER
    if (state.blend !== null) {
      const progress = (Date.now() - state.blend.start) / state.blend.ms
      if (progress >= 1) {
        state.blend = null
      } else {
        const k = progress * progress * (3 - 2 * progress)
        for (const key of AXES) {
          out[key] = clamp(state.blend.from[key] + (out[key] - state.blend.from[key]) * k)
        }
      }
    }
    state.lastValues = { ...out }

    const interval = String(settings.interval).padStart(3, '0')
    const lines = []
    for (const key of AXES) {
      lines.push(key + String(out[key]).padStart(4, '0') + 'I' + interval)
    }
    return lines
  }

  function buildStatusText() {
    const parts = [state.running ? '运行中' : '待机']
    if (state.running) {
      const combo = Array.isArray(state.combo) ? state.combo : []
      const label = state.motion === 'combo' && combo.length > 0
        ? combo.map((id) => (MOTIONS[id] ? MOTIONS[id].label : id)).join(' + ')
        : (MOTIONS[state.motion] ? MOTIONS[state.motion].label : state.motion)
      if (label !== '') parts.push(label)
    }
    parts.push('速度 ' + gearRate() + '×（第' + (state.gear + 1) + '档 / 共' + SPEED_GEARS.length + '档）')
    parts.push(settings.port + ' 已连接')
    return '[外接躯体2.0] 当前状态：' + parts.join(' · ')
  }

  function pickRandomPair(exclude) {
    const banned = new Set(Array.isArray(exclude) ? exclude : [])
    let pool = Object.keys(MOTIONS).filter((id) => !banned.has(id))
    if (pool.length < 2) pool = Object.keys(MOTIONS)
    const first = pool[Math.floor(Math.random() * pool.length)]
    const rest = pool.filter((id) => id !== first)
    const second = rest[Math.floor(Math.random() * rest.length)]
    return [first, second]
  }

  function tick() {
    if (!isAlive()) return
    const now = Date.now()
    if (state.lastTick > 0) state.phase += (now - state.lastTick) * gearRate()
    state.lastTick = now
    const lines = frameLines()
    lastFrame = lines
    writeLines(lines)
    tickCount += 1
  }

  async function startMotion(motionId, phrase, combo) {
    const comboIds = Array.isArray(combo) ? combo.filter((id) => MOTIONS[id] !== undefined) : []
    if (motionId === 'combo') {
      if (comboIds.length === 0) return false
    } else if (MOTIONS[motionId] === undefined) {
      return false
    }
    if (isAlive()) {
      state.motion = motionId
      state.combo = comboIds
      state.phase = 0
      state.lastTick = Date.now()
      state.startedAt = Date.now()
      state.running = true
      state.lastPhrase = phrase ?? ''
      state.blend = { from: { ...state.lastValues }, start: Date.now(), ms: BLEND_MS }
      if (timer === null) timer = setInterval(tick, settings.interval)
      return true
    }
    try {
      await openRelay()
    } catch {
      return false
    }
    state.motion = motionId
    state.combo = comboIds
    state.phase = 0
    state.lastTick = Date.now()
    state.startedAt = Date.now()
    state.running = true
    state.lastPhrase = phrase ?? ''
    state.blend = { from: { ...state.lastValues }, start: Date.now(), ms: BLEND_MS }
    if (timer !== null) clearInterval(timer)
    timer = setInterval(tick, settings.interval)
    return true
  }

  async function stopMotion(phrase) {
    state.running = false
    state.lastPhrase = phrase ?? ''
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
    if (isAlive()) {
      writeLines(['DSTOP'])
      writeLines(['L05000I400', 'L15000I400', 'L25000I400', 'R05000I400', 'R15000I400', 'R25000I400'])
    }
    state.blend = null
    state.lastValues = { L0: CENTER, L1: CENTER, L2: CENTER, R0: CENTER, R1: CENTER, R2: CENTER }
    leaveManual()
    for (const key of AXES) manual.values[key] = CENTER
    // Every stop returns to the base gear, so the next run never surprises the user.
    state.gear = DEFAULT_GEAR
    message = '已停止并回中（速度回到 1×）'
    return true
  }

  // Substring match against the whole message: a keyword only fires when it appears
  // contiguously in what the user actually said. Punctuation breaks the run, so
  // "别动，起来，慢慢走过来" cannot assemble "动起来".
  const findHit = (list, text) => {
    for (const word of list) {
      if (word !== '' && text.includes(word)) return word
    }
    return null
  }

  // Returns the matched word plus where it sits, so several instructions in one
  // sentence run in the order the user spoke them.
  const findMatch = (list, text) => {
    let best = null
    for (const word of list) {
      if (word === '') continue
      const index = text.indexOf(word)
      if (index < 0) continue
      if (best === null || index < best.index || (index === best.index && word.length > best.word.length)) {
        best = { word, index }
      }
    }
    return best
  }

  // Every occurrence, longest-first at the same index, so "快一点快一点" steps twice
  // and "停下" does not also count as "停" at the same spot.
  const findAll = (list, text) => {
    const found = []
    for (const word of list) {
      if (word === '') continue
      let from = 0
      for (;;) {
        const index = text.indexOf(word, from)
        if (index < 0) break
        found.push({ word, index, len: word.length })
        from = index + word.length
      }
    }
    found.sort((a, b) => (a.index - b.index) || (b.len - a.len))
    const kept = []
    let lastEnd = -1
    for (const item of found) {
      if (item.index < lastEnd) continue
      kept.push(item)
      lastEnd = item.index + item.len
    }
    return kept
  }

  function decideAll(content) {
    const text = String(content ?? '').trim()
    if (text === '') return []
    // "不要停" must never be read as a stop instruction.
    const negation = text.search(/不.{0,2}停|别.{0,2}停|不要停|继续|接着/)
    if (negation >= 0) return [{ action: 'resume', word: text.slice(negation, negation + 4), index: negation }]
    // A stop anywhere wins over everything else.
    const stops = findAll(keywords.stop, text)
    if (stops.length > 0) return [{ action: 'stop', ...stops[0] }]

    const steps = []
    for (const item of findAll(keywords.faster, text)) steps.push({ action: 'faster', ...item })
    for (const item of findAll(keywords.slower, text)) steps.push({ action: 'slower', ...item })
    for (const item of findAll(keywords.max, text)) steps.push({ action: 'max', ...item })
    for (const item of findAll(keywords.status, text)) steps.push({ action: 'status', ...item })
    for (const item of findAll(keywords.switch, text)) steps.push({ action: 'switch', ...item })
    for (const item of findAll(keywords.start, text)) steps.push({ action: 'start', ...item })

    // A match that sits entirely inside a longer one is redundant: "临界加速" must
    // not also fire "加速". Longest coverage wins.
    const covered = (step, other) => other !== step
      && other.word.length > step.word.length
      && other.index <= step.index
      && other.index + other.word.length >= step.index + step.word.length
    const trimmed = steps.filter((step) => !steps.some((other) => covered(step, other)))

    // Speed always settles before the motion changes, whichever half the user said
    // first: "换个模式，快一点" and "快一点，换个模式" must end in the same state.
    const byIndex = (a, b) => a.index - b.index
    const isGear = (action) => action === 'faster' || action === 'slower' || action === 'max'
    const gearSteps = trimmed.filter((step) => isGear(step.action)).sort(byIndex)
    const motionSteps = trimmed.filter((step) => !isGear(step.action)).sort(byIndex)
    return gearSteps.concat(motionSteps)
  }

  async function applyStep(step) {
    if (step.action !== 'status') leaveManual()
    switch (step.action) {
      case 'resume':
        if (state.combo.length > 0 && state.motion === 'combo') {
          await startMotion('combo', 'resume-keyword', state.combo)
        } else {
          await startMotion(state.motion, 'resume-keyword')
        }
        return
      case 'stop':
        await stopMotion('stop-keyword')
        return
      case 'faster':
        state.gear = Math.min(SPEED_GEARS.length - 1, state.gear + 1)
        message = '速度 ' + gearRate() + '×（第' + (state.gear + 1) + '档）'
        return
      case 'slower':
        state.gear = Math.max(0, state.gear - 1)
        message = '速度 ' + gearRate() + '×（第' + (state.gear + 1) + '档）'
        return
      case 'max':
        state.gear = SPEED_GEARS.length - 1
        message = '临界加速 ' + gearRate() + '×（第' + (state.gear + 1) + '档）'
        return
      case 'status':
        pendingStatus = { text: buildStatusText(), at: Date.now() }
        return
      case 'switch': {
        const current = state.motion === 'combo'
          ? state.combo
          : (MOTIONS[state.motion] !== undefined ? [state.motion] : [])
        await startMotion('combo', 'switch-keyword', pickPair(current))
        return
      }
      case 'start':
        await startMotion('combo', 'start-keyword', pickPair())
        return
      default:
    }
  }

  // Hard gate: no keywords at all while the serial port is closed, and while idle
  // only a start word may move the device. Speed / switch / resume words must never
  // fire from plain conversation.
  function planSteps(text) {
    const steps = decideAll(text)
    // A status request only reads state — it is safe even when the relay is closed.
    const statusSteps = steps.filter((step) => step.action === 'status')
    if (!isAlive()) return statusSteps
    if (state.running) return steps
    return steps.filter((step) => step.action === 'start' || step.action === 'stop' || step.action === 'status')
  }

  async function routeIntent(text) {
    const steps = planSteps(text)
    for (const step of steps) {
      await applyStep(step)
    }
    return steps
  }

  if (typeof ctx.on === 'function') {
    ctx.on('agent/inbox/inserted', (payload) => {
      try {
        const message2 = payload?.message ?? payload
        const content = message2?.content ?? message2?.text ?? ''
        const text = typeof content === 'string'
          ? content
          : Array.isArray(content)
            ? content.map((block) => (typeof block === 'string' ? block : block?.text ?? '')).join(' ')
            : ''
        routeIntent(text)
      } catch {
        // keyword routing is best effort
      }
    })

    // The status line is rendered by the client turn-tail cell; nothing is appended
    // to the user's message, so the model never sees duplicated device state.
  }

  ctx.effect(() => () => {
    stopAutoTimer()
    if (isAlive()) {
      writeHome(400)
      // 留一点时间把回中帧写进串口再关，否则下次连上会停在歪的位置。
      setTimeout(() => { closeRelay() }, 450)
    } else {
      closeRelay()
    }
  }, 'body2 relay')

  ctx.effect(() => () => {
    if (roleplayDispose !== null) {
      try { roleplayDispose() } catch { /* ignore */ }
      roleplayDispose = null
    }
  }, 'body2 roleplay')

  applyRoleplay().catch(() => {})

  startAutoConnect()

  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (httpCtx) => {
      const webServer = httpCtx.get('webServer')
      if (webServer === undefined) return

      const send = (res, status, body) => {
        res.statusCode = status
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(body))
      }

      const readBody = async (req) => {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const text = Buffer.concat(chunks).toString('utf8')
        return text === '' ? {} : JSON.parse(text)
      }

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/roleplay',
        handler: async (req, res) => {
          try {
            if (req.method === 'GET') {
              let roster = null
              const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined
              if (presets !== undefined) {
                try {
                  const list = await presets.list()
                  const mine = list.find((item) => item.id === roleplay.id)
                  roster = mine
                    ? { present: true, broken: mine.broken ?? null, name: mine.name ?? null }
                    : { present: false, broken: null, name: null }
                } catch (error) {
                  roster = { present: false, broken: String(error) }
                }
              }
              send(res, 200, { ok: true, ...roleplayState(), roster })
              return
            }
            const body = await readBody(req)
            if (typeof body.prompt === 'string') roleplay.prompt = body.prompt
            if (typeof body.name === 'string' && body.name.trim() !== '') roleplay.name = body.name.trim().slice(0, 40)
            if (typeof body.description === 'string') roleplay.description = body.description.slice(0, 200)
            if (typeof body.enabled === 'boolean') roleplay.enabled = body.enabled
            roleplay = normalizeRoleplay(roleplay)
            const saved = persistRoleplay()
            const applied = await applyRoleplay()
            message = applied && roleplay.enabled ? '角色扮演预设已更新' : '角色扮演预设已保存'
            send(res, 200, { ok: applied, saved, ...roleplayState() })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 roleplay')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/status',
        handler: async (req, res) => {
          send(res, 200, {
            ok: true,
            connected: isAlive(),
            running: state.running,
            motion: state.motion,
            combo: state.combo,
            comboLabel: state.combo.map((id) => (MOTIONS[id] ? MOTIONS[id].label : '')).filter((v) => v !== '').join(' + '),
            gear: state.gear,
            gearRate: gearRate(),
            gears: SPEED_GEARS,
            port: settings.port,
            message,
            lastPhrase: state.lastPhrase,
            statusText: buildStatusText(),
            ticks: tickCount,
            lastLines: lastFrame,
            auto: autoInfo(),
            manual: { active: manual.active, values: manual.values },
            axes: AXES,
            motions: Object.entries(MOTIONS).map(([id, spec]) => ({ id, label: spec.label })),
            keywords,
            favorites,
            favoriteId: currentFavoriteId(),
            favoriteLimit: FAVORITE_LIMIT,
            mode: state.mode,
            fixed: state.fixed,
            pool: state.pool,
          })
        },
      }), 'body2 status')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/status-note',
        handler: async (req, res) => {
          if (req.method === 'POST') {
            pendingStatus = null
            send(res, 200, { ok: true })
            return
          }
          send(res, 200, { ok: true, note: pendingStatus })
        },
      }), 'body2 status note')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/keywords',
        handler: async (req, res) => {
          try {
            if (req.method === 'GET') {
              send(res, 200, { ok: true, keywords })
              return
            }
            const body = await readBody(req)
            const normalized = normalizeKeywords(body)
            keywords = normalized.keywords
            const saved = persistKeywords()
            send(res, 200, { ok: true, saved, keywords, dropped: normalized.dropped })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 keywords')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/connect',
        handler: async (req, res) => {
          stopAutoTimer()
          auto.state = 'manual'
          try {
            await openRelay()
            auto.state = 'connected'
            send(res, 200, { ok: true, port: settings.port, message })
          } catch (error) {
            auto.state = 'timeout'
            send(res, 500, { ok: false, error: message || (error instanceof Error ? error.message : String(error)) })
          }
        },
      }), 'body2 connect')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/disconnect',
        handler: async (req, res) => {
          stopAutoTimer()
          if (timer !== null) {
            clearInterval(timer)
            timer = null
          }
          if (manual.flushTimer !== null) {
            clearTimeout(manual.flushTimer)
            manual.flushTimer = null
          }
          manual.queued = null
          leaveManual()
          state.running = false
          writeHome(300)
          setTimeout(() => { closeRelay() }, 400)
          auto.state = 'idle'
          message = '已断开'
          send(res, 200, { ok: true })
        },
      }), 'body2 disconnect')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/raw',
        handler: async (req, res) => {
          try {
            const body = await readBody(req)
            const line = typeof body.line === 'string' ? body.line.trim() : ''
            const ok = line !== '' && writeLines([line])
            send(res, ok ? 200 : 409, { ok, line, connected: isAlive() })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 raw')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/manual',
        handler: async (req, res) => {
          try {
            const body = await readBody(req)
            if (body.exit === true) {
              leaveManual()
              message = '已退出手动模式'
              send(res, 200, { ok: true, active: false, values: manual.values })
              return
            }
            const interval = Number.isFinite(body.interval) ? body.interval : MANUAL_INTERVAL
            let ok = false
            if (body.values !== null && typeof body.values === 'object') {
              ok = setManualMany(body.values, interval)
            } else if (typeof body.axis === 'string' && Number.isFinite(body.value)) {
              ok = setManual(body.axis, body.value, interval)
            }
            if (ok) {
              message = '手动 · L ' + manual.values.L0 + '/' + manual.values.L1 + '/' + manual.values.L2
                + ' · R ' + manual.values.R0 + '/' + manual.values.R1 + '/' + manual.values.R2
            }
            send(res, ok ? 200 : 409, {
              ok,
              connected: isAlive(),
              active: manual.active,
              values: manual.values,
              message,
            })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 manual')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/manual/center',
        handler: async (req, res) => {
          try {
            const ok = setManual('*', CENTER, 300)
            message = ok ? '已回中（手动）' : '未连接，无法回中'
            send(res, ok ? 200 : 409, { ok, active: manual.active, values: manual.values, message })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 manual center')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/start',
        handler: async (req, res) => {
          try {
            const body = await readBody(req)
            if (body.fixedPlusRandom === true) {
              if (Array.isArray(body.fixed)) state.fixed = normalizeFixed(body.fixed)
              if (Array.isArray(body.pool)) state.pool = normalizePool(body.pool)
              state.mode = 'fixed'
              if (state.fixed.length === 0 && state.pool.length === 0) {
                send(res, 400, { ok: false, error: '固定项和候选都是空的' })
                return
              }
              const combo = pickFixedPlusOne()
              message = '固定＋随机：' + combo.map((id) => (MOTIONS[id] ? MOTIONS[id].label : id)).join(' + ')
              const ok = await startMotion('combo', 'panel', combo)
              send(res, ok ? 200 : 500, { ok, combo, message })
              return
            }

            if (body.fixedOnly === true || Array.isArray(body.fixed)) {
              if (Array.isArray(body.fixed)) state.fixed = normalizeFixed(body.fixed)
              if (Array.isArray(body.pool)) state.pool = normalizePool(body.pool)
              state.mode = 'fixed'
              if (state.fixed.length === 0) {
                send(res, 400, { ok: false, error: '还没选固定项' })
                return
              }
              const combo = state.fixed.slice()
              message = '固定：' + combo.map((id) => (MOTIONS[id] ? MOTIONS[id].label : id)).join(' + ')
              const ok = await startMotion('combo', 'panel', combo)
              send(res, ok ? 200 : 500, { ok, combo, message })
              return
            }
            if (body.random === true) {
              const pair = pickPair(state.motion === 'combo' ? state.combo : [])
              const ok = await startMotion('combo', 'panel', pair)
              send(res, ok ? 200 : 500, { ok, combo: pair, message })
              return
            }
            if (Array.isArray(body.combo) && body.combo.length > 0) {
              const combo = body.combo
                .filter((id, index, arr) => MOTIONS[id] !== undefined && arr.indexOf(id) === index)
                .slice(0, FAVORITE_MAX_AXES)
              if (combo.length === 0) {
                send(res, 400, { ok: false, error: '没有有效轨迹' })
                return
              }
              const ok = await startMotion('combo', 'panel', combo)
              send(res, ok ? 200 : 500, { ok, combo, message })
              return
            }
            const motion = typeof body.motion === 'string' && MOTIONS[body.motion] !== undefined ? body.motion : state.motion
            const ok = await startMotion(motion, 'panel')
            send(res, ok ? 200 : 500, { ok, motion, message })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 start')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/gear',
        handler: async (req, res) => {
          try {
            const body = await readBody(req)
            if (Number.isFinite(body.gear)) {
              state.gear = Math.max(0, Math.min(SPEED_GEARS.length - 1, Math.round(body.gear)))
            } else if (Number.isFinite(body.delta)) {
              state.gear = Math.max(0, Math.min(SPEED_GEARS.length - 1, state.gear + Math.round(body.delta)))
            }
            message = '速度 ' + gearRate() + '×（第' + (state.gear + 1) + '档）'
            send(res, 200, { ok: true, gear: state.gear, rate: gearRate() })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 gear')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/mode',
        handler: async (req, res) => {
          try {
            if (req.method !== 'POST') {
              send(res, 200, { ok: true, mode: state.mode, fixed: state.fixed, pool: state.pool })
              return
            }
            const body = await readBody(req)
            if (typeof body.mode === 'string') {
              state.mode = body.mode === 'fixed' ? 'fixed' : 'random'
            }
            if (Array.isArray(body.fixed)) {
              state.fixed = normalizeFixed(body.fixed)
            }
            if (Array.isArray(body.pool)) {
              state.pool = normalizePool(body.pool)
            }
            const fixedLabel = state.fixed.map((id) => (MOTIONS[id] ? MOTIONS[id].label : id)).join(' + ')
            const poolLabel = state.pool.map((id) => (MOTIONS[id] ? MOTIONS[id].label : id)).join(' / ')
            message = state.mode === 'fixed'
              ? '模式：固定＋随机（固定 ' + (fixedLabel === '' ? '未选' : fixedLabel)
                + '；候选 ' + (poolLabel === '' ? '空' : poolLabel) + '）'
              : '模式：全随机'
            send(res, 200, { ok: true, mode: state.mode, fixed: state.fixed, pool: state.pool, message })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 mode')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/favorites',
        handler: async (req, res) => {
          try {
            if (req.method === 'GET') {
              send(res, 200, { ok: true, favorites, favoriteId: currentFavoriteId(), limit: FAVORITE_LIMIT })
              return
            }
            const body = await readBody(req)

            if (body.clear === true) {
              favorites = []
              const saved = persistFavorites(favorites)
              send(res, 200, { ok: true, saved, favorites })
              return
            }

            if (typeof body.delete === 'string' && body.delete !== '') {
              const before = favorites.length
              favorites = favorites.filter((item) => item.id !== body.delete)
              const saved = persistFavorites(favorites)
              send(res, 200, { ok: favorites.length !== before, saved, favorites })
              return
            }

            if (typeof body.use === 'string' && body.use !== '') {
              const entry = favoriteById(body.use)
              if (entry === null) {
                send(res, 404, { ok: false, error: '池子里没有这一条' })
                return
              }
              const started = await runFavorite(entry, 'favorite-panel')
              send(res, started ? 200 : 500, { ok: started, favorite: entry, message })
              return
            }

            if (Array.isArray(body.combo) && body.combo.length > 0) {
              const combo = body.combo
                .filter((id, index, arr) => MOTIONS[id] !== undefined && arr.indexOf(id) === index)
                .slice(0, FAVORITE_MAX_AXES)
                .sort()
              if (combo.length === 0) {
                send(res, 400, { ok: false, error: '没有有效轨迹' })
                return
              }
              const key = comboKey(combo)
              const existing = favoriteById(key)
              if (existing !== null) {
                send(res, 200, { ok: true, duplicate: existing.id, favorites })
                return
              }
              if (favorites.length >= FAVORITE_LIMIT) {
                send(res, 400, { ok: false, error: '池子满了（' + FAVORITE_LIMIT + ' 条），先删几个' })
                return
              }
              const name = typeof body.name === 'string' && body.name.trim() !== ''
                ? body.name.trim().slice(0, 24)
                : combo.map((id) => MOTIONS[id].label).join('+')
              const gear = Number.isFinite(body.gear)
                ? Math.max(0, Math.min(SPEED_GEARS.length - 1, Math.round(body.gear)))
                : null
              const entry = { id: key, name, combo, gear }
              favorites = favorites.concat([entry])
              const saved = persistFavorites(favorites)
              send(res, 200, { ok: true, saved, favorites, added: entry })
              return
            }

            send(res, 400, { ok: false, error: '未识别的请求' })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 favorites')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/stop',
        handler: async (req, res) => {
          await stopMotion('panel')
          send(res, 200, { ok: true, message })
        },
      }), 'body2 stop')

      httpCtx.effect(() => webServer.register({
        kind: 'exact',
        path: '/body2/api/route',
        handler: async (req, res) => {
          try {
            const body = await readBody(req)
            const text = typeof body.text === 'string' ? body.text : ''
            const dry = body.dry === true
            const steps = planSteps(text)
            // `raw` ignores the idle/disconnected gate, so a dry run can audit parsing.
            const raw = decideAll(text)
            const matched = steps.length > 0
            if (matched && !dry) routeIntent(text)
            send(res, 200, { ok: true, matched, dry, steps, raw })
          } catch (error) {
            send(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
          }
        },
      }), 'body2 route')
    })
  }
}
