import { acceptsLegacy } from '@src/app/config';
import { guard } from '@src/features/auto-guard/guard';
import { maybeSilentCommand } from '@src/features/cleanup/commands';
import { onJoinRequest } from '@src/features/join-request/notify';
import { handleAnswer } from '@src/features/verification/session';
import { leaveNotice, onMemberAdd } from '@src/features/welcome/events';
import { clearMemberCache } from '@src/infrastructure/platform/members';
import { rememberName } from '@src/infrastructure/storage/nickname';
import { rememberRole } from '@src/infrastructure/storage/roles';
import { rememberSpeak } from '@src/infrastructure/storage/speak';
import { onButton } from '@src/response/buttons/res';
import { checkPermission, replyNoPermission } from '@src/services/permission';
import { COMMAND_PREFIX, COMMAND_PREFIXES, commandClause, isStaleEvent, logError, logInfo, normalizeCommandText } from '@src/shared/util';
import { Router, defineMiddleware } from 'alemonjs';
const MESSAGE_EVENTS = ['message.create', 'private.message.create'];
const ALL_EVENTS = [
  'message.create',
  'private.message.create',
  'interaction.create',
  'private.interaction.create',
  'notice.create',
  'member.add',
  'member.remove'
] as const;

export const router = Router.create({ events: MESSAGE_EVENTS });

const app = router.group({
  routeText: {
    prefixes: [...COMMAND_PREFIXES],
    stripPrefix: true,
    allowBare: false
  },
  duplicateKey: 'ignore'
});

const aliases = new Map<string, string>();
const COMMAND_WORDS: string[] = [];

/** 注册一条指令：permission = 'admin'（默认，四级判定）或 'all'（任何人可用） */
function reg(path: string, description: string, fn: () => Promise<unknown>, permission: 'admin' | 'all' | 'owner' = 'admin') {
  if (path.startsWith('群管') && !['群管', '群管帮助', '群管面板', '群管开关'].includes(path)) aliases.set(path.slice(2), path);
  if (!COMMAND_WORDS.includes(path)) COMMAND_WORDS.push(path);
  app.use({ path, description }, () =>
    Promise.resolve({
      default: async () => {
        logInfo(`执行指令 ${path}`);
        try {
          if (!(await checkPermission(permission))) {
            await replyNoPermission(permission);
            return;
          }
          await fn();
        } catch (err) {
          logError(`指令 ${path} 执行失败`, err);
        }
      }
    })
  );
}

reg('群管帮助', '群管指令说明', async () => (await import('@src/response/help/res')).help(), 'all');
reg('群管', '群管指令说明', async () => (await import('@src/response/help/res')).help(), 'all');
reg('群管面板', '按钮面板', async () => (await import('@src/response/help/res')).panel());
reg('群管禁言', '禁言群成员', async () => (await import('@src/response/moderation/res')).punish(false));
reg('群管解禁', '解除成员禁言', async () => (await import('@src/response/moderation/res')).punish(true));
reg('群管禁言状态', '查看群禁言状态', async () => (await import('@src/response/moderation/res')).muteStatus());
reg('群管全员禁言', '开启全员禁言', async () => (await import('@src/response/moderation/res')).allMute(true));
reg('群管解除全员禁言', '关闭全员禁言', async () => (await import('@src/response/moderation/res')).allMute(false));
reg('群管踢人', '移出群成员', async () => (await import('@src/response/moderation/res')).memberAction('kick'));
reg('群管拉黑', '移出并拉黑成员', async () => (await import('@src/response/moderation/res')).memberAction('ban'));
reg('群管解除拉黑', '解除成员拉黑', async () => (await import('@src/response/moderation/res')).memberAction('unban'));
reg('群管黑名单', '查看拉黑名单', async () => (await import('@src/response/members/res')).banList());
reg('群成员', '查看群成员列表', async () => (await import('@src/response/members/res')).memberList());
reg('群管发言榜', '最近 N 天发言次数排行', async () => (await import('@src/response/statistics/res')).speakBoard(), 'all');
reg('群管潜水榜', '超过 N 天没发言的人', async () => (await import('@src/response/statistics/res')).dormantBoard());
reg('群管查昵称', '按 @ 或 openid 查昵称', async () => (await import('@src/response/statistics/res')).whoIs());
reg('群信息', '查看群信息', async () => (await import('@src/response/members/res')).info());
reg('群管撤回', '撤回机器人上一条消息', async () => (await import('@src/response/members/res')).recallSelf());
reg('入群申请', '入群申请列表', async () => (await import('@src/response/join-request/res')).joinList());
reg('群管通过', '通过入群申请', async () => (await import('@src/response/join-request/res')).joinDecide(true));
reg('群管同意', '通过入群申请（同 /群管通过）', async () => (await import('@src/response/join-request/res')).joinDecide(true));
reg('群管拒绝', '拒绝入群申请', async () => (await import('@src/response/join-request/res')).joinDecide(false));
reg('群管自动审批', '入群自动审批开关', async () => (await import('@src/response/join-request/res')).joinPolicy());
reg('群管开关', '自动群管开关', async () => (await import('@src/response/auto-guard/res')).toggleAuto());
reg('群管违禁词', '违禁词管理', async () => (await import('@src/response/auto-guard/res')).badWords());
reg('群管刷屏设置', '刷屏阈值设置', async () => (await import('@src/response/auto-guard/res')).floodSetting());
reg('群管刷新成员', '清空成员缓存', async () => (await import('@src/response/auto-guard/res')).refreshMembers());
reg('进群验证', '进群验证开关与参数', async () => (await import('@src/response/verification/res')).verifySetting());
reg('群管开启验证', '开启本群进群验证', async () => (await import('@src/response/verification/res')).toggleVerify(true));
reg('群管关闭验证', '关闭本群进群验证', async () => (await import('@src/response/verification/res')).toggleVerify(false));
reg('群管验证状态', '查看进群验证状态', async () => (await import('@src/response/verification/res')).verifyStatus());
reg('群管重新验证', '对指定成员重新发起验证', async () => (await import('@src/response/verification/res')).reverify());
reg('群管绕过验证', '放行正在验证的成员', async () => (await import('@src/response/verification/res')).bypassVerify());
reg('群管我的openid', '查自己的 openid', async () => (await import('@src/response/identity/res')).myOpenid(), 'all');

