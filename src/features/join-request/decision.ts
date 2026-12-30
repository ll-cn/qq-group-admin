import { decideJoin, type joinRequests } from '@src/infrastructure/platform/requests';
import { bumpStats } from '@src/infrastructure/storage/groups';

type RequestItem = Awaited<ReturnType<typeof joinRequests>>['items'][number];
// 序号对应用户最后看到的列表。保留已处理位置，避免下一次点击或指令误批其他人。
export const pendingMap = new Map<string, Array<RequestItem | undefined>>();
const deciding = new Set<string>();
// 网络重投或相反的旧按钮不能重复提交已经成功的审批。失败后仍可重试。
const completed = new Map<string, number>();

export function resetRequests() {
  pendingMap.clear();
  completed.clear();
}

export async function decide(guildId: string, input: Parameters<typeof decideJoin>[0]) {
  const key = JSON.stringify([guildId, input.requestId, input.userId]);
  if ((completed.get(key) ?? 0) > Date.now()) return { ok: false, result: { code: 409, message: '这条申请已处理，请刷新列表。' } };
  if (deciding.has(key)) return { ok: false, result: { code: 409, message: '这条申请正在处理中' } };
  deciding.add(key);
  try {
    const outcome = await decideJoin(input);
    if (outcome.ok) {
      if (completed.size >= 2048) completed.delete(completed.keys().next().value);
      completed.set(key, Date.now() + 24 * 60 * 60 * 1000);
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
