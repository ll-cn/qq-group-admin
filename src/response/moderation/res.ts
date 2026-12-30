import { sendList } from '@src/response/cards/send';
import { report } from '@src/response/cards/report';
import { bound } from '@src/response/cards/actions';
import { lookupAvatar, lookupName } from '@src/infrastructure/storage/nickname';
import { panel, members, home, muted, command } from '@src/response/cards/keyboard';
import { getConfig } from '@src/app/config';
import { moderateBatch } from '@src/features/moderation/actions';
import { botRole, muteState, setAllMute } from '@src/infrastructure/platform/guild';
import { reply } from '@src/infrastructure/platform/message';
import { guildId, readArgs } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
import { pickDuration, resolveTargets } from '@src/services/target';
import { formatDuration } from '@src/shared/util';
/** 禁言 / 解禁 */
export async function punish(unban: boolean) {
  if (!(await requireAdmin())) return;

  const rawArgs = readArgs();
  const duration = unban ? { seconds: 0, rest: rawArgs } : pickDuration(rawArgs);
  const gid = guildId();

  const { targets, error } = await resolveTargets(gid, duration.rest);
  if (error) return reply(error);

  const role = await botRole();
  if (role.ok && role.role === 'member') {
    return reply('我在这个群里还不是管理员，禁言会被官方接口直接拒。请先把我设成群管理员。');
  }

  return muteTargets(targets, unban, duration.seconds);
}
type Targets = { userId: string; name: string }[];
function subject(targets: Targets) {
  const { userId, name } = targets[0];
  return targets.length > 1
    ? { name: '批量处理 · ' + targets.length + ' 人' }
    : { name: lookupName(guildId(), userId) || name, avatar: lookupAvatar(guildId(), userId) };
}
function errorsOf(failed: { name: string; reason: string }[]) {
  return failed.map(x => '失败：' + x.name + '（' + x.reason + '）');
}
async function muteTargets(targets: Targets, unban: boolean, seconds: number) {
  const gid = guildId();
  targets = targets.map(t => ({ ...t, name: lookupName(gid, t.userId) || t.name }));
  const { done, failed } = await moderateBatch(gid, targets, unban ? { kind: 'unmute' } : { kind: 'mute', seconds });
  const lines = errorsOf(failed);
  if (!done.length) return reply(lines.join('\n') || '没有可处理的对象');
  if (!unban) lines.unshift('禁言时长：' + formatDuration(seconds));
  let verified = 0;
  let checked = false;
  if (getConfig().verifyAfterMute) {
    const state = await muteState();
    if (!state.ok) lines.push('校验不可用：' + state.reason);
    else {
      checked = true;
      const active = new Map((state.members ?? []).map(x => [x.userId, x]));
      for (const item of done) {
        const match = active.get(item.userId);
        if (Boolean(match) === unban) {
          lines.push('状态未变：' + item.name + '（可能是群主或管理员）');
          continue;
        }
        verified++;
        if (targets.length > 1) lines.push('已生效：' + item.name);
        else if (match?.expiresAt) lines.push('解除时间：' + new Date(match.expiresAt).toLocaleString('zh-CN', { hour12: false }));
      }
    }
  }
  if (targets.length > 1 && !checked) lines.push('已提交：' + done.map(x => x.name).join('、'));
  const buttons = [muted, panel];
  if (!unban && targets.length === 1) buttons.unshift(bound('解禁', () => muteTargets(done, true, 0)));
  return report(
    {
      title: unban ? '解除禁言' : '成员禁言',
      accent: unban ? 'green' : 'orange',
      subtitle: verified === targets.length ? '生效校验：确认生效' : '请求已提交 · 请核对生效状态',
      ...subject(targets),
      lines,
      counts:
        targets.length > 1
          ? [
              ['已提交', done.length],
              ['已确认', verified],
              ['失败', failed.length]
            ]
          : undefined
    },
    [buttons]
  );
}

/** 禁言状态 */
export async function muteStatus() {
  if (!(await requireAdmin())) return;
  const state = await muteState();
  if (!state.ok) return reply(`查不到禁言状态：${state.reason}`);
  const lines = [];
  const mode = state.global?.mode ?? 'none';
  lines.push(`全员：${mode === 'always' ? '禁言中' : mode === 'schedule' ? '定时禁言' : '未开启'}`);
  const list = state.members ?? [];
  if (!list.length) lines.push('成员禁言：暂无');
  else {
    lines.push(`成员禁言（${list.length} 人）：`);
    for (const item of list.slice(0, 20)) {
      const name = item.userName || item.userId?.slice(0, 8) || '未知';
      const left = item.expiresAt ? Math.max(0, Math.round((new Date(item.expiresAt).getTime() - Date.now()) / 1000)) : 0;
      lines.push(`· ${name} 剩 ${formatDuration(left)}`);
    }
    if (list.length > 20) lines.push(`…还有 ${list.length - 20} 人`);
  }
  await sendList('禁言状态', '当前群聊限制', lines, [[members, panel, home]]);
}

/** 全员禁言 */
export async function allMute(enable) {
  if (!(await requireAdmin())) return;
  const res = await setAllMute(guildId(), enable);
  if (!res.ok) return reply(`设置失败：${res.reason}`);
  return report(
    {
      title: enable ? '全员禁言' : '全员解禁',
      subtitle: '全群批量操作',
      accent: enable ? 'red' : 'green',
      name: '已提交 ' + res.count + ' 位成员',
      lines: [enable ? '限制时长：30 天' : '操作：解除发言限制', '范围：本次获取的非机器人成员']
    },
    [[command(enable ? '全员解禁' : '全员禁言', enable ? '/群管解除全员禁言' : '/群管全员禁言', true), muted], [panel]]
  );
}

/** 踢人 / 拉黑 / 解除拉黑 */
export async function memberAction(kind: 'kick' | 'ban' | 'unban') {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const { targets, error } = await resolveTargets(gid, readArgs());
  if (error) return reply(error);

  return manageTargets(targets, kind);
}
async function manageTargets(targets: Targets, kind: 'kick' | 'ban' | 'unban') {
  targets = targets.map(t => ({ ...t, name: lookupName(guildId(), t.userId) || t.name }));
  const { done, failed } = await moderateBatch(guildId(), targets, { kind });
  const lines = errorsOf(failed);
  if (!done.length) return reply(lines.join('\n') || '没有可处理的对象');
  if (targets.length > 1) lines.unshift('成功：' + done.map(x => x.name).join('、'));
  const buttons = [kind === 'kick' ? members : command('黑名单', '/群管黑名单', true), panel];
  if (kind === 'ban' && targets.length === 1) buttons.unshift(bound('解除拉黑', () => manageTargets(done, 'unban')));
  return report(
    {
      title: { kick: '移出成员', ban: '拉黑成员', unban: '解除拉黑' }[kind],
      subtitle: failed.length ? '部分完成' : { kick: '已移出群', ban: '已移出并拉黑', unban: '已解除拉黑' }[kind],
      ...subject(targets),
      accent: kind === 'unban' ? 'blue' : 'red',
      counts:
        targets.length > 1
          ? [
              ['成功', done.length],
              ['失败', failed.length]
            ]
          : undefined,
      lines
    },
    [buttons]
  );
}
