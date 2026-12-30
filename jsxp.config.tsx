import React from 'react';
import { defineConfig } from 'jsxp';
import View, { type Card } from './src/img/views/Card';
function list(title: string, subtitle: string, ...lines: string[]): Card {
  return { kind: 'list', title, subtitle, lines };
}
export const samples: Record<string, Card> = {
  members: list(
    '群成员',
    '序号可用于指定成员',
    '群成员（已取 4 人）：',
    '1. 小满 [群主]',
    '2. 夏日来信 [管理]',
    '3. 清风',
    '4. 蓝鲸',
    '要完整 openid 请发「/群成员 openid」'
  ),
  muted: list('禁言状态', '当前群聊限制', '全员：未开启', '成员禁言（2 人）：', '· 清风 剩 2 分钟', '· 星海 剩 1 小时'),
  blocked: list('黑名单', '已拉黑成员', '黑名单（2 人）：', '· 山风', '· 月影'),
  policy: list(
    '自动群管',
    '当前群聊策略',
    '自动群管：开',
    '违禁词：3 个',
    '刷屏阈值：10 秒内超过 8 条',
    '发送「/群管开关 开」或「/群管开关 关」切换。'
  ),
  words: list('违禁词', '共 3 个', '代刷、招代理、加群领券', '添加：/群管违禁词 添加 关键词', '删除：/群管违禁词 删除 关键词'),
  flood: list(
    '刷屏设置',
    '自动群管规则',
    '当前刷屏规则：10 秒内超过 8 条 → 禁言 10 分钟',
    '违禁词命中 → 禁言 1 小时',
    '修改：/群管刷屏设置 <窗口秒> <条数> [禁言秒]'
  ),
  status: list(
    '验证状态',
    '入群验证设置与进度',
    '进群验证：开',
    '点选验证：从 9 个字符中选出 2 个｜答错上限 3 次｜超时 5 分钟',
    '正在验证（1 人）：',
    '· 清风 剩 2 分钟，还有 3 次机会'
  ),
  settings: list(
    '进群验证',
    '本群验证设置',
    '进群验证：开',
    '延迟发送 3 秒｜到期前提醒：60 秒',
    '验证期间禁言：关｜群管理跳过验证：是',
    '切换：/群管开启验证 或 /群管关闭验证',
    '测试：/群管重新验证 @他　/群管绕过验证 @他　/群管验证状态'
  ),
  notice: list('新的入群申请', '请核对申请信息后再操作', '昵称：清风', '验证信息：想加入交流小组', '来源：主动申请'),
  dormant: list(
    '潜水榜',
    '超过 7 天未发言 · 仅统计有发言记录的成员',
    '1. 松月   ·   累计 35 次   ·   12-01 18:30',
    '2. 山风   ·   累计 21 次   ·   12-10 12:30'
  ),
  silent: list('未发言成员', '30 天未发言', '共 1 人', '1. 海棠（ABC123…）入群 2026-08-12'),
  cleanup: list(
    '清理预览',
    '尚未执行 · 请核对名单后手动确认\n/群管确认清理30天未发言的人',
    '准备清理30 天未发言的成员：1 人（尚未执行）',
    '共 1 人',
    '1. 海棠（ABC123…）入群 2026-08-12'
  ),
  help: { kind: 'help' },
  panel: { kind: 'panel' },
  group: {
    kind: 'list',
    title: '群信息',
    subtitle: '当前群聊概览',
    lines: ['群名：星河工作室', '人数：128', '我的身份：管理员', '全员禁言：关', '自动群管：开', '本群累计：禁言 5 次、移出 1 次']
  },
  requests: {
    kind: 'applications',
    title: '入群申请',
    subtitle: '待处理 2 人\n/群管同意 序号 ｜ /群管拒绝 序号 [理由]',
    entries: [
      { name: '望舒', source: '主动申请', detail: '希望加入学习小组' },
      { name: '清风', source: '被邀请', detail: '新朋友' }
    ]
  },
  verification: {
    kind: 'verify',
    title: '入群验证',
    subtitle: '限时 300 秒 · 5 次机会',
    prompt: '欢迎加入，请依次点出下方两个字符。',
    targets: ['月', '星']
  },
  rank: {
    kind: 'rank',
    title: '发言榜',
    subtitle: '星河工作室 · 近 7 天活跃成员 · 累计 100 次',
    total: 100,
    rows: ['浅夏', '小满', '松月'].map((name, i) => ({
      name,
      count: [50, 32, 18][i],
      percent: [50, 32, 18][i] + '%',
      last: '12-30 17:25',
      barPercent: [100, 64, 36][i]
    }))
  }
};
export default defineConfig({
  routes: Object.fromEntries(
    Object.entries(samples).flatMap(([key, card]) => [
      ['/' + key, { component: <View card={card} theme="qq" /> }],
      ['/harbor/' + key, { component: <View card={card} theme="harbor" /> }]
    ])
  )
});
