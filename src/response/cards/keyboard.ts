import { Format } from 'alemonjs';

export type Button = {
  title: string;
  data: string;
  type?: 'command' | 'call';
  autoEnter?: boolean;
  permission?: { type: number; userIds?: string[] };
};
export type Rows = Button[][];
export function command(title: string, data: string, admin = false): Button {
  return { title, data, type: 'command', permission: admin ? { type: 1 } : undefined };
}
export function input(title: string, data: string): Button {
  return { ...command(title, data + ' ', true), autoEnter: false };
}
export const home = command('帮助', '/群管帮助');
export const panel = command('面板', '/群管面板', true);
export const members = command('成员', '/群成员', true);
export const info = command('群信息', '/群信息', true);
export const rank = command('发言榜', '/群管发言榜');
export const requests = command('申请', '/入群申请', true);
export const verification = command('验证', '/群管验证状态', true);
export const muted = command('禁言状态', '/群管禁言状态', true);
export const helpRows: Rows = [
  [rank, command('文字版', '/群管帮助 文字')],
  [panel, info, members],
  [muted, requests, verification]
];
export const rankRows: Rows = [
  [command('1天', '/群管发言榜 1'), command('7天', '/群管发言榜 7'), command('30天', '/群管发言榜 30')],
  [command('潜水榜', '/群管潜水榜 7', true), home]
];

// 保留业务分组和回调原值。常规按钮最多四字，验证题的单字和审批序号不做缩写。
export function layout(rows: Rows) {
  const result: Rows = [];
  const seen = new Set<string>();
  for (const source of rows) {
    let row: Button[] = [],
      width = 0;
    for (const button of source) {
      if (seen.has(button.data)) continue;
      seen.add(button.data);
      const length = Array.from(button.title).length;
      if (!length || length > 4) throw new RangeError('按钮标签需要 1 至 4 个字');
      if (row.length >= 5 || width + length > 8) {
        result.push(row);
        row = [];
        width = 0;
      }
      row.push(button);
      width += length;
    }
    if (row.length) result.push(row);
  }
  if (result.length > 5) throw new RangeError('按钮超出五行，请分页');
  return result;
}
export function keyboard(rows: Rows) {
  const group = Format.createButtonGroup();
  layout(rows).forEach((row, index) => {
    group.addRow();
    for (const { title, data, type = 'call', permission, autoEnter } of row) {
      group.addButton(title, data, {
        type,
        autoEnter: autoEnter ?? type === 'command',
        style: index === 0 ? 'blue' : 'gray',
        rawData: {},
        ...(permission ? { permission } : {})
      });
    }
  });
  return group;
}
