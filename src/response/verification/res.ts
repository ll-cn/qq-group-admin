import { sendList } from '@src/response/cards/send';
import { report } from '@src/response/cards/report';
import { command, input, verification, requests } from '@src/response/cards/keyboard';
import { releaseVerification, listPending, startVerify } from '@src/features/verification/session';
import { compat } from '@src/infrastructure/platform/fields';
import { memberInfo } from '@src/infrastructure/platform/members';
import { reply } from '@src/infrastructure/platform/message';
import { bumpStats, getGroup, setGroupVerify } from '@src/infrastructure/storage/groups';
import { lookupName } from '@src/infrastructure/storage/nickname';
import { event, guildId, readArgs } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
import { resolveTargets } from '@src/services/target';
import { formatDuration } from '@src/shared/util';
/** ==================== 进群验证 ==================== */

const VERIFY_ON = ['开', '开启', 'on', '1', 'true', '启用'];
const VERIFY_OFF = ['关', '关闭', 'off', '0', 'false', '禁用'];

function verifySummary(gid) {
  const group = getGroup(gid);
  const v = group.verify;
  const remind = v.remindSeconds > 0 && v.timeout > v.remindSeconds ? `${v.remindSeconds} 秒` : '关';
  return [
    `进群验证：${v.enabled ? '开' : '关'}`,
    `点选验证：从 ${v.choiceCount} 个字符中选出 ${v.choiceTargets} 个｜答错上限 ${v.times} 次｜超时 ${formatDuration(v.timeout)}`,
    `延迟发送 ${v.delaySeconds} 秒｜到期前提醒：${remind}`,
    `验证期间禁言：${v.muteDuring ? '开' : '关'}｜群管理跳过验证：${v.blockAdmins ? '是' : '否'}`
  ].join('\n');
}

const settings = command('验证设置', '/进群验证', true);
function verifyView(gid, updated = false) {
  const enabled = getGroup(gid).verify.enabled;
  return sendList('进群验证', updated ? '设置已更新' : '本群验证设置', verifySummary(gid).split('\n'), [
    [command(enabled ? '关闭验证' : '开启验证', enabled ? '/群管关闭验证' : '/群管开启验证', true), verification],
    [input('重新验证', '/群管重新验证'), requests]
  ]);
}
/** /进群验证 [开|关] */
export async function verifySetting() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const word = String(readArgs()[0] ?? '').toLowerCase();
  if (!word) return verifyView(gid);
  if (VERIFY_ON.includes(word) || VERIFY_OFF.includes(word)) return toggleVerify(VERIFY_ON.includes(word));
  return reply('用法：/进群验证 ｜ /进群验证 开 ｜ /进群验证 关');
}

/** /群管开启验证 或 /群管关闭验证：与上面等价，方便和椰奶的用法保持一致 */
export async function toggleVerify(enable) {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const current = getGroup(gid).verify.enabled;
  if (enable === current) return reply(`本群验证已经是${enable ? '开启' : '关闭'}状态。`);
  setGroupVerify(gid, enable);
  return verifyView(gid, true);
}

/** /群管验证状态：当前开关、参数、正在验证中的人 */
export async function verifyStatus() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const rows = verifyList(gid);
  const lines = verifySummary(gid).split('\n');
  if (!rows.length) lines.push('', '当前没有正在验证的成员。');
  else {
    lines.push('', `正在验证（${rows.length} 人）：`);
    for (const row of rows.slice(0, 15)) {
      const left = Math.max(0, Math.round((row.expireAt - Date.now()) / 1000));
      lines.push(`· ${row.name} 剩 ${formatDuration(left)}，还有 ${row.remainTimes} 次机会`);
    }
  }
  if (rows.length > 15) lines.push(`还有 ${rows.length - 15} 人未显示。`);
  await sendList('验证状态', '入群验证设置与进度', lines, [
    [settings, command('刷新', '/群管验证状态', true)],
    [input('重新验证', '/群管重新验证'), input('放行', '/群管绕过验证')]
  ]);
}

/** /群管重新验证 @他：给指定成员重新走一次验证（已在验证中的会先作废） */
export async function reverify() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  if (!getGroup(gid).verify.enabled) return reply('本群还没开启进群验证，先发「/群管开启验证」。');
  const { targets, error } = await resolveTargets(gid, readArgs());
  if (error) return reply(error);
  if (targets.length > 1) return reply('一次只能重新验证一个人。');
  const target = targets[0];
  if (target.userId === String(event()?.UserId ?? '')) return reply('不能对自己发起验证。');

  const role = await memberInfo(gid, target.userId);
  const targetRole = String(role.data?.Role ?? compat(role.data)?.role ?? '');
  if (targetRole === 'admin' || targetRole === 'owner') return reply('该成员是群主或管理员，不能验证。');

  await releaseVerification(gid, target.userId);
  const evt = {
    name: 'member.add',
    GuildId: gid,
    UserId: target.userId,
    UserName: target.name,
    Role: targetRole
  };
  const res = await startVerify(evt);
  if (!res.ok) return reply(`发起验证失败：${res.reason}`);
  bumpStats(gid, 'verified');
}

/** /群管绕过验证 @他：直接放行，不再等了 */
export async function bypassVerify() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const { targets, error } = await resolveTargets(gid, readArgs());
  if (error) return reply(error);
  if (targets.length > 1) return reply('一次只能放行一个人。');
  const target = targets[0];
  if (!(await releaseVerification(gid, target.userId))) return reply('该成员当前不在验证中，无需绕过。');
  const name = lookupName(gid, target.userId) || target.name || '该成员';
  return report({ title: '验证放行', name, subtitle: '已放行 · 验证流程结束', lines: [], accent: 'green' }, [[verification, settings]]);
}

/** 待验证列表：带上昵称，方便管理页直接看 */
function verifyList(gid) {
  return listPending(gid).map(item => ({
    ...item,
    name: lookupName(gid, item.userId) || String(item.userId).slice(0, 8)
  }));
}
