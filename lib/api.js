import { Format, useGuild, useMember, useMention, useMessage, useRequest } from 'alemonjs'
import { getConfig } from './config.js'
import { rememberName } from './nick.js'
import { describe, isOk, logError } from './util.js'

const memberCache = new Map()
let qqbot = null
let pendingActor = ''

/** 标记下一条回复要 @ 的人（按钮点击时用，只生效一次） */
export function markActor(userId) {
  pendingActor = String(userId ?? '')
}

/** 回复一条文本；有 pendingActor 时先 @ 他 */
/** 发送结果里有没有成功的（qq-bot 失败时返回的 code 不是 2000） */
export function sentOk(list) {
  if (!Array.isArray(list) || !list.length) return false
  return list.some((item) => item?.code === 2000)
}

/** 从发送结果里取消息 id（撤回要用），取不到返回空串 */
export function receiptId(list) {
  if (!Array.isArray(list)) return ''
  const hit = list.find((item) => item?.code === 2000 && item?.data?.id)
  return hit ? String(hit.data.id) : ''
}

export async function reply(text) {
  if (pendingActor) {
    const actor = pendingActor
    pendingActor = ''
    return sendMarkdown(text, actor)
  }
  const [message] = useMessage()
  const list = await message.send({ format: Format.create().addText(String(text)) })
  if (!sentOk(list)) logError('文本发送失败', JSON.stringify(list))
  return list
}

/**
 * 发一条带按钮的消息。
 * 群里带 keyboard 必须走 markdown（msg_type=2），只放 Text 会被官方拒掉。
 * button.permission 透传给平台：{ type: 1 } = 仅管理员可点，由 QQ 在投递前拦截。
 */
export async function panelMessage(text, rows) {
  const format = Format.create()
  if (text) {
    const md = Format.createMarkdown()
    md.addContent(String(text))
    format.addMarkdown(md)
  }
  if (rows?.length) {
    const group = Format.createButtonGroup()
    for (const row of rows) {
      group.addRow()
      for (const button of row) {
        const options = { type: 'call' }
        if (button.permission) options.permission = button.permission
        group.addButton(button.title, button.data, options)
      }
    }
    format.addButtonGroup(group)
  }
  const [message] = useMessage()
  const list = await message.send({ format })
  if (sentOk(list)) return list

  logError('按钮消息发送失败，降级纯文本', JSON.stringify(list))
  const plain = String(text ?? '').replace(/\*\*/g, '')
  const fallback = rows?.length ? `${plain}\n\n（按钮没发出来，用 #通过 序号 / #拒绝 序号 处理）` : plain
  return message.send({ format: Format.create().addText(fallback) })
}

/**
 * 发一条带 @ 和按钮的 markdown 消息。按钮按 perRow 分行，
 * 字符类标签一行放 3 个，太窄不好点。
 */
export async function sendMarkdownWithButtons(text, mentionUserId, options = [], perRow = 3) {
  const format = Format.create()
  const md = Format.createMarkdown()
  if (mentionUserId) md.addMention(mentionUserId, { belong: 'user' })
  md.addContent(mentionUserId ? ` ${text}` : String(text))
  format.addMarkdown(md)

  const list = Array.isArray(options) ? options : []
  if (list.length) {
    const group = Format.createButtonGroup()
    const width = Math.max(1, Math.min(Number(perRow) || 3, 5))
    for (let index = 0; index < list.length; index += width) {
      group.addRow()
      for (const item of list.slice(index, index + width)) {
        group.addButton(String(item.label), String(item.data), { type: 'call' })
      }
    }
    format.addButtonGroup(group)
  }

  const [message] = useMessage()
  const sent = await message.send({ format })
  if (sentOk(sent)) return sent

  logError('带按钮的 markdown 发送失败，退回纯文本', JSON.stringify(sent))
  return message.send({ format: Format.create().addText(String(text).replace(/\*\*/g, '')) })
}

