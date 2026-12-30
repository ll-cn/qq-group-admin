import { sendList } from '@src/response/cards/send';
import { panel, members, home } from '@src/response/cards/keyboard';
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
  const config = getConfig();
  const rawArgs = readArgs();
  const duration = unban ? { seconds: 0, rest: rawArgs } : pickDuration(rawArgs);
  const gid = guildId();

  const { targets, error } = await resolveTargets(gid, duration.rest);
  if (error) return reply(error);

  const role = await botRole();
  if (role.ok && role.role === 'member') {
    return reply('我在这个群里还不是管理员，禁言会被官方接口直接拒。请先把我设成群管理员。');
  }

  const { done, failed } = await moderateBatch(gid, targets, unban ? { kind: 'unmute' } : { kind: 'mute', seconds: duration.seconds });
  await reply(await buildReport({ unban, seconds: duration.seconds, done, failed, verify: config.verifyAfterMute }));
}

/** 处置结果 + 生效校验 */
async function buildReport({ unban, seconds, done, failed, verify }) {
  const lines = [];
  if (done.length) lines.push(`${unban ? '已解除禁言' : `已禁言 ${formatDuration(seconds)}`}：${done.map(item => item.name).join('、')}`);
  if (failed.length) lines.push(`失败：${failed.map(item => `${item.name}（${item.reason}）`).join('；')}`);
  if (!done.length || !verify) return lines.join('\n') || '没有可处理的对象';

  const state = await muteState();
  if (!state.ok) {
    lines.push(`生效校验没做成：${state.reason}`);
    return lines.join('\n');
  }
  const muted = new Set((state.members ?? []).map(item => item.userId));
  const wrong = done.filter(item => (unban ? muted.has(item.userId) : !muted.has(item.userId)));
  if (!wrong.length) lines.push('生效校验：确认生效');
  else lines.push(`生效校验：${wrong.map(item => item.name).join('、')} 状态没变，对方可能是管理员或群主（官方不允许处置）`);
  return lines.join('\n');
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
  await reply(enable ? '已开启全员禁言。' : '已解除全员禁言。');
}

/** 踢人 / 拉黑 / 解除拉黑 */
export async function memberAction(kind: 'kick' | 'ban' | 'unban') {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const { targets, error } = await resolveTargets(gid, readArgs());
  if (error) return reply(error);

  const { done, failed } = await moderateBatch(gid, targets, { kind });
  const label = kind === 'kick' ? '已移出群' : kind === 'ban' ? '已移出并拉黑' : '已解除拉黑';
  const lines = [];
  if (done.length) lines.push(`${label}：${done.map(item => item.name).join('、')}`);
  if (failed.length) lines.push(`失败：${failed.map(item => `${item.name}（${item.reason}）`).join('；')}`);
  await reply(lines.join('\n') || '没有可处理的对象');
}
