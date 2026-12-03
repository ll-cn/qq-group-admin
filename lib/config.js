import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.join(__dirname, '..')
export const CONFIG_FILE = path.join(ROOT, 'config', 'config.yaml')
export const DEFAULT_CONFIG_FILE = path.join(ROOT, 'config', 'default_config', 'config.yaml')
export const DATA_DIR = path.join(ROOT, 'data')
const GROUP_DIR = path.join(DATA_DIR, 'groups')

/** YAML 标量：字符串一律用双引号包起来最省心（JSON 转义正好是合法的 YAML） */
function scalar(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') return String(value)
  return JSON.stringify(String(value ?? ''))
}

/** 列表：空则写 []，否则逐行 - "..." */
function listBlock(indent, key, items) {
  const list = Array.isArray(items) ? items : []
  if (!list.length) return [`${indent}${key}: []`]
  return [`${indent}${key}:`, ...list.map((item) => `${indent}  - ${scalar(item)}`)]
}

/** 老版本的默认欢迎文案：读到和它一模一样就升级成新默认（用户改过的文案保持不动） */
const OLD_WELCOME_TEXT = '欢迎 {user} 加入本群，可以发#帮助查看机器人功能'

/** 老版本的验证通过文案：没有 /帮助 引导，读到就升级 */
const OLD_VERIFY_SUCCESS = '验证通过，欢迎 {user} 加入本群。'

/** 进程级默认配置（与 DEFAULT_YAML 保持同结构） */
const DEFAULTS = {
  configVersion: 1,
  defaultMuteSeconds: 600,
  maxMuteSeconds: 2592000,
  verifyAfterMute: true,
  memberCacheSeconds: 600,
  memberMaxPages: 4,
  auto: {
    enabled: false,
    floodSeconds: 10,
    floodCount: 8,
    floodMuteSeconds: 600,
    bannedMuteSeconds: 600,
    words: []
  },
  joinRequest: {
    notify: true,
    buttons: true,
    autoRecallSeconds: 30,
    template: [
      '**有新成员申请加群**',
      '',
      '昵称：{name}',
      '验证消息：{verify}',
      '{qa}',
      '来源：{source}',
      '风险：{risk}',
      '{bot}'
    ]
  },
  welcome: {
    enabled: true,
    mention: true,
    text: '欢迎 {user} 加入本群，可以发 /帮助 查看机器人功能'
  },
  leave: {
    enabled: false,
    text: '{user} 退出了群聊'
  },
  verify: {
    enabled: false,
    openGroups: [],
    mode: 'exact',
    times: 5,
    timeout: 300,
    remindSeconds: 60,
    min: 10,
    max: 100,
    operators: ['+', '-'],
    requireCode: false,
    answerMode: 'text',
    choiceCount: 9,
    choiceSets: ['lower', 'upper', 'digit', 'cn'],
    delaySeconds: 3,
    muteDuring: false,
    blockAdmins: true,
    prompt: '欢迎 {user} 加入本群。\n为了确认你是真人，请在 {time} 秒内发送下面这道题的结果：\n\n{a} {op} {b} = ?',
    choicePrompt: '欢迎 {user} 加入本群！\n为了确认你不是机器人，请在「{time}」内点击：{answer}，然后点击确认。\n\n{title}',
    failText: '答案不对，再试试。\n还剩 {remain} 次机会，题目是 {a} {op} {b} = ?',
    successText: '验证通过，欢迎 {user} 加入本群，可以发 /帮助 查看机器人功能',
    timeoutText: '还没收到你的答案，先把位置腾出来，请重新申请入群。',
    failKickText: '连续答错，已移出群聊，请重新申请入群。',
    remindText: '还有 {left} 秒，题目是 {a} {op} {b} = ?'
  },
  web: {
    token: ''
  },
  expose: {
    writes: true
  }
}