/** 发一张图 */
export async function sendImage(buffer) {
  const [message] = useMessage()
  const list = await message.send({ format: Format.create().addImage(buffer) })
  if (!sentOk(list)) logError('图片发送失败', JSON.stringify(list))
  return list
}

/**
 * 发一条 markdown 文本，可在开头 @ 某人。
 * 群里 @ 人是 markdown 的 <qqbot-at-user id="openid" />，纯文本里塞不生效。
 */
export async function sendMarkdown(text, mentionUserId) {
  const format = Format.create()
  const md = Format.createMarkdown()
  if (mentionUserId) md.addMention(mentionUserId, { belong: 'user' })
  md.addContent(mentionUserId ? ` ${text}` : String(text))
  format.addMarkdown(md)
  const [message] = useMessage()
  const list = await message.send({ format })
  if (!sentOk(list)) {
    logError('markdown 发送失败，退回纯文本', JSON.stringify(list))
    return reply(String(text).replace(/\*\*/g, ''))
  }
  return list
}

/** 撤回消息（不传 messageId 则撤回触发消息）；evt 用于没有事件上下文时显式传入 */
export async function recall(messageId, evt) {
  const [message] = useMessage(evt)
  const result = await message.delete(messageId ? { messageId } : undefined)
  return isOk(result)
}

/** 机器人群内身份（role: member / admin / owner） */
export async function botRole() {
  const [guild] = useGuild()
  const result = await guild.botInfo()
  if (!isOk(result)) return { ok: false, role: '', reason: describe(result) }
  return { ok: true, role: result.data?.role ?? '', raw: result.data }
}

/** 群当前禁言状态：{ global, members } */
export async function muteState() {
  const [guild] = useGuild()
  const result = await guild.muteState()
  if (!isOk(result)) return { ok: false, reason: describe(result) }
  return { ok: true, global: result.data?.global ?? null, members: result.data?.members ?? [] }
}

/** 群基本信息 */
export async function groupInfo() {
  const [guild] = useGuild()
  const result = await guild.info()
  if (!isOk(result)) return { ok: false, reason: describe(result) }
  return { ok: true, data: result.data }
}

/** 禁言 / 解除禁言单个成员（seconds=0 表示解除） */
export async function muteOne(guildId, userId, seconds) {
  const [member] = useMember()
  const result = await member.mute({ userId, duration: Math.max(0, Math.floor(seconds)), guildId })
  return { ok: isOk(result), result }
}

/** 移出群（不加黑名单） */
export async function kickOne(guildId, userId) {
  const [member] = useMember()
  const result = await member.kick({ userId, guildId })
  return { ok: isOk(result), result }
}

/** 移出群并拉黑 */
export async function banOne(guildId, userId) {
  const [member] = useMember()
  const result = await member.ban({ userId, guildId })
  return { ok: isOk(result), result }
}

/** 解除拉黑 */
export async function unbanOne(guildId, userId) {
  const [member] = useMember()
  const result = await member.unban({ userId, guildId })
  return { ok: isOk(result), result }
}

/** 黑名单列表 */
export async function blacklist() {
  const [member] = useMember()
  const result = await member.blacklist()
  if (!isOk(result)) return { ok: false, reason: describe(result), items: [] }
  return { ok: true, items: result.data?.Items ?? [] }
}

/** 群成员列表（带缓存）。白名单机器人才能用，没权限时 failed=true 并带原因。成功时顺带记全量昵称 */
export async function members(guildId, force = false) {
  const config = getConfig()
  const hit = memberCache.get(guildId)
  const ttl = hit?.failed ? 300 : config.memberCacheSeconds
  const fresh = hit && Date.now() - hit.at < ttl * 1000
  if (fresh && (!force || hit.failed)) return hit

  const [member] = useMember()
  const items = []
  let cursor = ''
  for (let page = 0; page < config.memberMaxPages; page += 1) {
    const result = await member.list({ guildId, pagination: { Cursor: cursor, Limit: 30 } })
    if (!isOk(result)) {
      const entry = { at: Date.now(), items: items.length ? items : [], failed: true, reason: describe(result) }
      memberCache.set(guildId, entry)
      return entry
    }
    items.push(...(result.data?.Items ?? []))
    cursor = result.data?.NextCursor ?? ''
    if (!result.data?.HasMore || !cursor) break
  }
  const entry = { at: Date.now(), items, failed: false, reason: '' }
  memberCache.set(guildId, entry)
  for (const item of items) rememberName(guildId, item?.UserId, item?.UserName)
  return entry
}

