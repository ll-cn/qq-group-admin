import { sendCard, sendList } from '@src/response/cards/send';
import { command, members as memberButton, panel, home } from '@src/response/cards/keyboard';
import { clearMemberCache, members } from '@src/infrastructure/platform/members';
import { reply } from '@src/infrastructure/platform/message';
import { bumpStats } from '@src/infrastructure/storage/groups';
import { lookupName } from '@src/infrastructure/storage/nickname';
import { flushSpeak, lastSpeakAt, speakSince } from '@src/infrastructure/storage/speak';
import { guildId } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
import { formatDate } from '@src/shared/date';
import { acceptsLegacy } from '@src/app/config';
import { COMMAND_PREFIX, commandClause, describe, isOk, logError } from '@src/shared/util';
import { useMember } from 'alemonjs';
/** ==================== 未发言查看 / 清理 ==================== */

const pendingCleanup = new Map();
const CLEANUP_TTL = 5 * 60 * 1000;
const KICK_BATCH = 20;

/** 解析未发言命令：返回 { days }，days 为空表示「从未发言」；不匹配返回 null */
export function parseSilentArgs(text) {
  const m = /^(?:查看|清理)(\d*)天?从?未发言(?:的人)?$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const days = m[1] ? Math.min(Math.floor(Number(m[1])), 3650) : null;
  return { days };
}

/** 这个人不能被自动处置：机器人自己 / 主人 / 配置管理员 / 群管理员群主 */
function isProtectedMember(item, _gid) {
  if (item?.IsBot || item?.IsMaster) return true;
  const uid = String(item?.UserId ?? '');
  if (!uid) return true;
  const role = String(item?.Role ?? '');
  return role === 'admin' || role === 'owner';
}

/**
 * 按口径筛出目标成员。
 * days=null 表示「从未发言」：查看时列出所有没说过话的；清理只清统计起点后入群的
 *   （这段历史的发言记录完整，不会误伤部署前就入群的老成员）。
 * days=N 表示「N 天没发言」：最后发言在 N 天前，或没发过言且入群超过 N 天；清理同样只清统计起点后入群的。
 */
function silentTargets(gid, days, items, { forClean = false } = {}) {
  const cutoff = days ? Date.now() - days * 86400 * 1000 : speakSince();
  const targets = [];
  for (const item of items) {
    if (isProtectedMember(item, gid)) continue;
    const uid = String(item.UserId ?? '');
    if (!uid) continue;
    const last = lastSpeakAt(gid, uid);
    const joined = item.JoinedAt ?? 0;
    if (days) {
      const silent = last !== undefined ? last < cutoff : joined < cutoff;
      if (silent && (!forClean || joined >= speakSince())) targets.push(item);
    } else if (!last) {
      if (!forClean || joined >= speakSince()) targets.push(item);
    }
  }
  return targets;
}

function memberLine(item, gid) {
  const name = item.UserName || lookupName(gid, item.UserId) || '未知昵称';
  return `${name}（${String(item.UserId).slice(0, 10)}…）入群 ${formatDate(item.JoinedAt)}`;
}

/** 预览文本：前 30 行 + 总数 */
function previewLines(items, gid, title) {
  const lines = [title, '', `共 ${items.length} 人` + (items.length > 30 ? '，以下展示前 30 人' : ''), ''];
  items.slice(0, 30).forEach((item, index) => lines.push(`${index + 1}. ${memberLine(item, gid)}`));
  return lines.join('\n');
}

/** /查看未发言的人 ｜ /查看N天未发言的人 */
export async function viewSilent(days) {
  const gid = guildId();
  const res = await members(gid, true);
  if (res.failed) return reply(`拉不到群成员列表：${res.reason}\n这个接口需要成员列表白名单权限（报 11253 就是没批）。`);

  const targets = silentTargets(gid, days, res.items);
  const scope = days ? `${days} 天未发言` : '进群后从未发言';
  if (!targets.length) return reply(`没有${scope}的成员。`);
  const since = formatDate(speakSince());
  const header = `**${scope}：${targets.length} 人**（发言统计自 ${since}，此前发言记录不在统计内）`;
  await sendList('未发言成员', scope, previewLines(targets, gid, header).replace(/\*\*/g, '').split('\n'), [[memberButton, panel, home]]);
}