/** 按当前值把配置渲染成带完整注释的 YAML（网页保存时也用它，注释不会丢） */
export function renderConfigYaml(config) {
  const c = normalize(config)
  const lines = [
    '# ===================== 官方群管插件配置 =====================',
    '# 改完保存即时生效（每次指令都会检查文件是否变动，不用重启）。',
    '# 删掉本文件后，下次启动会自动重新生成这份默认配置。',
    '# 也可以在网页里改：http://<机器人地址>:<serverPort>/apps/qq-group-admin/',
    '',
    'configVersion: 1',
    '',
    '# 默认禁言时长（秒）',
    `defaultMuteSeconds: ${scalar(c.defaultMuteSeconds)}`,
    '',
    '# 单次最长禁言时长（秒）。官方上限 30 天，不要调大',
    `maxMuteSeconds: ${scalar(c.maxMuteSeconds)}`,
    '',
    '# 处置后回查一次，确认禁言真的生效（多一次请求，建议开着）',
    `verifyAfterMute: ${scalar(c.verifyAfterMute)}`,
    '',
    '# 群成员列表缓存时间（秒）',
    `memberCacheSeconds: ${scalar(c.memberCacheSeconds)}`,
    '',
    '# 群成员列表最多翻几页（每页 30 人）。白名单机器人才能用，否则会报 11253',
    `memberMaxPages: ${scalar(c.memberMaxPages)}`,
    '',
    '# 自动群管：每个群可用「#群管开关」单独开关，这里只是各群的初始默认值',
    'auto:',
    `  enabled: ${scalar(c.auto.enabled)}`,
    `  floodSeconds: ${scalar(c.auto.floodSeconds)}`,
    `  floodCount: ${scalar(c.auto.floodCount)}`,
    `  floodMuteSeconds: ${scalar(c.auto.floodMuteSeconds)}`,
    `  bannedMuteSeconds: ${scalar(c.auto.bannedMuteSeconds)}`,
    ...listBlock('  ', 'words', c.auto.words),
    '',
    '# 入群申请：机器人是群管理员才能收到官方推送',
    'joinRequest:',
    '  # 有人申请加群时在群里发通知',
    `  notify: ${scalar(c.joinRequest.notify)}`,
    '  # 通知带「通过 / 拒绝」按钮',
    `  buttons: ${scalar(c.joinRequest.buttons)}`,
    '  # 卡片保留几秒没人处理就自动撤回（0 = 不撤回，最大 3600）',
    `  autoRecallSeconds: ${scalar(c.joinRequest.autoRecallSeconds)}`,
    '  # ============ 通知文案（怎么填看这里）============',
    '  # 一行一项，可以增删、调顺序、改措辞。',
    '  # 唯一要记住的语法：{变量名} 会被替换成实际内容。',
    '  #',
    '  # 可用变量：',
    '  #   {name}     申请人昵称',
    '  #   {verify}   验证消息',
    '  #   {qa}       问题与答案（最多 3 组，会展开成多行）',
    '  #   {source}   来源：主动申请 / 被邀请（附邀请人）',
    '  #   {risk}     风险提示',
    '  #   {bot}      机器人账号提示',
    '  #',
    '  # 规则：',
    '  #   1. 一行里用到的变量全为空时，这一行不显示',
    '  #      （所以没填验证消息的人，不会留一个空的「验证消息：」）',
    '  #   2. 空字符串行会保留成空行，用来分段',
    '  #',
    '  # 例子 A：只想看昵称和验证消息',
    '  #   template:',
    '  #     - "有人申请加群"',
    '  #     - "申请人：{name}"',
    '  #     - "验证：{verify}"',
    '  #',
    '  # 例子 B：只想看验证消息和问答',
    '  #   template:',
    '  #     - "有人申请加群"',
    '  #     - "验证：{verify}"',
    '  #     - "{qa}"',
    '  #',
    '  # 注意：以 * 开头的行必须用引号包起来，',
    '  #      否则 YAML 会把它当成别名，整份配置解析失败。',
    ...listBlock('  ', 'template', c.joinRequest.template),
    '',
    '# 入群欢迎（默认开启；{user} 会替换成新成员昵称）',
    '# 打开后由本插件额外发一条欢迎；事件不拦截，云崽那边的进群通知照常',
    'welcome:',
    `  enabled: ${scalar(c.welcome.enabled)}`,
    '  # 是否 @ 新成员（走 markdown 消息，需要机器人有 markdown 能力）',
    `  mention: ${scalar(c.welcome.mention)}`,
    `  text: ${scalar(c.welcome.text)}`,
    '',
    '# 退群通知（默认关闭；{user} 会替换成成员昵称）',
    '# 官方事件不带昵称，昵称取自该成员平时在群里发消息时的记录，查不到显示「某位群友」',
    'leave:',
    `  enabled: ${scalar(c.leave.enabled)}`,
    `  text: ${scalar(c.leave.text)}`,
    '',
    '# 进群验证（默认关闭）。打开后新人入群要在限定时间内答对算式，否则移出',
    '# 全局 enabled 是默认值，openGroups 里的群无视它一律开启；单个群也可用「#开启验证」「#关闭验证」单独切换',
    'verify:',
    '  # 全局默认开启',
    `  enabled: ${scalar(c.verify.enabled)}`,
    '  # 强制开启验证的群（填群 openid），在这里的群不受上面的 enabled 影响',
    ...listBlock('  ', 'openGroups', c.verify.openGroups),
    '  # 答案匹配方式：exact 精确匹配 / fuzzy 模糊匹配（消息里包含答案即可）',
    `  mode: ${scalar(c.verify.mode)}`,
    '  # 最多允许答错几次（用完就移出）',
    `  times: ${scalar(c.verify.times)}`,
    '  # 验证超时时间（秒），超时移出；平台撤回窗口只有 2 分钟，建议 60~600',
    `  timeout: ${scalar(c.verify.timeout)}`,
    '  # 剩余多少秒时提醒一次（0 = 不提醒；要小于超时时长才生效）',
    `  remindSeconds: ${scalar(c.verify.remindSeconds)}`,
    '  # 随机算式的数字范围（减法的两个数会自动调成大的在前，结果不为负）',
    `  min: ${scalar(c.verify.min)}`,
    `  max: ${scalar(c.verify.max)}`,
    '  # 允许出现的运算符：+ 加、- 减、* 乘（可以只留一个）',
    ...listBlock('  ', 'operators', c.verify.operators),
    '  # 是否还要求回到随机码。开着时题目里会多一行随机码，答码也算通过，拦掉「发固定一句话混过去」',
    `  requireCode: ${scalar(c.verify.requireCode)}`,
    '  # 作答方式：text 打字回复结果 / choice 点按钮选字符（按钮只用文字和符号，不用表情）',
    `  answerMode: ${scalar(c.verify.answerMode)}`,
    '  # 点选模式给几个按钮（4~12），一行 3 个',
    `  choiceCount: ${scalar(c.verify.choiceCount)}`,
    '  # 点选模式的字符池：lower 小写字母 / upper 大写字母 / digit 数字 / cn 汉字',
    ...listBlock('  ', 'choiceSets', c.verify.choiceSets),
    '  # 收到进群事件后延迟多少秒再发验证（保证提示排在其他欢迎消息下面）',
    `  delaySeconds: ${scalar(c.verify.delaySeconds)}`,
    '  # 验证期间是否禁言该成员（需要机器人是管理员；答对不自动解禁，超时会移出）',
    `  muteDuring: ${scalar(c.verify.muteDuring)}`,
    '  # 群主和管理员进群时跳过验证',
    `  blockAdmins: ${scalar(c.verify.blockAdmins)}`,
    '  # ============ 文案（可改，{变量} 会被替换）============',
    '  # 可用变量：',
    '  #   {user}    成员昵称      {group}  群标识',
    '  #   {time}    超时秒数      {left}   剩余秒数',
    '  #   {remain}  剩余答题次数',
    '  #   {a} {op} {b}  算式（op 是 + - *）',
    '  #   {code}    随机码（requireCode 为 true 时可用）',
    '  # 换行用 \\n',
    `  prompt: ${scalar(c.verify.prompt)}`,
    '  # 点选模式的提示文案（answerMode 为 choice 时用它；{answer} 是目标字符，{title} 是完整题目）',
    `  choicePrompt: ${scalar(c.verify.choicePrompt)}`,
    `  failText: ${scalar(c.verify.failText)}`,
    `  successText: ${scalar(c.verify.successText)}`,
    `  timeoutText: ${scalar(c.verify.timeoutText)}`,
    `  failKickText: ${scalar(c.verify.failKickText)}`,
    `  remindText: ${scalar(c.verify.remindText)}`,
    '',
    '# 网页面板的访问口令（留空则不校验）。面板地址：/apps/qq-group-admin/',
    'web:',
    `  token: ${scalar(c.web.token)}`,
    '',
    '# 对外接口（expose）：其它插件或 AI 可直接调用群管能力（读+写都默认开）',
    '# 不想给 AI/插件踢人禁言的权限时，把 writes 改成 false（面板里也有开关）',
    'expose:',
    `  writes: ${scalar(c.expose.writes)}`
  ]
  return `${lines.join('\n')}\n`
}

