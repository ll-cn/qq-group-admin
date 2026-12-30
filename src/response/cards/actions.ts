import { randomUUID } from 'node:crypto';
import type { Button } from './keyboard';
import { guildId } from '@src/services/context';
import { reply } from '@src/infrastructure/platform/message';

// 短期回调只保存服务器生成的目标和操作，点击时另行校验管理员身份。
const pending = new Map<string, { guild: string; expires: number; run: () => Promise<unknown> }>();
export function resetActions() {
  pending.clear();
}
export function bound(title: string, run: () => Promise<unknown>, scope?: 'clear'): Button {
  const now = Date.now();
  for (const [id, entry] of pending) if (entry.expires <= now) pending.delete(id);
  if (pending.size >= 1000) pending.delete(pending.keys().next().value);
  const data = (scope === 'clear' ? 'admin:clear:' : 'admin:') + randomUUID();
  pending.set(data, { guild: guildId(), expires: now + 300000, run });
  return { title, data, permission: { type: 1 } };
}
export async function executeBound(key: string) {
  const entry = pending.get(key);
  if (!entry || !entry.guild || entry.guild !== guildId() || entry.expires <= Date.now()) return reply('按钮已失效，请重新查询。');
  pending.delete(key);
  await entry.run();
}
