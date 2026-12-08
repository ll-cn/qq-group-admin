/**
 * 入群申请相关消息的登记：
 * - 申请通知卡片：审批通过或拒绝后按申请 id 撤回
 * - #入群申请 列表：处理完一条后立刻撤回（序号会变，留着容易点错人）
 * 不做定时撤回，只存内存；撤回窗口本身只有 2 分钟，进程重启后旧消息也撤不回。
 */
const store = new Map()
const TTL = 10 * 60 * 1000

function remember(key, messageId) {
  const k = String(key ?? '')
  const id = String(messageId ?? '')
  if (!k || !id) return
  const now = Date.now()
  for (const [name, item] of store) {
    if (now - item.at > TTL) store.delete(name)
  }
  store.set(k, { id, at: now })
}

function take(key) {
  const k = String(key ?? '')
  const hit = store.get(k)
  if (!hit) return ''
  store.delete(k)
  return hit.id
}

/** 申请通知：key = 申请 id */
export const rememberCard = (requestId, messageId) => remember(`req:${requestId}`, messageId)
export const takeCard = (requestId) => take(`req:${requestId}`)

/** #入群申请 列表：key = 群，一个群只保留最近一条 */
export const rememberPanel = (guildId, messageId) => remember(`panel:${guildId}`, messageId)
export const takePanel = (guildId) => take(`panel:${guildId}`)