/** 配置文件的变更签名：修改时间 + 文件大小（只看 mtime 会漏掉同一毫秒内的改动） */
function fileSignature(file) {
  try {
    const info = fs.statSync(file)
    return `${info.mtimeMs}:${info.size}`
  } catch {
    return ''
  }
}

/** 配置文件缺失/被清空时写回的默认内容 */
const DEFAULT_YAML = renderConfigYaml(DEFAULTS)

let yamlLib
try {
  yamlLib = (await import('yaml')).default
} catch {
  yamlLib = null
}

function merge(base, patch) {
  if (!patch || typeof patch !== 'object') return base
  const out = Array.isArray(base) ? [...base] : { ...base }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === null) continue
    const prev = out[key]
    if (prev && typeof prev === 'object' && !Array.isArray(prev) && typeof value === 'object' && !Array.isArray(value)) out[key] = merge(prev, value)
    else out[key] = value
  }
  return out
}

function positive(value, def) {
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : def
}

/** 把读到的原始配置夹到合法范围 */
function normalize(raw) {
  const auto = raw?.auto ?? {}
  const joinRequest = raw?.joinRequest ?? {}
  const base = merge(DEFAULTS, raw)
  base.configVersion = positive(base.configVersion, 1)
  base.maxMuteSeconds = Math.max(60, Math.min(positive(base.maxMuteSeconds, 2592000), 2592000))
  base.defaultMuteSeconds = Math.min(positive(base.defaultMuteSeconds, 600), base.maxMuteSeconds)
  base.verifyAfterMute = base.verifyAfterMute !== false
  base.memberCacheSeconds = positive(base.memberCacheSeconds, 600)
  base.memberMaxPages = Math.max(1, Math.min(positive(base.memberMaxPages, 4), 10))
  base.auto = {
    enabled: !!auto.enabled,
    floodSeconds: Math.max(1, positive(auto.floodSeconds, 10)),
    floodCount: Math.max(2, positive(auto.floodCount, 8)),
    floodMuteSeconds: Math.min(positive(auto.floodMuteSeconds, 600), base.maxMuteSeconds),
    bannedMuteSeconds: Math.min(positive(auto.bannedMuteSeconds, 600), base.maxMuteSeconds),
    words: Array.isArray(auto.words) ? auto.words.filter((w) => typeof w === 'string' && w.trim()).map((w) => w.trim()) : []
  }
  let template = DEFAULTS.joinRequest.template
  if (Array.isArray(joinRequest.template)) {
    const list = joinRequest.template.filter((item) => typeof item === 'string')
    if (list.length) template = list
  } else if (typeof joinRequest.template === 'string') {
    const list = joinRequest.template.split(/\r?\n/)
    if (list.length) template = list
  }
  const recallRaw = Number(joinRequest.autoRecallSeconds)
  const autoRecallSeconds = Number.isFinite(recallRaw) && recallRaw >= 0 ? Math.min(Math.floor(recallRaw), 3600) : 30
  base.joinRequest = {
    notify: joinRequest.notify !== false,
    buttons: joinRequest.buttons !== false,
    autoRecallSeconds,
    template
  }
  const welcomeText = typeof base.welcome?.text === 'string' && base.welcome.text.trim() ? base.welcome.text : DEFAULTS.welcome.text
  base.welcome = {
    enabled: !!base.welcome?.enabled,
    mention: base.welcome?.mention !== false,
    text: welcomeText === OLD_WELCOME_TEXT ? DEFAULTS.welcome.text : welcomeText
  }
  base.leave = {
    enabled: !!base.leave?.enabled,
    text: typeof base.leave?.text === 'string' && base.leave.text.trim() ? base.leave.text : DEFAULTS.leave.text
  }
  const verify = base.verify ?? {}
  const defaults = DEFAULTS.verify
  const pickText = (value, fallback) => (typeof value === 'string' && value.trim() ? value : fallback)
  const min = Math.max(1, Math.min(positive(verify.min, defaults.min), 9999))
  const max = Math.max(min + 1, Math.min(positive(verify.max, defaults.max), 10000))
  const ALLOWED_OPS = ['+', '-', '*']
  const operators = Array.isArray(verify.operators)
    ? verify.operators.map((item) => String(item).trim()).filter((item) => ALLOWED_OPS.includes(item))
    : defaults.operators
  const successRaw = pickText(verify.successText, defaults.successText)
  base.verify = {
    enabled: verify.enabled === true,
    openGroups: Array.isArray(verify.openGroups)
      ? verify.openGroups.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
      : [],
    mode: verify.mode === 'fuzzy' ? 'fuzzy' : 'exact',
    times: Math.max(1, Math.min(positive(verify.times, defaults.times), 20)),
    timeout: Math.max(30, Math.min(positive(verify.timeout, defaults.timeout), 3600)),
    remindSeconds: Math.min(positive(verify.remindSeconds, defaults.remindSeconds), 3600),
    min,
    max,
    operators: operators.length ? operators : defaults.operators,
    requireCode: verify.requireCode === true,
    answerMode: verify.answerMode === 'choice' ? 'choice' : 'text',
    choiceCount: Math.max(4, Math.min(positive(verify.choiceCount, defaults.choiceCount), 12)),
    choiceSets: Array.isArray(verify.choiceSets)
      ? verify.choiceSets.map((item) => String(item).trim()).filter((item) => ['lower', 'upper', 'digit', 'cn'].includes(item))
      : defaults.choiceSets,
    delaySeconds: Math.min(positive(verify.delaySeconds, defaults.delaySeconds), 300),
    muteDuring: verify.muteDuring === true,
    blockAdmins: verify.blockAdmins !== false,
    prompt: pickText(verify.prompt, defaults.prompt),
    choicePrompt: pickText(verify.choicePrompt, defaults.choicePrompt),
    failText: pickText(verify.failText, defaults.failText),
    successText: successRaw === OLD_VERIFY_SUCCESS ? defaults.successText : successRaw,
    timeoutText: pickText(verify.timeoutText, defaults.timeoutText),
    failKickText: pickText(verify.failKickText, defaults.failKickText),
    remindText: typeof verify.remindText === 'string' ? verify.remindText : defaults.remindText
  }
  base.verify.range = { min: base.verify.min, max: base.verify.max }
  base.web = {
    token: typeof base.web?.token === 'string' ? base.web.token.trim() : ''
  }
  base.expose = {
    writes: base.expose?.writes !== false
  }
  return base
}

