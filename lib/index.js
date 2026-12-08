import { Router, defineChildren, defineMiddleware } from 'alemonjs'
import { getConfig } from './config.js'
import { guard, leaveNotice, onJoinRequest, onMemberAdd } from './auto.js'
import * as commands from './commands.js'
import { rememberName } from './nick.js'
import { rememberRole } from './roles.js'
import { rememberSpeak } from './speak.js'
import { maybeSilentCommand } from './commands.js'
import { handleAnswer } from './verify.js'
import { expose } from './expose.js'
import { isStaleEvent, logError, logInfo, normalizeCommandText } from './util.js'
import { koaRouter } from './web.js'
import { PLUGIN_NAME, VERSION } from './version.js'

const MESSAGE_EVENTS = ['message.create', 'private.message.create']
const ALL_EVENTS = [...MESSAGE_EVENTS, 'interaction.create', 'private.interaction.create', 'notice.create', 'member.add', 'member.remove']

const router = Router.create({ events: MESSAGE_EVENTS })

const app = router.group({
  routeText: {
    prefixes: ['#', '＃', '/', '!', '！'],
    stripPrefix: true,
    allowBare: true
  },
  duplicateKey: 'ignore'
})

const COMMAND_WORDS = []

/** 注册一条指令：permission = 'admin'（默认，四级判定）或 'all'（任何人可用） */
function reg(path, description, fn, permission = 'admin') {
  if (!COMMAND_WORDS.includes(path)) COMMAND_WORDS.push(path)
  app.use({ path, description }, () => Promise.resolve({
    default: async () => {
      logInfo(`执行指令 ${path}`)
      try {
        if (!(await commands.checkPermission(permission))) {
          await commands.replyNoPermission(permission)
          return
        }
        await fn()
      } catch (err) {
        logError(`指令 ${path} 执行失败`, err)
      }
    }
  }))
}

reg('群管帮助', '群管指令说明', commands.help, 'all')
reg('群管', '群管指令说明', commands.help, 'all')
reg('群管面板', '按钮面板', commands.panel)
reg('禁言', '禁言群成员', () => commands.punish(false))
reg('解禁', '解除成员禁言', () => commands.punish(true))
reg('禁言状态', '查看群禁言状态', commands.muteStatus)
reg('全员禁言', '开启全员禁言', () => commands.allMute(true))
reg('解除全员禁言', '关闭全员禁言', () => commands.allMute(false))
reg('踢人', '移出群成员', () => commands.memberAction('kick'))
reg('拉黑', '移出并拉黑成员', () => commands.memberAction('ban'))
reg('解除拉黑', '解除成员拉黑', () => commands.memberAction('unban'))
reg('黑名单', '查看拉黑名单', commands.banList)
reg('群成员', '查看群成员列表', commands.memberList)
reg('发言榜', '最近 N 天发言次数排行', commands.speakBoard, 'all')
reg('潜水榜', '超过 N 天没发言的人', commands.dormantBoard)
reg('查昵称', '按 @ 或 openid 查昵称', commands.whoIs)
reg('群信息', '查看群信息', commands.info)
reg('撤回', '撤回机器人上一条消息', commands.recallSelf)
reg('入群申请', '入群申请列表', commands.joinList)
reg('通过', '通过入群申请', () => commands.joinDecide(true))
reg('同意', '通过入群申请（同 #通过）', () => commands.joinDecide(true))
reg('拒绝', '拒绝入群申请', () => commands.joinDecide(false))
reg('自动审批', '入群自动审批开关', commands.joinPolicy)
reg('群管开关', '自动群管开关', commands.toggleAuto)
reg('违禁词', '违禁词管理', commands.badWords)
reg('刷屏设置', '刷屏阈值设置', commands.floodSetting)
reg('刷新成员', '清空成员缓存', commands.refreshMembers)
reg('进群验证', '进群验证开关与参数', commands.verifySetting)
reg('开启验证', '开启本群进群验证', () => commands.toggleVerify(true))
reg('关闭验证', '关闭本群进群验证', () => commands.toggleVerify(false))
reg('验证状态', '查看进群验证状态', commands.verifyStatus)
reg('重新验证', '对指定成员重新发起验证', commands.reverify)
reg('绕过验证', '放行正在验证的成员', commands.bypassVerify)
reg('我的openid', '查自己的 openid', commands.myOpenid, 'all')

const noop = () => undefined

/**
 * 中间件跑在 response 链之前，不受 apps 加载顺序影响。
 * 成员事件（入群/退群）处理完仍然调 next()，不阻塞——否则云崽和其它插件收不到这些事件。
 * 我们自己发的欢迎/退群通知是独立消息，不会和别家的通知打架，同一件事最多两条播报。
 */
async function onEvent(event, next) {
  try {
    const name = String(event?.name ?? '')
    if (name === 'message.create' || name === 'private.message.create') {
      const stale = isStaleEvent(event)
      if (name === 'message.create') {
        rememberName(event.GuildId, event.UserId, event.UserName, event.UserAvatar)
        rememberRole(event.GuildId, event.UserId, event.Role)
        const fixed = normalizeCommandText(event.MessageText, COMMAND_WORDS)
        if (fixed !== event.MessageText) {
          event.MessageText = fixed
          if (event.__route && typeof event.__route === 'object') event.__route.text = fixed
        }
        if (!stale) rememberSpeak(event.GuildId, event.UserId)
      }
      if (stale) return next()
      if (await handleAnswer(event)) return next()
      if (await maybeSilentCommand(event)) return next()
      const handled = await router.dispatch(event)
      if (!handled?.matched) await guard(event, noop)
    } else if (name.includes('interaction')) {
      await commands.onButton(event, noop)
    } else if (name === 'notice.create') {
      await onJoinRequest(event, noop)
    } else if (name === 'member.add') {
      if (isStaleEvent(event)) return next()
      logInfo(`收到成员事件 member.add（群=${event.GuildId}）`)
      rememberName(event.GuildId, event.UserId, event.UserName, event.UserAvatar)
      await onMemberAdd(event)
    } else if (name === 'member.remove') {
      if (isStaleEvent(event)) return next()
      logInfo(`收到成员事件 member.remove（群=${event.GuildId}）`)
      await leaveNotice(event)
    }
  } catch (err) {
    logError('事件处理失败', err)
  }
  return next()
}

const middlewareRouter = defineMiddleware([
  { selects: ALL_EVENTS, regular: /[\s\S]*/, handler: () => Promise.resolve(onEvent) }
])

export default defineChildren({
  register() {
    return { middlewareRouter, koaRouter, expose }
  },
  onReady() {
    const config = getConfig()
    const actions = Object.keys(expose?.actions ?? expose?.getConfigs?.()[0]?.actions ?? {}).length
    logInfo(`${PLUGIN_NAME} v${VERSION} 已加载｜自动群管默认${config.auto.enabled ? '开' : '关'}｜expose 协议 qq-group-admin 共 ${actions} 个动作（写接口${config.expose.writes ? '开' : '关'}）`)
  }
})

export { VERSION, router }
