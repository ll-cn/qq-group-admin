import { kickOne, muteOne, reply, sendMarkdown, sentOk } from './api.js'
import { getGroup } from './config.js'
import { lookupName } from './nick.js'
import { logError, logInfo } from './util.js'

/**
 * 进群验证：新人入群后在限定时间内答对算式才保留，超时或答错次数用尽则移出。
 * 待验证状态只放内存，进程重启后旧流程作废（对应的人已经验证过或被踢过，无从恢复）。
 */
const pending = new Map()
const MAX_KEEP = 500

function keyOf(guildId, userId) {
  return `${guildId}:${userId}`
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

/**
 * 出一道题。operators 支持 '+' / '-' / '*'，减法保证 a >= b，
 * 乘法用较小范围单独取样，避免出现三位数乘三位数。
 */
function makeQuestion(range, operators = ['+', '-']) {
  const min = Math.max(1, Number(range.min) || 10)
  const max = Math.max(min + 1, Number(range.max) || 100)
  const ops = Array.isArray(operators) && operators.length ? operators : ['+', '-']
  const op = ops[randomInt(0, ops.length - 1)]
  if (op === '*') {
    const cap = Math.min(20, Math.max(3, Math.floor(Math.sqrt(max))))
    const a = randomInt(Math.min(2, cap), cap)
    const b = randomInt(Math.min(2, cap), cap)
    return { a, op, b, answer: String(a * b) }
  }
  let a = randomInt(min, max)
  let b = randomInt(min, max)
  if (b > a) [a, b] = [b, a]
  const answer = op === '-' ? a - b : a + b
  return { a, op, b, answer: String(answer) }
}

/** 随机 token：保证每次验证的题目消息都不一样，拦掉「发一句固定的话就通过」 */
function randomToken(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < length; i += 1) out += chars[randomInt(0, chars.length - 1)]
  return out
}

function sweep() {
  if (pending.size < MAX_KEEP) return
  const now = Date.now()
  for (const [key, item] of pending) {
    if (item.expireAt <= now) {
      clearTimers(item)
      pending.delete(key)
    }
  }
}

function clearTimers(item) {
  if (item.kickTimer) clearTimeout(item.kickTimer)
  if (item.remindTimer) clearTimeout(item.remindTimer)
  item.kickTimer = null
  item.remindTimer = null
}

/** 群里是否开了验证（群级单独开关优先，否则看全局默认） */
export function verifyEnabled(guildId) {
  const group = getGroup(guildId)
  return !!group.verify?.enabled
}

/** 该成员是否正在验证中 */
export function isVerifying(guildId, userId) {
  const hit = pending.get(keyOf(guildId, userId))
  if (!hit) return false
  if (hit.expireAt <= Date.now()) {
    clearTimers(hit)
    pending.delete(keyOf(guildId, userId))
    return false
  }
  return true
}

/** 取消验证（绕过 / 主动退群时用），返回是否原本在验证 */
export function dropVerify(guildId, userId) {
  const key = keyOf(guildId, userId)
  const hit = pending.get(key)
  if (!hit) return false
  clearTimers(hit)
  pending.delete(key)
  return true
}

function mention(text, openid) {
  return openid ? sendMarkdown(text, openid) : reply(text)
}

/**
 * 开始验证。返回 { ok, reason }。
 * 没开启、机器人不是管理员、目标是群管或主人时直接返回 ok=false 并说明原因。
 */
