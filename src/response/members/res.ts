import { sendList } from '@src/response/cards/send';
import { panel, info as groupButton, home, rank, members as memberButton, muted } from '@src/response/cards/keyboard';
import { compat } from '@src/infrastructure/platform/fields';
import { botRole, groupInfo, muteState } from '@src/infrastructure/platform/guild';
import { blacklist, members } from '@src/infrastructure/platform/members';
import { recall, reply } from '@src/infrastructure/platform/message';
import { getGroup } from '@src/infrastructure/storage/groups';
import { guildId, readArgs } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
/** 黑名单 */
export async function banList() {
  if (!(await requireAdmin())) return;
  const res = await blacklist();
  if (!res.ok) return reply(`查不到黑名单：${res.reason}`);
  if (!res.items.length) return sendList('黑名单', '已拉黑成员', ['黑名单是空的。'], [[memberButton, panel, home]]);
  const lines = [`黑名单（${res.items.length} 人）：`];
  for (const item of res.items.slice(0, 20)) lines.push(`· ${item.userName || item.userId?.slice(0, 8)}`);
  if (res.items.length > 20) lines.push(`…还有 ${res.items.length - 20} 人`);
  await sendList('黑名单', '已拉黑成员', lines, [[memberButton, panel, home]]);
}

/** 群成员 */
export async function memberList() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const withOpenId = readArgs().some(arg => /^(openid|id|完整)$/i.test(arg));
  const res = await members(gid, withOpenId);
  if (!res.items.length) return reply(`拉不到群成员列表：${res.reason}\n这个接口需要白名单权限，拉不到时可以直接用 openid 指定对象。`);
  const lines = [`群成员（已取 ${res.items.length} 人${withOpenId ? '，含 openid' : ''}）：`];
  res.items.slice(0, 25).forEach((item, index) => {
    const role = item.Role === 'owner' ? ' [群主]' : item.Role === 'admin' ? ' [管理]' : '';
    lines.push(`${index + 1}. ${item.UserName || '（无昵称）'}${role}${withOpenId && item.UserId ? ` ${item.UserId}` : ''}`);
  });
  if (res.items.length > 25) lines.push(`…还有 ${res.items.length - 25} 人`);
  if (!withOpenId) lines.push('要完整 openid 请发「/群成员 openid」');
  if (withOpenId) return reply(lines.join('\n'));
  await sendList('群成员', '序号可用于指定成员', lines, [[groupButton, rank, panel]]);
}

/** 群信息 */
export async function info() {
  const gid = guildId();
  const group = getGroup(gid);
  const lines = [];
  const res = await groupInfo();
  if (res.ok) {
    const data = compat(res.data);
    lines.push(`群名：${data.GuildName ?? data.groupName ?? data.name ?? '未知'}`);
    const count = data.MemberCount ?? data.memberCount;
    if (count != null) lines.push(`人数：${count}`);
  } else {
    lines.push(`群信息：${res.reason}`);
  }
  const role = await botRole();
  lines.push(`我的身份：${role.ok ? roleText(role.role) : `查询失败（${role.reason}）`}`);
  const state = await muteState();
  lines.push(`全员禁言：${state.ok ? (state.global?.mode === 'always' ? '开' : '关') : '查不到'}`);
  lines.push(`自动群管：${group.auto.enabled ? '开' : '关'}`);
  lines.push(`本群累计：禁言 ${group.stats.muted ?? 0} 次、移出 ${group.stats.kicked ?? 0} 次`);
  await sendList('群信息', '当前群聊概览', lines, [
    [memberButton, rank, panel],
    [muted, home]
  ]);
}

function roleText(role) {
  if (role === 'owner') return '群主';
  if (role === 'admin') return '管理员';
  if (role === 'member') return '普通成员（没有管理权限）';
  return role || '未知';
}

/** 撤回自己上一条消息 */
export async function recallSelf() {
  if (!(await requireAdmin())) return;
  const ok = await recall();
  if (!ok) await reply('撤回失败。官方接口只能撤回我自己发的消息。');
}