function ensureFile() {
  try {
    if (fs.existsSync(CONFIG_FILE) && fs.statSync(CONFIG_FILE).size > 0) return
    fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true })
    if (fs.existsSync(DEFAULT_CONFIG_FILE) && fs.statSync(DEFAULT_CONFIG_FILE).size > 0) {
      fs.copyFileSync(DEFAULT_CONFIG_FILE, CONFIG_FILE)
    } else {
      fs.writeFileSync(CONFIG_FILE, DEFAULT_YAML, 'utf8')
    }
  } catch {}
}

/** 给旧配置补上 template 段（带注释）用的文本 */
const TEMPLATE_BLOCK = `  # ============ 通知文案（怎么填看这里）============
  # 一行一项，可以增删、调顺序、改措辞。
  # 唯一要记住的语法：{变量名} 会被替换成实际内容。
  #
  # 可用变量：
  #   {name}     申请人昵称
  #   {verify}   验证消息
  #   {qa}       问题与答案（最多 3 组，会展开成多行）
  #   {source}   来源：主动申请 / 被邀请（附邀请人）
  #   {risk}     风险提示
  #   {bot}      机器人账号提示
  #
  # 规则：一行里用到的变量全为空时，这一行不显示；空行会保留。
  # 注意：以 * 开头的行必须用引号包起来，否则 YAML 解析失败。
  template:
    - "**有新成员申请加群**"
    - ""
    - "昵称：{name}"
    - "验证消息：{verify}"
    - "{qa}"
    - "来源：{source}"
    - "风险：{risk}"
    - "{bot}"`