export async function startVerify(event, options = {}) {
  const guildId = String(event?.GuildId ?? '')
  const userId = String(event?.UserId ?? '')
  if (!guildId || !userId) return { ok: false, reason: '事件缺少群或成员标识' }
  if (!verifyEnabled(guildId)) return { ok: false, reason: '本群未开启进群验证' }
  if (isVerifying(guildId, userId)) return { ok: false, reason: '该成员正在验证中' }
  if (event.IsMaster) return { ok: false, reason: '该成员是机器人主人，跳过验证' }

  const group = getGroup(guildId)
  const settings = group.verify
  if (settings.blockAdmins && (event.Role === 'admin' || event.Role === 'owner')) {
    return { ok: false, reason: '该成员是群管理，跳过验证' }
  }

  const question = options.question ?? makeQuestion(settings.range, settings.operators)
  const verifyCode = String(options.answer ?? question.answer)
  const token = randomToken()
  const remainTimes = Math.max(1, Number(options.times ?? settings.times) || 3)
  const timeout = Math.max(30, Number(options.timeout ?? settings.timeout) || 300)

  sweep()
  const key = keyOf(guildId, userId)
  const entry = {
    question,
    verifyCode,
    token,
    remainTimes,
    startedAt: Date.now(),
    expireAt: Date.now() + timeout * 1000,
    kickTimer: null,
    remindTimer: null
  }
  pending.set(key, entry)

  const name = lookupName(guildId, userId) || String(userId).slice(0, 6)
  const text = String(settings.prompt ?? '')
    .replace(/\{time\}/g, String(timeout))
    .replace(/\{left\}/g, String(remainTimes))
    .replace(/\{a\}/g, String(question.a))
    .replace(/\{op\}/g, question.op)
    .replace(/\{result\}/g, '')
    .replace(/\{b\}/g, String(question.b))
    .replace(/\{code\}/g, token)
    .replace(/\{user\}/g, name)
    .replace(/\{group\}/g, String(guildId))

  const sent = await mention(text, userId)
  if (!sentOk(sent)) {
    dropVerify(guildId, userId)
    return { ok: false, reason: '验证提示没发出去，可能没有 markdown 或发送权限' }
  }

  entry.kickTimer = setTimeout(() => {
    handleTimeout(guildId, userId).catch((err) => logError('进群验证超时处理失败', err))
  }, timeout * 1000)
  entry.kickTimer.unref?.()

  const remindSeconds = Math.max(0, Number(settings.remindSeconds) || 0)
  if (remindSeconds > 0 && timeout > remindSeconds) {
    entry.remindTimer = setTimeout(() => {
      handleRemind(guildId, userId).catch((err) => logError('进群验证提醒失败', err))
    }, (timeout - remindSeconds) * 1000)
    entry.remindTimer.unref?.()
  }

  logInfo(`进群验证已开始（群=${guildId}，成员=${userId}，${question.a}${question.op}${question.b}=${verifyCode}，${timeout} 秒）`)
  return { ok: true, reason: '' }
}

/** 到期未答对：移出群聊 */
async function handleTimeout(guildId, userId) {
  const key = keyOf(guildId, userId)
  const hit = pending.get(key)
  if (!hit || Date.now() < hit.expireAt) return
  pending.delete(key)
  const settings = getGroup(guildId).verify
  await mention(fill(settings.timeoutText, varsOf(guildId, userId, hit)), userId).catch(() => {})
  const res = await kickOne(guildId, userId)
  if (res.ok) logInfo(`进群验证超时，已移出（群=${guildId}，成员=${userId}）`)
  else logError('进群验证超时后移出失败', JSON.stringify(res.result))
}

/** 最后一分钟提醒（只在超时时长足够时启用） */
async function handleRemind(guildId, userId) {
  const key = keyOf(guildId, userId)
  const hit = pending.get(key)
  if (!hit || hit.expireAt <= Date.now()) return
  const template = getGroup(guildId).verify?.remindText
  if (!template) return
  await mention(fill(template, varsOf(guildId, userId, hit)), userId).catch(() => {})
}

/** 统一的文案变量替换：所有 {xxx} 都在这里处理，避免各处漏替换 */
function fill(template, data) {
  return String(template ?? '').replace(/\{(\w+)\}/g, (_, key) => (data[key] === undefined ? '' : String(data[key])))
}

function varsOf(guildId, userId, entry, extra = {}) {
  const left = Math.max(0, Math.round((entry.expireAt - Date.now()) / 1000))
  return {
    user: lookupName(guildId, userId) || '新成员',
    group: String(guildId),
    time: Math.max(0, Math.round((entry.expireAt - entry.startedAt) / 1000)),
    left,
    remain: entry.remainTimes,
    a: entry.question.a,
    op: entry.question.op,
    b: entry.question.b,
    code: entry.token,
    ...extra
  }
}
/**
 * 收到群消息时判断是不是验证中的人在答题。
 * 返回 true 表示这条消息属于验证流程（调用方不再当普通指令处理）。
 */
