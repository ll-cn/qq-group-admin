import { sendCard, sendList } from '@src/response/cards/send';
import { bound, executeBound } from '@src/response/cards/actions';
import { command, input, panel, members, home } from '@src/response/cards/keyboard';
import { getConfig } from '@src/app/config';
import { clearMemberCache } from '@src/infrastructure/platform/members';
import { reply } from '@src/infrastructure/platform/message';
import { getGroup, saveGroup } from '@src/infrastructure/storage/groups';
import { guildId, readArgs } from '@src/services/context';
import { requireAdmin } from '@src/services/permission';
import { clampSeconds } from '@src/services/target';
import { formatDuration } from '@src/shared/util';
const guard = command('群管设置', '/群管开关', true);
const wordsLink = command('违禁词', '/群管违禁词', true);
const floodLink = command('刷屏设置', '/群管刷屏设置', true);
function guardView(auto, updated = false) {
  return sendList(
    '自动群管',
    updated ? '设置已更新' : '当前群聊策略',
    [
      '自动群管：' + (auto.enabled ? '开' : '关'),
      '违禁词：' + auto.words.length + ' 个',
      `刷屏阈值：${auto.floodSeconds} 秒内超过 ${auto.floodCount} 条`
    ],
    [
      [command(auto.enabled ? '关闭' : '开启', auto.enabled ? '/群管开关 关' : '/群管开关 开', true), wordsLink],
      [floodLink, panel, home]
    ]
  );
}
function wordsView(words: string[], notice = '') {
  const lines = [words.join('、') || '违禁词是空的。'];
  const subtitle = [notice, '共 ' + words.length + ' 个'].filter(Boolean).join(' · ');
  return sendCard({
    card: { kind: 'list', title: '违禁词', subtitle, lines, words },
    rows: [
      [input('添加', '/群管违禁词 添加'), input('删除', '/群管违禁词 删除'), guard],
      [floodLink, panel]
    ],
    fallback: ['违禁词', subtitle, ...lines, '添加：/群管违禁词 添加 词', '删除：/群管违禁词 删除 词'].join('\n')
  });
}
function floodView(auto, updated = false) {
  return sendList(
    '刷屏设置',
    updated ? '设置已更新' : '自动群管规则',
    [
      '自动群管：' + (auto.enabled ? '开' : '关'),
      `当前刷屏规则：${auto.floodSeconds} 秒内超过 ${auto.floodCount} 条 → 禁言 ${formatDuration(auto.floodMuteSeconds)}`,
      '违禁词命中：禁言 ' + formatDuration(auto.bannedMuteSeconds),
      '参数顺序：窗口秒数、条数、禁言秒数（可选）'
    ],
    [
      [input('修改设置', '/群管刷屏设置'), wordsLink],
      [guard, panel]
    ]
  );
}
/** 自动群管开关 */
export async function toggleAuto() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const group = getGroup(gid);
  const word = (readArgs()[0] ?? '').toLowerCase();
  if (!word) return guardView(group.auto);
  const enable = ['开', 'on', '开启', '1', 'true'].includes(word);
  const disable = ['关', 'off', '关闭', '0', 'false'].includes(word);
  if (!enable && !disable) return reply('用法：/群管开关 开 ｜ /群管开关 关');
  if (group.auto.enabled === enable) return reply(enable ? '自动群管已经开启。' : '自动群管已经关闭。');
  const next = saveGroup(gid, { auto: { enabled: enable } });
  return guardView(next.auto, true);
}

/** 违禁词管理 */
export async function badWords() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const group = getGroup(gid);
  const args = readArgs();
  const action = args[0] ?? '';
  const value = args.slice(1).join(' ').trim();

  if (!action) return wordsView(group.auto.words);
  if (action === '添加' || action === 'add') {
    if (!value) return reply('用法：/群管违禁词 添加 关键词');
    if (group.auto.words.includes(value)) return reply(`「${value}」已经在列表里了。`);
    const words = [...group.auto.words, value];
    saveGroup(gid, { auto: { words } });
    return wordsView(words, '已添加 1 个词');
  }
  if (action === '删除' || action === 'del' || action === 'remove') {
    if (!value) return reply('用法：/群管违禁词 删除 关键词');
    if (!group.auto.words.includes(value)) return reply('列表内没有这个词。');
    const words = group.auto.words.filter(word => word !== value);
    saveGroup(gid, { auto: { words } });
    return wordsView(words, '已删除「' + value + '」');
  }
  if (action === '确认清空' && /^[a-f0-9-]{36}$/.test(value)) return executeBound('admin:clear:' + value);
  if (action === '清空' || action === 'clear') {
    const before = group.auto.words;
    if (!before.length) return reply('违禁词列表已为空。');
    const confirm = bound(
      '确认清空',
      async () => {
        if (JSON.stringify(getGroup(gid).auto.words) !== JSON.stringify(before)) return reply('列表已变化，请重新发起清空。');
        saveGroup(gid, { auto: { words: [] } });
        return wordsView([], '已清空');
      },
      'clear'
    );
    return sendCard({
      buttonText: '将清空 ' + before.length + ' 个违禁词。请在 5 分钟内确认，放弃操作请忽略。',
      fallback:
        '将清空 ' +
        before.length +
        ' 个违禁词。5 分钟内点击确认，或发送：\n/群管违禁词 确认清空 ' +
        confirm.data.slice('admin:clear:'.length),
      rows: [[confirm, wordsLink]]
    });
  }
  return reply('用法：/群管违禁词 ｜ /群管违禁词 添加 词 ｜ /群管违禁词 删除 词 ｜ /群管违禁词 清空');
}

/** 刷屏阈值设置 */
export async function floodSetting() {
  if (!(await requireAdmin())) return;
  const gid = guildId();
  const group = getGroup(gid);
  const numbers = readArgs().map(Number);
  if (!numbers.length) return floodView(group.auto);
  if (numbers.length < 2 || numbers.length > 3 || numbers.some(n => !Number.isFinite(n) || n < 0))
    return reply('用法：/群管刷屏设置 窗口秒数 条数 [禁言秒数]');
  const next = {
    floodSeconds: Math.max(1, Math.floor(numbers[0])),
    floodCount: Math.max(2, Math.floor(numbers[1])),
    floodMuteSeconds: numbers.length > 2 ? clampSeconds(numbers[2], getConfig()) : group.auto.floodMuteSeconds
  };
  return floodView(saveGroup(gid, { auto: next }).auto, true);
}

/** 清理成员缓存 */
export async function refreshMembers() {
  if (!(await requireAdmin())) return;
  clearMemberCache(guildId());
  return sendCard({ fallback: '成员缓存已清空，下次查询会重新拉取。', rows: [[members]] });
}