/** /清理从未发言的人 ｜ /清理N天未发言的人：只预览，确认后才执行 */
export async function cleanSilent(days) {
  const gid = guildId();
  pendingCleanup.delete(gid);
  const res = await members(gid, true);
  if (res.failed) return reply(`拉不到群成员列表：${res.reason}\n这个接口需要成员列表白名单权限（报 11253 就是没批）。`);

  const targets = silentTargets(gid, days, res.items, { forClean: true });
  const scope = days ? `${days} 天未发言` : '从未发言';
  if (!targets.length) return reply(`没有符合清理条件（${scope}）的成员。`);
  pendingCleanup.set(gid, { days, targets: new Map(targets.map(item => [String(item.UserId), item.JoinedAt])), at: Date.now() });
  const header = `**准备清理${scope}的成员：${targets.length} 人**（尚未执行）`;
  const confirmCmd = days ? `/群管确认清理${days}天未发言的人` : '/群管确认清理从未发言的人';
  const preview = previewLines(targets, gid, header);
  const caption = `确认执行请发：${confirmCmd}\n取消请发：/群管取消清理（5 分钟内有效）`;
  const snapshot = pendingCleanup.get(gid);
  await sendCard({
    card: {
      kind: 'list',
      title: '清理预览',
      subtitle: `尚未执行 · 请核对名单后手动确认\n${confirmCmd}`,
      lines: preview.replace(/\*\*/g, '').split('\n')
    },
    rows: [[command('查看名单', days ? '/查看' + days + '天未发言的人' : '/查看从未发言的人', true), panel, home]],
    caption,
    fallback: preview + '\n\n' + caption,
    current: () => pendingCleanup.get(gid) === snapshot
  });
}

/** /群管确认清理…：真正踢人，每批 20 个 */
export async function confirmClean(days?: number | null) {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const pending = pendingCleanup.get(gid);
  if (!pending || Date.now() - pending.at > CLEANUP_TTL) {
    pendingCleanup.delete(gid);
    return reply('没有待确认的清理任务，或已超时。先发 /清理从未发言的人 生成预览。');
  }
  if (days !== undefined && days !== pending.days) return reply('确认的清理范围与预览不一致，请按预览中的指令确认。');
  pendingCleanup.delete(gid);
  const latest = await members(gid, true);
  if (latest.failed) return reply('无法重新核对成员，清理已取消。请重新生成预览。');
  flushSpeak();
  const eligible = new Set(
    silentTargets(gid, pending.days, latest.items, { forClean: true })
      .filter(item => pending.targets.get(String(item.UserId)) === item.JoinedAt)
      .map(item => String(item.UserId))
  );
  const targets = Array.from<string>(pending.targets.keys()).filter(uid => eligible.has(uid));
  let spared = pending.targets.size - targets.length;
  if (!targets.length) return reply('预览中的成员都已不符合清理条件，本次清理取消。');
  const [member] = useMember();
  let kicked = 0;
  let failed = 0;
  for (let index = 0; index < targets.length; index += KICK_BATCH) {
    const batch = targets.slice(index, index + KICK_BATCH);
    const chunk = batch.filter(uid => (lastSpeakAt(gid, uid) ?? 0) < pending.at);
    spared += batch.length - chunk.length;
    if (!chunk.length) continue;
    try {
      const result = await member.kickMany({ userIds: chunk, blacklist: false });
      if (isOk(result)) {
        kicked += chunk.length;
        bumpStats(gid, 'kicked', chunk.length);
      } else {
        failed += chunk.length;
        logError('批量清理失败', describe(result));
      }
    } catch (err) {
      failed += chunk.length;
      logError('批量清理失败', err);
    }
    if (index + KICK_BATCH < targets.length) await new Promise(resolve => setTimeout(resolve, 600));
  }
  clearMemberCache(gid);
  const suffix = spared > 0 ? `（${spared} 人已不符合清理条件，已自动豁免）` : '';
  await reply(`清理完成：移出 ${kicked} 人${failed ? `，失败 ${failed} 人` : ''}${suffix}。`);
}

/** /群管取消清理 */
export async function cancelClean() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  if (!pendingCleanup.has(gid)) return reply('当前没有待确认的清理任务。');
  pendingCleanup.delete(gid);
  await reply('已取消本次清理。');
}

/** 中间件入口：匹配未发言相关命令返回 true（已处理），否则 false 交回路由 */
export async function maybeSilentCommand(event) {
  const raw = commandClause(event?.MessageText);
  let stripped = raw.replace(COMMAND_PREFIX, '').trimStart();
  if (/^群管(?:确认|取消)清理/.test(stripped)) stripped = stripped.slice(2);
  else if (/^(?:确认|取消)清理/.test(stripped) && !acceptsLegacy(COMMAND_PREFIX.test(raw))) return false;
  if (!stripped) return false;
  try {
    const confirm = stripped.startsWith('确认') ? parseSilentArgs(stripped.slice(2)) : null;
    if (stripped === '确认清理' || (stripped.startsWith('确认清理') && confirm)) {
      await confirmClean(confirm ? confirm.days : undefined);
      return true;
    }
    if (stripped === '取消清理' || (stripped.startsWith('取消清理') && parseSilentArgs(stripped.slice(2)))) {
      await cancelClean();
      return true;
    }
    const parsed = parseSilentArgs(stripped);
    if (!parsed) return false;
    if (!(await requireAdmin())) return true;
    if (stripped.startsWith('查看')) await viewSilent(parsed.days);
    else await cleanSilent(parsed.days);
    return true;
  } catch (err) {
    logError('未发言命令处理失败', err);
    return false;
  }
}

export function resetCleanup() {
  pendingCleanup.clear();
}