export async function handleAnswer(event) {
  const guildId = String(event?.GuildId ?? '')
  const userId = String(event?.UserId ?? '')
  if (!guildId || !userId) return false
  const key = keyOf(guildId, userId)
  const hit = pending.get(key)
  if (!hit) return false
  if (hit.expireAt <= Date.now()) {
    return false
  }

  const settings = getGroup(guildId).verify
  const raw = String(event?.MessageText ?? '').trim()
  const judge = settings.mode === 'fuzzy' ? 'fuzzy' : 'exact'
  const ok = judge === 'fuzzy'
    ? raw.includes(hit.verifyCode) && (!settings.requireCode || raw.toUpperCase().includes(hit.token))
    : raw === hit.verifyCode || (!!settings.requireCode && raw.toUpperCase() === hit.token)

  if (ok) {
    clearTimers(hit)
    pending.delete(key)
    await mention(fill(settings.successText, varsOf(guildId, userId, hit)), userId).catch(() => {})
    logInfo(`进群验证通过（群=${guildId}，成员=${userId}）`)
    return true
  }

  hit.remainTimes -= 1
  if (hit.remainTimes > 0) {
    await mention(fill(settings.failText, varsOf(guildId, userId, hit)), userId).catch(() => {})
    return true
  }

  clearTimers(hit)
  await mention(fill(settings.failKickText, varsOf(guildId, userId, hit)), userId).catch(() => {})
  pending.delete(key)
  const res = await kickOne(guildId, userId)
  if (!res.ok) logError('进群验证失败后移出失败', JSON.stringify(res.result))
  logInfo(`进群验证失败，已移出（群=${guildId}，成员=${userId}）`)
  return true
}

/** 当前验证中的人数（面板/诊断用） */
export function pendingCount() {
  return pending.size
}

/** 某个群正在验证的成员列表 */
export function listPending(guildId) {
  const gid = String(guildId ?? '')
  const now = Date.now()
  const out = []
  for (const [key, item] of pending) {
    if (!gid || !key.startsWith(`${gid}:`)) continue
    if (item.expireAt <= now) continue
    out.push({
      userId: key.slice(gid.length + 1),
      remainTimes: item.remainTimes,
      expireAt: item.expireAt,
      question: `${item.question.a} ${item.question.op} ${item.question.b}`
    })
  }
  return out
}

/** 内部：立即触发超时处理（测试和运维用） */
export function forceExpire(guildId, userId) {
  const hit = pending.get(keyOf(guildId, userId))
  if (!hit) return false
  hit.expireAt = Date.now() - 1
  clearTimers(hit)
  handleTimeout(guildId, userId).catch((err) => logError('进群验证超时处理失败', err))
  return true
}

/** 清空全部待验证状态（诊断/测试用） */
export function clearPending() {
  for (const [, item] of pending) clearTimers(item)
  pending.clear()
}

/** 内部：立即触发提醒（测试和运维用） */
export function forceRemind(guildId, userId) {
  const hit = pending.get(keyOf(guildId, userId))
  if (!hit) return false
  handleRemind(guildId, userId).catch((err) => logError('进群验证提醒失败', err))
  return true
}

/** 该成员当前的随机码（诊断用），没有返回空串 */
export function pendingToken(guildId, userId) {
  return pending.get(keyOf(guildId, userId))?.token ?? ''
}

export { makeQuestion, randomToken }

/** 提醒：验证期间给成员禁言，答对后解除（可选功能） */
export async function muteWhileVerifying(guildId, userId) {
  const settings = getGroup(guildId).verify
  if (!settings.muteDuring) return
  const seconds = Math.max(30, Number(settings.timeout) || 300)
  await muteOne(guildId, userId, seconds)
}