const JOIN_SECTION = `# 入群申请：机器人是群管理员才能收到官方推送
joinRequest:
  # 有人申请加群时在群里发通知
  notify: true
  # 通知带「通过 / 拒绝」按钮
  buttons: true
  # 卡片保留几秒没人处理就自动撤回（0 = 不自动撤回，最大 3600）
  autoRecallSeconds: 30
${TEMPLATE_BLOCK}`

let templateEnsured = false

/** 老版本配置里没有 template，就把带注释的那一段补进文件，方便直接照着改 */
function ensureTemplate() {
  if (templateEnsured) return
  templateEnsured = true
  let text = ''
  try {
    text = fs.readFileSync(CONFIG_FILE, 'utf8')
  } catch {
    return
  }
  if (!text.trim() || /^\s+template:/m.test(text)) return
  try {
    const lines = text.split('\n')
    const start = lines.findIndex((line) => /^joinRequest:\s*$/.test(line))
    if (start === -1) {
      fs.writeFileSync(CONFIG_FILE, `${text.replace(/\s*$/, '')}\n\n${JOIN_SECTION}\n`, 'utf8')
      return
    }
    let end = lines.length
    for (let i = start + 1; i < lines.length; i += 1) {
      if (lines[i].trim() && !/^\s/.test(lines[i])) {
        end = i
        break
      }
    }
    lines.splice(end, 0, ...TEMPLATE_BLOCK.split('\n'))
    fs.writeFileSync(CONFIG_FILE, lines.join('\n'), 'utf8')
  } catch {}
}

