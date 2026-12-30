import { sendCard, sendList } from '@src/response/cards/send';
import { profile } from '@src/response/cards/report';
import { command, members, rankRows, rank, panel, home } from '@src/response/cards/keyboard';
import { compat } from '@src/infrastructure/platform/fields';
import { groupInfo } from '@src/infrastructure/platform/guild';
import { memberInfo, mentions } from '@src/infrastructure/platform/members';
import { reply } from '@src/infrastructure/platform/message';
import { lookupAvatar, lookupName } from '@src/infrastructure/storage/nickname';
import { speakDormant, speakSince, speakWindow } from '@src/infrastructure/storage/speak';

import { guildId, readArgs } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
import { formatDate } from '@src/shared/date';
import { isOpenId } from '@src/shared/util';
/** ==================== 发言榜 / 潜水榜 / 查昵称 ==================== */

/** 榜单用的天数：参数缺省或非法时用 fallback，最大 365 天 */
function boardDays(fallback) {
  const raw = Number(readArgs()[0]);
  if (!Number.isFinite(raw) || raw <= 0) return fallback;
  return Math.min(Math.floor(raw), 365);
}

function clockText(ms) {
  const d = new Date(ms);
  const pad = value => String(value).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function nameCell(gid, userId) {
  const name = lookupName(gid, userId) || String(userId).slice(0, 8);
  return String(name).replace(/\|/g, '／').replace(/\s+/g, ' ').trim();
}

function boardTable(gid, rows, countTitle) {
  const lines = [`| # | 昵称 | ${countTitle} | 最后发言 |`, '| - | - | - | - |'];
  rows.forEach((row, index) => {
    lines.push(`| ${index + 1} | ${nameCell(gid, row.userId)} | ${row.count} | ${clockText(row.last)} |`);
  });
  return lines.join('\n');
}

/** /群管发言榜 [天数]：最近 N 天发过言的人，按累计次数排序（优先出图，失败退回表格） */
export async function speakBoard() {
  const gid = guildId();
  const days = boardDays(7);
  const all = speakWindow(gid, days);
  const since = formatDate(speakSince());
  if (!all.length) return sendList('发言榜', '暂无记录', [`最近 ${days} 天没有发言记录（统计自 ${since}）。`], rankRows);

  const total = all.reduce((sum, item) => sum + item.count, 0);
  const max = all[0]?.count || 1;
  const rows = all.slice(0, 10).map((item, index) => ({
    rank: index + 1,
    name: lookupName(gid, item.userId) || String(item.userId).slice(0, 8),
    avatar: lookupAvatar(gid, item.userId),
    count: item.count,
    percent: total ? `${((item.count / total) * 100).toFixed(1)}%` : '0%',
    barPercent: (item.count / max) * 100,
    last: clockText(item.last)
  }));

  let groupName = '本群';
  try {
    const info = await groupInfo();
    if (info.ok) groupName = info.data?.GuildName ?? compat(info.data)?.UserName ?? groupName;
  } catch {}

  await sendCard({
    card: {
      kind: 'rank',
      title: '发言榜',
      subtitle: `${groupName} · 近 ${days} 天活跃成员 · 累计 ${total} 次\n统计自 ${since}`,
      rows,
      total
    },
    rows: rankRows,
    fallback: `**发言榜 · 最近 ${days} 天**（按累计发言次数，统计自 ${since}）\n\n${boardTable(gid, all.slice(0, 10), '次数')}`
  });
}

const dormantRows = [[1, 7, 30].map(n => command(n + '天', '/群管潜水榜 ' + n, true)), [rank, panel, home]];
/** /群管潜水榜 [天数]：有发言记录但最近 N 天没说话的人 */
export async function dormantBoard() {
  const gid = guildId();
  const days = boardDays(7);
  const rows = speakDormant(gid, days, 10);
  if (!rows.length) return sendList('潜水榜', '暂无记录', [`没有超过 ${days} 天没发言的人（只统计有发言记录的成员）。`], dormantRows);
  await sendList(
    '潜水榜',
    `超过 ${days} 天未发言 · 仅统计有发言记录的成员`,
    rows.map((row, i) => `${i + 1}. ${nameCell(gid, row.userId)}   ·   累计 ${row.count} 次   ·   ${clockText(row.last)}`),
    dormantRows
  );
}

/** /群管查昵称 @某人 ｜ /群管查昵称 <openid> */
export async function whoIs() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  let userId = '';
  let viaMention = false;
  for (const item of await mentions()) {
    if (item?.UserId) {
      userId = String(item.UserId);
      viaMention = true;
      break;
    }
  }
  if (!userId) {
    const raw = String(readArgs()[0] ?? '')
      .replace(/^[@＠]/, '')
      .trim();
    if (isOpenId(raw)) userId = raw;
  }
  if (!userId) return reply('用法：/群管查昵称 @某人 ｜ /群管查昵称 <openid>');

  const local = lookupName(gid, userId);
  const info = await memberInfo(gid, userId);
  const remote = compat(info.data);
  const name = remote.UserName || remote.Nickname || remote.userName || remote.username || local || '';
  const role = remote.Role || remote.role || remote.member_role || '';

  const lines: string[] = [];
  if (local && name && local !== name) lines.push(`本地记录的名字：${local}`);
  if (viaMention) lines.push('来源：消息里的 @ 提及');
  if (!info.ok) {
    lines.push('', `平台接口查询失败：${info.reason}`);
    lines.push('（成员信息接口是内邀白名单，没批时只能显示本地记录过的名字）');
  }
  await profile(userId, name, role, lines, [[members, rank]]);
}
