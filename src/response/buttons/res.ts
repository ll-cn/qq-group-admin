import { executeBound } from '@src/response/cards/actions';
import { COMMAND_PREFIX } from '@src/shared/util';
import { handleChoice } from '@src/features/verification/session';
import { withActor } from '@src/infrastructure/platform/message';
import { help } from '@src/response/help/res';
import { decideFromButton } from '@src/response/join-request/res';
import { info, memberList } from '@src/response/members/res';
import { allMute, muteStatus } from '@src/response/moderation/res';
import { checkPermission } from '@src/services/permission';
/** 按钮回调：button_data 就是这里的分发键，每个按钮声明 permission */
const BUTTON_MAP = {
  禁言状态: { permission: 'admin', run: () => muteStatus() },
  群成员: { permission: 'admin', run: () => memberList() },
  全员禁言: { permission: 'admin', run: () => allMute(true) },
  解除全员禁言: { permission: 'admin', run: () => allMute(false) },
  群信息: { permission: 'admin', run: () => info() },
  群管帮助: { permission: 'all', run: () => help() }
};

export async function onButton(event, next) {
  if (!String(event?.name ?? '').includes('interaction')) return typeof next === 'function' ? next() : undefined;
  const key = String(event?.MessageText ?? '')
    .trim()
    .replace(/^notAutoConfirmation:/, '')
    .replace(COMMAND_PREFIX, '')
    .replace(/^群管(禁言状态|全员禁言|解除全员禁言)$/, '$1');
  if (key.startsWith('admin:')) {
    if (await checkPermission('admin')) await withActor(event.UserId, () => executeBound(key));
    return true;
  }
  if (key.startsWith('vfy:')) {
    await handleChoice({ ...event, MessageText: key });
    return true;
  }
  if (key.startsWith('join_ok:')) return decideFromButton(event, key, true);
  if (key.startsWith('join_no:')) return decideFromButton(event, key, false);
  if (!Object.hasOwn(BUTTON_MAP, key)) return typeof next === 'function' ? next() : undefined;
  const entry = BUTTON_MAP[key];
  if (!(await checkPermission(entry.permission))) return true;
  await withActor(event.UserId, entry.run);
  return true;
}