/** 清空成员缓存 */
export function clearMemberCache(guildId) {
  if (guildId) memberCache.delete(guildId)
  else memberCache.clear()
}

/**
 * 全员禁言 / 解除：官方动作表没有全局禁言规则，改为对全体成员分批禁言/解除。
 * 依赖成员列表接口（白名单），拉不到名单时失败并带原因。
 */
export async function setAllMute(guildId, enable) {
  const res = await members(guildId, true)
  if (res.failed) return { ok: false, reason: `拉不到群成员列表：${res.reason}`}
  const [member] = useMember()
  const targets = res.items.filter((item) => !item.IsBot && String(item.UserId))
  for (let index = 0; index < targets.length; index += 20) {
    const chunk = targets.slice(index, index + 20)
    const result = await member.muteMany({
      members: chunk.map((item) => ({
        userId: item.UserId,
        operation: enable ? 'add' : 'del',
        expiresAt: enable ? new Date(Date.now() + 30 * 86400 * 1000).toISOString() : ''
      }))
    })
    if (!isOk(result)) return { ok: false, reason: describe(result) }
  }
  return { ok: true, count: targets.length }
}

/** 入群申请列表（机器人需是群管理员） */
export async function joinRequests(limit = 10) {
  const [request] = useRequest()
  const result = await request.list({ pagination: { Cursor: '', Limit: limit } })
  if (!isOk(result)) return { ok: false, reason: describe(result), items: [] }
  return { ok: true, items: result.data?.Items ?? [] }
}

/** 单个群成员信息（内邀白名单，没权限会报 11253） */
export async function memberInfo(guildId, userId) {
  const [member] = useMember()
  const result = await member.info({ guildId, userId })
  if (!isOk(result)) return { ok: false, reason: describe(result), data: {} }
  return { ok: true, reason: '', data: result.data ?? {} }
}

/** 审批一条入群申请 */
export async function decideJoin({ userId, requestId, approve, reason, blacklist }) {
  const [request] = useRequest()
  const result = await request.decide({ userId, requestId, approve, reason, blacklist })
  return { ok: isOk(result), result }
}

/** 自动审批策略列表（平台级，按群 openid 绑定） */
export async function joinPolicies() {
  const [request] = useRequest()
  const result = await request.policies.list({ pagination: { Cursor: '', Limit: 20 } })
  if (!isOk(result)) return { ok: false, reason: describe(result), items: [] }
  return { ok: true, items: result.data?.Items ?? [] }
}

/** 开启/关闭本群的入群自动审批 */
export async function setJoinPolicy(guildId, enable) {
  const [request] = useRequest()
  const list = await request.policies.list({ pagination: { Cursor: '', Limit: 50 } })
  if (!isOk(list)) return { ok: false, result: list }
  const hit = (list.data?.Items ?? []).find((item) => (item.guildIds ?? []).includes(guildId))
  if (hit) {
    const result = await request.policies.update({ id: hit.id, enabled: enable })
    return { ok: isOk(result), result }
  }
  if (!enable) return { ok: true, note: '本群还没有自动审批策略，无需关闭' }
  const result = await request.policies.create({ guildIds: [guildId], enabled: true, remark: '群管插件' })
  return { ok: isOk(result), result }
}

/** 当前消息里 @ 的人（官方群默认只收 @机器人 的消息，这里常年为空） */
export async function mentions() {
  try {
    const [mention] = useMention()
    const result = await mention.find()
    if (!result?.data?.length) return []
    return result.data
  } catch {
    return []
  }
}