const noop = () => undefined;

/**
 * 中间件跑在 response 链之前，不受 apps 加载顺序影响。
 * 成员事件（入群/退群）处理完仍然调 next()，不阻塞——否则云崽和其它插件收不到这些事件。
 * 我们自己发的欢迎/退群通知是独立消息，不会和别家的通知打架，同一件事最多两条播报。
 */
async function onEvent(event, next) {
  try {
    const name = String(event?.name ?? '');
    if (name === 'message.create' || name === 'private.message.create') {
      const stale = isStaleEvent(event);
      if (name === 'message.create') {
        rememberName(event.GuildId, event.UserId, event.UserName, event.UserAvatar);
        if (!stale) rememberRole(event.GuildId, event.UserId, event.Role || event.value?.author?.member_role);
        if (!stale) rememberSpeak(event.GuildId, event.UserId);
      }
      if (stale) return next();
      const original = event.MessageText;
      const route = event.__route;
      const hadRoute = Object.hasOwn(event, '__route');
      const legacy = acceptsLegacy(COMMAND_PREFIX.test(commandClause(original)));
      const fixed = normalizeCommandText(original, COMMAND_WORDS, COMMAND_PREFIXES, legacy ? aliases : undefined);
      try {
        if (fixed !== original) {
          event.MessageText = fixed;
          if (route && typeof route === 'object') event.__route = { ...route, text: fixed };
        }
        if (!(await handleAnswer(event)) && !(await maybeSilentCommand(event))) {
          const handled = await router.dispatch(event);
          if (!handled?.matched) await guard(event, noop);
        }
      } finally {
        // 框架匹配后会替换整个 __route，不能只恢复旧对象上的 text。
        if (event.MessageText !== original) event.MessageText = original;
        if (hadRoute) event.__route = route;
        else delete event.__route;
      }
    } else if (name.includes('interaction')) {
      if (!isStaleEvent(event)) await onButton(event, noop);
    } else if (name === 'notice.create') {
      if (event._tag === 'GROUP_MEMBER_ROLE_CHANGE' || event.Notice?.type === 'member-role') {
        if (!isStaleEvent(event) && event.GuildId) {
          rememberRole(
            event.GuildId,
            event.MemberId || event.value?.member_openid,
            event.Role || event.value?.member_role || event.Notice?.role
          );
          clearMemberCache(event.GuildId);
        }
      } else await onJoinRequest(event, noop);
    } else if (name === 'member.add') {
      if (isStaleEvent(event)) return next();
      logInfo(`收到成员事件 member.add（群=${event.GuildId}）`);
      rememberName(event.GuildId, event.UserId, event.UserName, event.UserAvatar);
      await onMemberAdd(event);
    } else if (name === 'member.remove') {
      if (isStaleEvent(event)) return next();
      logInfo(`收到成员事件 member.remove（群=${event.GuildId}）`);
      await leaveNotice(event);
    }
  } catch (err) {
    logError('事件处理失败', err);
  }
  return next();
}

export const middlewareRouter = defineMiddleware([
  { selects: [...ALL_EVENTS], regular: /[\s\S]*/, handler: () => Promise.resolve(onEvent) }
]);
