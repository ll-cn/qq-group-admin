import { sendCard, sendList } from '@src/response/cards/send';
import { policyRows } from '@src/response/cards/keyboard';
import { getConfig } from '@src/app/config';
import { clearMemberCache } from '@src/infrastructure/platform/members';
import { reply } from '@src/infrastructure/platform/message';
import { getGroup, saveGroup } from '@src/infrastructure/storage/groups';
import { guildId, readArgs } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
import { clampSeconds } from '@src/services/target';
import { formatDuration } from '@src/shared/util';
/** 自动群管开关 */
export async function toggleAuto() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const group = getGroup(gid);
  const word = (readArgs()[0] ?? '').toLowerCase();
  if (!word) {
    return sendList(
      '自动群管',
      '当前群聊策略',
      [
        `自动群管：${group.auto.enabled ? '开' : '关'}`,
        `违禁词：${group.auto.words.length} 个`,
        `刷屏阈值：${group.auto.floodSeconds} 秒内超过 ${group.auto.floodCount} 条`,
        '发送「/群管开关 开」或「/群管开关 关」切换。'
      ],
      policyRows
    );
  }
  const enable = ['开', 'on', '开启', '1', 'true'].includes(word);
  const disable = ['关', 'off', '关闭', '0', 'false'].includes(word);
  if (!enable && !disable) return reply('用法：/群管开关 开 ｜ /群管开关 关');
  const next = saveGroup(gid, { auto: { enabled: enable } });
  await reply(`自动群管已${next.auto.enabled ? '开启' : '关闭'}。`);
}

/** 违禁词管理 */
export async function badWords() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const group = getGroup(gid);
  const args = readArgs();
  const action = args[0] ?? '';
  const value = args.slice(1).join(' ').trim();

  if (!action) {
    const words = group.auto.words;
    const lines = [words.join('、') || '违禁词是空的。', '添加：/群管违禁词 添加 词', '删除：/群管违禁词 删除 词'];
    return sendCard({
      card: { kind: 'list', title: '违禁词', subtitle: `共 ${words.length} 个`, lines, words },
      rows: policyRows,
      fallback: ['违禁词', ...lines].join('\n')
    });
  }
  if (action === '添加' || action === 'add') {
    if (!value) return reply('用法：/群管违禁词 添加 关键词');
    if (group.auto.words.includes(value)) return reply(`「${value}」已经在列表里了。`);
    const words = [...group.auto.words, value];
    saveGroup(gid, { auto: { words } });
    return reply(`已添加违禁词「${value}」，当前 ${words.length} 个。`);
  }
  if (action === '删除' || action === 'del' || action === 'remove') {
    if (!value) return reply('用法：/群管违禁词 删除 关键词');
    const words = group.auto.words.filter(word => word !== value);
    saveGroup(gid, { auto: { words } });
    return reply(`已删除「${value}」，当前 ${words.length} 个。`);
  }
  if (action === '清空' || action === 'clear') {
    saveGroup(gid, { auto: { words: [] } });
    return reply('违禁词已清空。');
  }
  return reply('用法：/群管违禁词 ｜ /群管违禁词 添加 词 ｜ /群管违禁词 删除 词 ｜ /群管违禁词 清空');
}

/** 刷屏阈值设置 */
export async function floodSetting() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const group = getGroup(gid);
  const numbers = readArgs()
    .map(arg => Number(arg))
    .filter(num => Number.isFinite(num) && num >= 0);
  if (numbers.length < 2) {
    const auto = group.auto;
    return sendList(
      '刷屏设置',
      '自动群管规则',
      [
        `当前刷屏规则：${auto.floodSeconds} 秒内超过 ${auto.floodCount} 条 → 禁言 ${formatDuration(auto.floodMuteSeconds)}`,
        `违禁词命中 → 禁言 ${formatDuration(auto.bannedMuteSeconds)}`,
        '修改：/群管刷屏设置 <窗口秒> <条数> [禁言秒]'
      ],
      policyRows
    );
  }
  const next = {
    floodSeconds: Math.max(1, Math.floor(numbers[0])),
    floodCount: Math.max(2, Math.floor(numbers[1])),
    floodMuteSeconds: numbers.length > 2 ? clampSeconds(numbers[2], getConfig()) : group.auto.floodMuteSeconds
  };
  saveGroup(gid, { auto: next });
  await reply(`已更新：${next.floodSeconds} 秒内超过 ${next.floodCount} 条 → 禁言 ${formatDuration(next.floodMuteSeconds)}`);
}

/** 清理成员缓存 */
export async function refreshMembers() {
  if (!(await requireAdmin())) return;
  clearMemberCache(guildId());
  await reply('成员缓存已清空，下次查询会重新拉取。');
}
