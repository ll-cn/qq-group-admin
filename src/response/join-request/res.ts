import { report } from '@src/response/cards/report';
import { withActor, reply } from '@src/infrastructure/platform/message';
import { command, requests, verification, panel, home } from '@src/response/cards/keyboard';
import { sendCard, sendList } from '@src/response/cards/send';
import { getConfig } from '@src/app/config';
import { decide, pendingMap } from '@src/features/join-request/decision';
import { joinPolicies, joinRequests, setJoinPolicy } from '@src/infrastructure/platform/requests';
import { lookupName, lookupAvatar, rememberName } from '@src/infrastructure/storage/nickname';
import { guildId, readArgs } from '@src/services/context';
import { canApprove, requireAdmin, requireOwner, sayTo } from '@src/services/permission';
import { describe, logInfo } from '@src/shared/util';
/** 入群申请列表 */
export async function joinList() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const want = Number(readArgs()[0]);
  const limit = Number.isFinite(want) && want > 0 ? Math.min(Math.floor(want), 50) : 10;
  const res = await joinRequests(limit);
  if (!res.ok) return reply(`拉不到入群申请：${res.reason}\n这个接口同样要求机器人是群管理员。`);
  if (!res.items.length) {
    pendingMap.delete(gid);
    return sendList('入群申请', '待处理 0 人', ['当前没有待审批的入群申请。'], [[requests, verification, panel, home]]);
  }
  const snapshot = [...res.items];
  pendingMap.set(gid, snapshot);
  for (const item of res.items) rememberName(gid, item.userId, item.userName);
  const cell = text =>
    String(text ?? '')
      .replace(/\|/g, '／')
      .replace(/\s+/g, ' ')
      .trim() || '—';
  const detail = (item: (typeof res.items)[number]) =>
    [item.verification?.message, item.risk && `风险提示：${item.risk}`].filter(Boolean).join('\n');
  const lines = [`**待审批 ${res.items.length} 人**`, ''];
  lines.push('| # | 昵称 | 验证信息 | 来源 |');
  lines.push('| - | - | - | - |');
  res.items.forEach((item, index) => {
    const name = item.userName || String(item.userId ?? '').slice(0, 8);
    const verify = detail(item);
    const source = item.source === 'invited' ? '被邀请' : '主动申请';
    lines.push(`| ${index + 1} | ${cell(name)} | ${cell(verify)} | ${cell(source)} |`);
  });

  const rows = res.items.slice(0, 5).map((item, index) => [
    { title: `通过 ${index + 1}`, data: `join_ok:${item.id}:${item.userId}`, permission: { type: 1 } },
    { title: `拒绝 ${index + 1}`, data: `join_no:${item.id}:${item.userId}`, permission: { type: 1 } }
  ]);
  if (res.items.length > 5) lines.push('', '超过 5 人时按钮只覆盖前 5 位，其余用 /群管同意 序号');
  lines.push('', '也可以直接发：/群管同意 序号 ｜ /群管拒绝 序号 [理由]。');
  const entries = res.items.map(item => ({
    name: cell(item.userName || item.userId?.slice(0, 8)),
    source: item.source === 'invited' ? '被邀请' : '主动申请',
    detail: item.verification?.message || '暂无验证信息',
    risk: item.risk
  }));
  await sendCard({
    current: () => pendingMap.get(gid) === snapshot,
    card: {
      kind: 'applications',
      title: '入群申请',
      subtitle: `待处理 ${entries.length} 人`,
      entries
    },
    rows,
    requireButtons: true,
    fallback: lines.join('\n')
  });
}