let cached = null
let cachedMtime = 0

/** 读取进程级配置。文件改动后自动重载，不用重启 */
export function getConfig() {
  ensureFile()
  ensureTemplate()
  const sig = fileSignature(CONFIG_FILE)
  if (cached && sig === cachedMtime) return cached
  let raw = null
  try {
    raw = yamlLib ? yamlLib.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : null
  } catch {
    raw = null
  }
  cached = normalize(raw ?? {})
  cachedMtime = sig
  if (raw?.welcome?.text === OLD_WELCOME_TEXT) {
    try {
      fs.writeFileSync(CONFIG_FILE, renderConfigYaml(cached), 'utf8')
      cachedMtime = fileSignature(CONFIG_FILE)
    } catch {}
  }
  return cached
}

/** 清掉进程内缓存（测试/诊断用） */
export function clearConfigCache() {
  cached = null
  cachedMtime = ''
}

/**
 * 保存全局配置：深合并补丁后按带注释的模板整体重写。
 * 写完立刻让缓存失效，下一条指令就能读到新值。
 */
export function saveConfig(patch) {
  const next = normalize(merge(getConfig(), patch ?? {}))
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true })
  fs.writeFileSync(CONFIG_FILE, renderConfigYaml(next), 'utf8')
  cached = next
  try {
    cachedMtime = fs.statSync(CONFIG_FILE).mtimeMs
  } catch {}
  return next
}

