import { dropVerify, scheduleVerify, startVerify } from '@src/features/verification/session';
import { members } from '@src/infrastructure/platform/members';
import { reply, sendMarkdown, sentOk } from '@src/infrastructure/platform/message';
import { getGroup } from '@src/infrastructure/storage/groups';
import { lookupName } from '@src/infrastructure/storage/nickname';
import { logError, logInfo } from '@src/shared/util';

/**
 * 入群欢迎：发出去返回 true，没发返回 false。
 * 返回是否发成功；调用方不再吃掉事件，云崽那边的进群通知照常。
 */
/**
 * 查成员昵称：先查本地缓存，查不到就拉一次成员列表（列表接口成功时会顺带记全量昵称）。
 * force=true 用于入群场景：缓存的旧名单里肯定没有新人，必须刷新；
 * 列表接口没权限时 force 也会被短路，不会反复打接口。
 */
async function resolveName(guildId, openid, force = false) {
  const name = lookupName(guildId, openid);
  if (name || !openid) return name;
  try {
    await members(guildId, force);
  } catch {}
  return lookupName(guildId, openid);
}

/**
 * 进群处理：先看是否要验证（要验证就不发普通欢迎，避免刷屏），再发欢迎。
 * 返回 true 表示发过消息。
 */
export async function onMemberAdd(event) {
  const guildId = String(event?.GuildId ?? '');
  const userId = String(event?.UserId ?? '');
  if (!guildId) {
    logInfo('入群处理跳过：事件没有群标识');
    return false;
  }
  const group = getGroup(guildId);
  if (group.verify?.enabled) {
    const wait = Math.max(0, Number(group.verify.delaySeconds) || 0) * 1000;
    if (wait > 0) {
      scheduleVerify(event, wait);
      logInfo(`进群验证将在 ${wait / 1000} 秒后开始（群=${guildId}，成员=${userId}）`);
      return true;
    }
    const res = await startVerify(event);
    if (res.ok) return true;
    logInfo(`进群验证跳过：${res.reason}（群=${guildId}，成员=${userId}）`);
  }
  return welcome(event);
}

export async function welcome(event) {
  try {
    if (event?.name !== 'member.add') return false;
    const guildId = event?.GuildId ?? '';
    if (!guildId) {
      logInfo('入群欢迎跳过：事件没有群标识');
      return false;
    }
    const group = getGroup(guildId);
    if (!group.welcome?.enabled) {
      logInfo(`入群欢迎跳过：本群未开启（群=${guildId}）`);
      return false;
    }
    const openid = String(event?.UserId ?? '');
    const name = String(event?.UserName ?? '') || (await resolveName(guildId, openid, true)) || '新成员';
    const text = String(group.welcome.text ?? '').replace(/\{user\}/g, name);
    const list = group.welcome.mention !== false && openid ? await sendMarkdown(text, openid) : await reply(text);
    if (!sentOk(list)) {
      logError('入群欢迎没发出去，事件交回后续处理', JSON.stringify(list));
      return false;
    }
    logInfo(`入群欢迎已发送（${name}，群=${guildId}）`);
    return true;
  } catch (err) {
    logError('入群欢迎发送失败', err);
    return false;
  }
}

/**
 * 退群通知：发出去返回 true，没发返回 false。
 * 官方事件里没有昵称，靠群消息里记下的 openid 昵称表补。
 */
export async function leaveNotice(event) {
  try {
    if (event?.name !== 'member.remove') return false;
    const guildId = event?.GuildId ?? '';
    if (!guildId) {
      logInfo('退群通知跳过：事件没有群标识');
      return false;
    }
    const group = getGroup(guildId);
    const openid = String(event?.UserId ?? '');
    if (dropVerify(guildId, openid)) logInfo(`成员退群，验证流程结束（群=${guildId}，成员=${openid}）`);
    if (!group.leave?.enabled) {
      logInfo(`退群通知跳过：本群未开启（群=${guildId}）`);
      return false;
    }
    const name = String(event?.UserName ?? '') || (await resolveName(guildId, openid)) || '某位群友';
    const list = await reply(String(group.leave.text ?? '').replace(/\{user\}/g, name));
    if (!sentOk(list)) {
      logError('退群通知没发出去，事件交回后续处理', JSON.stringify(list));
      return false;
    }
    logInfo(`退群通知已发送（${name}，群=${guildId}）`);
    return true;
  } catch (err) {
    logError('退群通知发送失败', err);
    return false;
  }
}