/** 通过 / 拒绝入群申请（序号来自 /入群申请） */
export async function joinDecide(approve) {
  const mode = getConfig().joinRequest?.approval === 'owner' ? 'owner' : 'admin';
  if (mode === 'owner') {
    if (!(await requireOwner())) return reply('这个操作只有机器人主人或群主能做。');
  } else if (!(await requireAdmin())) {
    return reply('这个指令只有群管理员能用。');
  }
  const gid = guildId();
  const args = readArgs();
  const index = Number(args[0]);
  const list = pendingMap.get(gid);
  if (!list?.length) return reply('先发「/入群申请」拉一次列表，再按序号审批。');
  if (!Number.isInteger(index) || index < 1 || index > list.length) return reply(`序号要在 1-${list.length} 之间`);
  const target = list[index - 1];
  if (!target) return reply('这条申请已处理，请发「/入群申请」刷新列表。');
  const reason = args.slice(1).join(' ').trim();
  const res = await decide(gid, { userId: target.userId, requestId: target.id, approve, reason: approve ? undefined : reason });
  if (!res.ok) return reply(`审批失败：${describe(res.result)}`);

  return outcome(approve, target.userId, target.userName, reason);
}

function outcome(approve: boolean, uid: string, name?: string, reason?: string) {
  return report(
    {
      title: '审批结果',
      subtitle: approve ? '已通过入群申请' : '已拒绝入群申请',
      accent: approve ? 'green' : 'red',
      name: name || lookupName(guildId(), uid) || uid.slice(0, 8),
      avatar: lookupAvatar(guildId(), uid),
      lines: !approve && reason ? ['拒绝理由：' + reason] : []
    },
    [[command('继续审批', '/入群申请', true), command('审批设置', '/群管自动审批', true)]]
  );
}
function policy(enabled: boolean, subtitle: string, id?: string, remark?: string) {
  return report(
    {
      title: '自动审批',
      subtitle,
      name: enabled ? '自动审批已开启' : '自动审批已关闭',
      accent: enabled ? 'green' : 'blue',
      lines: [
        '手动审批权限：' + (getConfig().joinRequest.approval === 'owner' ? '群主或机器人主人' : '管理员、群主或机器人主人'),
        ...(remark ? ['备注：' + remark] : [])
      ]
    },
    [[command(enabled ? '关闭' : '开启', enabled ? '/群管自动审批 关' : '/群管自动审批 开', true), requests, panel]],
    id ? '策略 ID：' + id : undefined
  );
}
/** 入群自动审批策略（平台级，绑定到群 openid） */
export async function joinPolicy() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const word = (readArgs()[0] ?? '').toLowerCase();
  if (!word) {
    const res = await joinPolicies();
    if (!res.ok) return reply(`查不到审批策略：${res.reason}`);
    const hit = res.items.find(item => (item.guildIds ?? []).includes(gid));
    return policy(!!hit?.enabled, hit ? '本群审批策略' : '尚未设置独立策略', hit?.id, hit?.remark);
  }
  const enable = ['开', 'on', '开启', '1'].includes(word);
  const disable = ['关', 'off', '关闭', '0'].includes(word);
  if (!enable && !disable) return reply('用法：/群管自动审批 ｜ /群管自动审批 开 ｜ /群管自动审批 关');
  const res = await setJoinPolicy(gid, enable);
  if (!res.ok) return reply(`设置失败：${describe(res.result ?? res)}`);
  if (res.note) return reply(res.note);
  return policy(enable, '设置已更新', res.policy?.id, res.policy?.remark);
}

/** 从按钮 data 审批：join_ok:<requestId>:<openid>。按 joinRequest.approval 校验点击者身份，无权时静默 */
export async function decideFromButton(evt, key, approve) {
  const match = /^join_(ok|no):([^:\s]+):([^:\s]+)$/.exec(key);
  if (!match || !guildId() || (match[1] === 'ok') !== approve) return false;
  const [, , requestId, userId] = match;
  if (!(await canApprove(evt))) {
    const mode = getConfig().joinRequest?.approval === 'owner' ? 'owner' : 'admin';
    logInfo(`审批被拒：openid=${evt?.UserId}（门槛=${mode}），已静默忽略`);
    return true;
  }
  const res = await decide(guildId(), { userId, requestId, approve });
  if (!res.ok) {
    await sayTo(evt, `审批失败：${describe(res.result)}`);
    return true;
  }
  await withActor(evt.UserId, () => outcome(approve, userId));
  return true;
}
