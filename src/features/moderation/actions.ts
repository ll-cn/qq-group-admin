import { banOne, kickOne, muteOne, unbanOne } from '@src/infrastructure/platform/members';
import { bumpStats } from '@src/infrastructure/storage/groups';
import { describe } from '@src/shared/util';

export type Operation = { kind: 'mute'; seconds: number } | { kind: 'unmute' | 'kick' | 'ban' | 'unban' };
type Target = { userId: string; name: string };

// 调用方先按入口鉴权。单人和批量共用平台调用，按成功人数记账。
function apply(gid: string, uid: string, operation: Operation) {
  switch (operation.kind) {
    case 'mute':
      return muteOne(gid, uid, operation.seconds);
    case 'unmute':
      return muteOne(gid, uid, 0);
    case 'kick':
      return kickOne(gid, uid);
    case 'ban':
      return banOne(gid, uid);
    case 'unban':
      return unbanOne(gid, uid);
  }
}

function record(gid: string, { kind }: Operation, count: number) {
  if (!count) return;
  if (kind === 'mute') bumpStats(gid, 'muted', count);
  if (kind === 'kick' || kind === 'ban') bumpStats(gid, 'kicked', count);
}

export async function moderate(gid: string, uid: string, operation: Operation) {
  const outcome = await apply(gid, uid, operation);
  if (outcome.ok) record(gid, operation, 1);
  return outcome;
}

export async function moderateBatch(gid: string, targets: Target[], operation: Operation) {
  const done: Target[] = [];
  const failed: (Target & { reason: string })[] = [];
  try {
    for (const item of targets) {
      const outcome = await apply(gid, item.userId, operation);
      if (outcome.ok) done.push(item);
      else failed.push({ ...item, reason: describe(outcome.result) });
    }
  } finally {
    record(gid, operation, done.length);
  }
  return { done, failed };
}
