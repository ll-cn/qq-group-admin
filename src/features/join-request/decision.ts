import { decideJoin, type joinRequests } from '@src/infrastructure/platform/requests';
import { bumpStats } from '@src/infrastructure/storage/groups';

type RequestItem = Awaited<ReturnType<typeof joinRequests>>['items'][number];
// 序号对应用户最后看到的列表。保留已处理位置，避免下一次点击或指令误批其他人。
export const pendingMap = new Map<string, Array<RequestItem | undefined>>();
const deciding = new Set<string>();

export function resetRequests() {
  pendingMap.clear();
}

export async function decide(guildId: string, input: Parameters<typeof decideJoin>[0]) {
  const key = JSON.stringify([guildId, input.requestId, input.userId]);
  if (deciding.has(key)) return { ok: false, result: { code: 409, message: '这条申请正在处理中' } };
  deciding.add(key);
  try {
    const outcome = await decideJoin(input);
    if (outcome.ok) {
      const list = pendingMap.get(guildId);
      const slot = list?.findIndex(row => row?.id === input.requestId && row.userId === input.userId);
      if (list && slot >= 0) list[slot] = undefined;
      bumpStats(guildId, input.approve ? 'approved' : 'rejected');
    }
    return outcome;
  } finally {
    deciding.delete(key);
  }
}