function groupFile(guildId) {
  return path.join(GROUP_DIR, `${String(guildId).replace(/[^\w-]/g, '')}.json`)
}

/**
 * 群级配置：没存过就用进程默认值。
 * 群文件里的 verify 只记本群自己的开关（enabled），其余字段跟随全局，
 * 这样面板改阈值/文案对所有群立刻生效，不会被各群的旧快照盖住。
 */
export function getGroup(guildId) {
  const base = getConfig()
  const group = {
    auto: { ...base.auto, words: [...base.auto.words] },
    joinRequest: { ...base.joinRequest },
    welcome: { ...base.welcome },
    leave: { ...base.leave },
    verify: { ...base.verify, range: { min: base.verify.min, max: base.verify.max }, enabled: isVerifyOpen(guildId, base.verify) },
    stats: { muted: 0, kicked: 0, recalled: 0, approved: 0, rejected: 0, verified: 0 }
  }
  try {
    const saved = JSON.parse(fs.readFileSync(groupFile(guildId), 'utf8'))
    group.auto = {
      ...group.auto,
      ...(saved.auto ?? {}),
      words: Array.isArray(saved.auto?.words) ? saved.auto.words : group.auto.words
    }
    group.stats = { ...group.stats, ...(saved.stats ?? {}) }
    if (saved.verify && typeof saved.verify === 'object') {
      if (saved.verify.enabled === true) group.verify.enabled = true
      else if (saved.verify.enabled === false) group.verify.enabled = false
    }
    return group
  } catch {
    return group
  }
}

/** 本群是否开启验证：openGroups 命中一律算开；群文件里显式关掉的算关；否则看全局 */
function isVerifyOpen(guildId, verifyConfig) {
  const gid = String(guildId ?? '')
  if (gid && verifyConfig.openGroups.includes(gid)) return true
  return verifyConfig.enabled === true
}

/** 单个群的验证开关（写进 data/groups/<群>.json，不影响其它群） */
export function setGroupVerify(guildId, enabled) {
  const group = getGroup(guildId)
  saveGroup(guildId, { verify: { ...group.verify, enabled: !!enabled } })
  return !!enabled
}

/** 全局默认验证开关（写进 config.yaml 与例子模板） */
export function setGlobalVerify(enabled) {
  const config = getConfig()
  const openGroups = config.verify.openGroups.filter(Boolean)
  saveConfig({ verify: { ...config.verify, enabled: !!enabled, openGroups } })
  return !!enabled
}

/** 写群级配置：只覆盖传入的字段 */
export function saveGroup(guildId, patch) {
  const { joinRequest, welcome, leave, ...persisted } = getGroup(guildId)
  const next = { ...persisted, ...patch }
  try {
    fs.mkdirSync(GROUP_DIR, { recursive: true })
    fs.writeFileSync(groupFile(guildId), JSON.stringify(next, null, 2), 'utf8')
  } catch {}
  return getGroup(guildId)
}

/** 累加统计数字 */
export function bumpStats(guildId, key, delta = 1) {
  const group = getGroup(guildId)
  const stats = { ...group.stats }
  stats[key] = (Number(stats[key]) || 0) + delta
  saveGroup(guildId, { stats })
}
