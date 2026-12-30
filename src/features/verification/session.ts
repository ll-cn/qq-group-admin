import { DEFAULTS } from '@src/app/config-schema';
import { sendCard } from '@src/response/cards/send';
import { muteState } from '@src/infrastructure/platform/guild';
import { kickOne, muteOne, muteUntil } from '@src/infrastructure/platform/members';
import { reply, sendMarkdown, sentOk } from '@src/infrastructure/platform/message';
import { getGroup } from '@src/infrastructure/storage/groups';
import { lookupName } from '@src/infrastructure/storage/nickname';
import { COMMAND_PREFIX, logError, logInfo } from '@src/shared/util';

/**
 * 进群验证：新人入群后在限定时间内完成字符点选才保留，超时或答错次数用尽则移出。
 * 待验证状态只放内存，进程重启后旧流程作废（对应的人已经验证过或被踢过，无从恢复）。
 */
type Verification = {
  mute?: Promise<string | undefined>;
  token: string;
  choice: ReturnType<typeof makeChoice>;
  remainTimes: number;
  startedAt: number;
  expireAt: number;
  kickTimer: NodeJS.Timeout | null;
  remindTimer: NodeJS.Timeout | null;
};
const pending = new Map<string, Verification>();
const delayed = new Map<string, NodeJS.Timeout>();
function cancelDelay(key: string) {
  const timer = delayed.get(key);
  if (timer) clearTimeout(timer);
  return delayed.delete(key);
}
export function scheduleVerify(event, wait: number) {
  const key = keyOf(event.GuildId, event.UserId);
  cancelDelay(key);
  const timer = setTimeout(() => {
    delayed.delete(key);
    startVerify(event).catch(err => logError('进群验证启动失败', err));
  }, wait);
  timer.unref();
  delayed.set(key, timer);
}

const MAX_KEEP = 500;

function keyOf(guildId, userId) {
  return `${guildId}:${userId}`;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 随机 token：保证每次验证的题目消息都不一样，拦掉「发一句固定的话就通过」 */
function randomToken(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i += 1) out += chars[randomInt(0, chars.length - 1)];
  return out;
}

/**
 * 字符池：用中英文和符号当选项，不用 emoji —— 官方按钮标签对 emoji 的渲染不可靠，
 * 纯文字在手机端和桌面端都能稳定显示。
 */
const CHARSET = {
  lower: 'abcdefghjkmnpqrstuvwxyz'.split(''),
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split(''),
  digit: Array.from({ length: 12 }, (_, index) => String(index)),
  cn: ['狐', '雪', '虎', '河', '风', '山', '月', '云', '星', '海', '雨', '林', '石', '光', '火', '木']
};

/**
 * 出一组目标字符 + 干扰字符。
 * targets 是正确答案（2~3 个），用户需要把它们全部点出来；
 * 干扰项从同一字符池随机取，点错直接判失败。
 */
function makeCharChoice(settings, prefix) {
  const want = Math.max(4, Math.min(Number(settings.choiceCount) || 9, 12));
  const targetCount = Math.max(1, Math.min(Number(settings.choiceTargets) || 2, 3));
  const pools =
    Array.isArray(settings.choiceSets) && settings.choiceSets.length
      ? settings.choiceSets.filter(item => CHARSET[item])
      : ['lower', 'upper', 'digit', 'cn'];
  const usable = pools.length ? pools : ['lower'];
  const setKey = usable[randomInt(0, usable.length - 1)];
  const pool = setKey === 'digit' ? CHARSET.digit.slice(0, Math.max(want, 10)) : [...CHARSET[setKey]];

  const targets = [];
  const rest = [...pool];
  while (targets.length < targetCount && rest.length) {
    targets.push(rest.splice(randomInt(0, rest.length - 1), 1)[0]);
  }

  const picked = [];
  while (picked.length < want - targets.length && rest.length) {
    picked.push(rest.splice(randomInt(0, rest.length - 1), 1)[0]);
  }

  const options: { value: string; label: string; correct: boolean; data?: string }[] = targets.map(value => ({
    value,
    label: value,
    correct: true
  }));
  for (const value of picked) options.push({ value, label: value, correct: false });
  options.sort(() => Math.random() - 0.5);
  for (const item of options) item.data = `vfy:${prefix}:${item.correct ? 1 : 0}:${item.value}`;

  return { targets, options, setKey };
}

/**
 * 点选题：点出全部目标字符（默认 2 个）。
 * 一次发完整网格，逐个点击累计；点错立刻失败，点齐即通过。
 */
function makeChoice(settings) {
  const prefix = randomToken(4);
  const { targets, options } = makeCharChoice(settings, prefix);
  const title = targets.length > 1 ? `请依次点出「${targets.join('」「')}」` : `请点出「${targets[0]}」`;
  return { title, targets, options, token: prefix, picked: [] };
}

function sweep() {
  if (pending.size < MAX_KEEP) return;
  const now = Date.now();
  for (const [key, item] of pending) {
    if (item.expireAt <= now) {
      clearTimers(item);
      pending.delete(key);
    }
  }
}

function clearTimers(item) {
  if (item.kickTimer) clearTimeout(item.kickTimer);
  if (item.remindTimer) clearTimeout(item.remindTimer);
  item.kickTimer = null;
  item.remindTimer = null;
}

/** 群里是否开了验证（群级单独开关优先，否则看全局默认） */
export function verifyEnabled(guildId) {
  const group = getGroup(guildId);
  return !!group.verify?.enabled;
}

/** 该成员是否正在验证中 */
export function isVerifying(guildId, userId) {
  const hit = pending.get(keyOf(guildId, userId));
  if (!hit) return false;
  if (hit.expireAt <= Date.now()) {
    clearTimers(hit);
    pending.delete(keyOf(guildId, userId));
    return false;
  }
  return true;
}

/** 取消验证（绕过 / 主动退群时用），返回是否原本在验证 */
export function dropVerify(guildId, userId) {
  const key = keyOf(guildId, userId);
  const cancelled = cancelDelay(key);
  const hit = pending.get(key);
  if (!hit) return cancelled;
  clearTimers(hit);
  pending.delete(key);
  return true;
}

function mention(text, openid) {
  return openid ? sendMarkdown(text, openid) : reply(text);
}

/**
 * 开始验证。返回 { ok, reason }。
 * 没开启、机器人不是管理员、目标是群管或主人时直接返回 ok=false 并说明原因。
 */
export async function startVerify(event, options: { times?: number; timeout?: number } = {}) {
  const guildId = String(event?.GuildId ?? '');
  const userId = String(event?.UserId ?? '');
  if (!guildId || !userId) return { ok: false, reason: '事件缺少群或成员标识' };
  if (!verifyEnabled(guildId)) return { ok: false, reason: '本群未开启进群验证' };
  if (isVerifying(guildId, userId)) return { ok: false, reason: '该成员正在验证中' };
  if (event.IsMaster) return { ok: false, reason: '该成员是机器人主人，跳过验证' };

  const group = getGroup(guildId);
  const settings = group.verify;
  if (settings.blockAdmins && (event.Role === 'admin' || event.Role === 'owner')) {
    return { ok: false, reason: '该成员是群管理，跳过验证' };
  }

  const token = randomToken();
  const choice = makeChoice(settings);
  const remainTimes = Math.max(1, Number(options.times ?? settings.times) || 3);
  const timeout = Math.max(30, Number(options.timeout ?? settings.timeout) || 300);

  sweep();
  const key = keyOf(guildId, userId);
  const entry: Verification = {
    token,
    choice,
    remainTimes,
    startedAt: Date.now(),
    expireAt: Date.now() + timeout * 1000,
    kickTimer: null,
    remindTimer: null
  };
  pending.set(key, entry);

  const name = lookupName(guildId, userId) || String(userId).slice(0, 6);
  const standard = settings.choicePrompt === DEFAULTS.verify.choicePrompt;
  const text = fill(standard ? '欢迎 {user} 加入本群！请在 {time} 秒内依次点出「{answer}」。' : settings.choicePrompt, {
    ...varsOf(guildId, userId, entry),
    user: name,
    time: timeout,
    group: String(guildId),
    title: choice.title,
    answer: choice.targets.join('、')
  });

  let sent;
  try {
    const rows = [];
    for (let i = 0; i < choice.options.length; i += 3)
      rows.push(choice.options.slice(i, i + 3).map(item => ({ title: item.label, data: item.data, permission: { type: 0, userIds: [userId] } })));
    sent = await sendCard({
      card: {
        kind: 'verify',
        title: '入群验证',
        subtitle: `${name} · 限时 ${timeout} 秒 · ${remainTimes} 次机会`,
        prompt: standard ? '欢迎加入本群！请按顺序点出以下字符。' : text,
        targets: choice.targets
      },
      rows,
      mention: userId,
      requireButtons: true,
      fallback: text,
      current: () => pending.get(key) === entry && verifyEnabled(guildId)
    });
  } catch (err) {
    logError('验证按钮发送异常', err);
  }
  if (pending.get(key) !== entry) return { ok: false, reason: '验证已取消' };
  if (!sentOk(sent)) {
    dropVerify(guildId, userId);
    return { ok: false, reason: '验证提示没发出去，可能没有 markdown 或发送权限' };
  }

  entry.expireAt = Date.now() + timeout * 1000;
  entry.kickTimer = setTimeout(() => {
    handleTimeout(guildId, userId).catch(err => logError('进群验证超时处理失败', err));
  }, timeout * 1000);
  entry.kickTimer.unref?.();

  const remindSeconds = Math.max(0, Number(settings.remindSeconds) || 0);
  if (remindSeconds > 0 && timeout > remindSeconds) {
    entry.remindTimer = setTimeout(
      () => {
        handleRemind(guildId, userId).catch(err => logError('进群验证提醒失败', err));
      },
      (timeout - remindSeconds) * 1000
    );
    entry.remindTimer.unref?.();
  }

  if (settings.muteDuring) {
    entry.mute = muteWhileVerifying(guildId, userId);
    await entry.mute;
  }
  logInfo(`进群验证已开始（群=${guildId}，成员=${userId}，点「${choice.targets.join('、')}」，${timeout} 秒）`);
  return { ok: true, reason: '' };
}

/** 到期未答对：移出群聊 */
async function handleTimeout(guildId, userId) {
  const key = keyOf(guildId, userId);
  const hit = pending.get(key);
  if (!hit || Date.now() < hit.expireAt) return;
  clearTimers(hit);
  pending.delete(key);
  const settings = getGroup(guildId).verify;
  if (!settings.enabled) return;
  await mention(fill(settings.timeoutText, varsOf(guildId, userId, hit)), userId).catch(() => {});
  const res = await kickOne(guildId, userId);
  if (res.ok) logInfo(`进群验证超时，已移出（群=${guildId}，成员=${userId}）`);
  else logError('进群验证超时后移出失败', JSON.stringify(res.result));
}

/** 最后一分钟提醒（只在超时时长足够时启用） */
async function handleRemind(guildId, userId) {
  const key = keyOf(guildId, userId);
  const hit = pending.get(key);
  if (!hit || hit.expireAt <= Date.now()) return;
  const settings = getGroup(guildId).verify;
  if (!settings.enabled) {
    await releaseVerification(guildId, userId);
    return;
  }
  const template = settings.remindText;
  if (!template) return;
  await mention(fill(template, varsOf(guildId, userId, hit)), userId).catch(() => {});
}

/** 统一的文案变量替换：所有 {xxx} 都在这里处理，避免各处漏替换 */
function fill(template, data) {
  return String(template ?? '').replace(/\{(\w+)\}/g, (_, key) => (data[key] === undefined ? '' : String(data[key])));
}

function varsOf(guildId, userId, entry, extra = {}) {
  const left = Math.max(0, Math.round((entry.expireAt - Date.now()) / 1000));
  const targets = entry.choice?.targets ?? [];
  const picked = entry.choice?.picked ?? [];
  return {
    user: lookupName(guildId, userId) || '新成员',
    group: String(guildId),
    time: Math.max(0, Math.round((entry.expireAt - entry.startedAt) / 1000)),
    left,
    remain: entry.remainTimes,
    code: entry.token,
    answer: targets.join('、'),
    title: entry.choice?.title ?? '',
    progress: picked.length,
    total: targets.length,
    ...extra
  };
}
/**
 * 验证中的成员发文字时，引导他点按钮（不再支持打字作答）。
 * 返回 true 表示这条消息属于验证流程。
 */
export async function handleAnswer(event) {
  const guildId = String(event?.GuildId ?? '');
  const userId = String(event?.UserId ?? '');
  if (!guildId || !userId) return false;
  const hit = pending.get(keyOf(guildId, userId));
  if (!hit) return false;
  if (hit.expireAt <= Date.now()) return false;
  if (!verifyEnabled(guildId)) {
    await releaseVerification(guildId, userId);
    return false;
  }

  const need = hit.choice?.targets ?? [];
  const tip = `请点上方的按钮作答：依次点出「${need.join('、')}」`;
  await mention(fill(tip, varsOf(guildId, userId, hit)), userId).catch(() => {});
  return true;
}

/** 当前验证中的人数（面板/诊断用） */
export function pendingCount() {
  return pending.size;
}

/** 某个群正在验证的成员列表 */
export function listPending(guildId) {
  const gid = String(guildId ?? '');
  const now = Date.now();
  const out = [];
  for (const [key, item] of pending) {
    if (!gid || !key.startsWith(`${gid}:`)) continue;
    if (item.expireAt <= now) continue;
    out.push({
      userId: key.slice(gid.length + 1),
      remainTimes: item.remainTimes,
      expireAt: item.expireAt,
      targets: item.choice?.targets ?? [],
      picked: item.choice?.picked ?? []
    });
  }
  return out;
}

/** 内部：立即触发超时处理（测试和运维用） */
export function forceExpire(guildId, userId) {
  const hit = pending.get(keyOf(guildId, userId));
  if (!hit) return false;
  hit.expireAt = Date.now() - 1;
  clearTimers(hit);
  handleTimeout(guildId, userId).catch(err => logError('进群验证超时处理失败', err));
  return true;
}

/**
 * 处理点选按钮的回调，data 形如 vfy:<token>:<1|0>:<字符>。
 * 只有当前验证中的人点才算；token 不匹配的（过期按钮）直接忽略。
 */
export async function handleChoice(event) {
  const raw = String(event?.MessageText ?? '').trim();
  const body = raw.replace(COMMAND_PREFIX, '');
  const match = body.match(/^vfy:([A-Z0-9]{4}):([01]):(.*)$/);
  if (!match) return false;
  const [, token, flag, label] = match;
  const guildId = String(event?.GuildId ?? '');
  const userId = String(event?.UserId ?? '');
  if (!guildId || !userId) return true;

  const key = keyOf(guildId, userId);
  const hit = pending.get(key);
  if (!hit || !hit.choice || hit.choice.token !== token || hit.expireAt <= Date.now()) {
    logInfo(`收到过期或不属于本人的验证按钮（群=${guildId}，成员=${userId}）`);
    return true;
  }

  const settings = getGroup(guildId).verify;
  if (!settings.enabled) {
    await releaseVerification(guildId, userId);
    return true;
  }
  if (!hit.choice.options.some(item => item.data === body)) return true;
  if (flag === '1') {
    const choice = hit.choice;
    const targets = choice.targets;
    if (!choice.picked.includes(label)) choice.picked.push(label);
    const left = targets.filter(ch => !choice.picked.includes(ch));

    if (!left.length) {
      clearTimers(hit);
      pending.delete(key);
      await releaseMute(guildId, userId, hit);
      await mention(fill(settings.successText, varsOf(guildId, userId, hit)), userId).catch(() => {});
      logInfo(`进群验证通过（点选，群=${guildId}，成员=${userId}）`);
      return true;
    }

    await mention(`对，「${label}」已勾选。\n还差：${left.join('、')}（${choice.picked.length}/${targets.length}）`, userId).catch(
      () => {}
    );
    return true;
  }

  hit.remainTimes -= 1;
  if (hit.remainTimes > 0) {
    const need = hit.choice.targets.join('、');
    const tip = `点到的是「${label}」，不对。\n还剩 ${hit.remainTimes} 次机会，请依次点出：${need}`;
    await mention(tip, userId).catch(() => {});
    return true;
  }

  clearTimers(hit);
  pending.delete(key);
  await mention(fill(settings.failKickText, varsOf(guildId, userId, hit)), userId).catch(() => {});
  const res = await kickOne(guildId, userId);
  if (!res.ok) logError('进群验证失败后移出失败', JSON.stringify(res.result));
  else logInfo(`进群验证失败，已移出（群=${guildId}，成员=${userId}）`);
  return true;
}

/** 清空全部待验证状态（诊断/测试用） */
export function clearPending() {
  for (const key of delayed.keys()) cancelDelay(key);
  for (const [, item] of pending) clearTimers(item);
  pending.clear();
}

/** 内部：立即触发提醒（测试和运维用） */
export function forceRemind(guildId, userId) {
  const hit = pending.get(keyOf(guildId, userId));
  if (!hit) return false;
  handleRemind(guildId, userId).catch(err => logError('进群验证提醒失败', err));
  return true;
}

/** 该成员当前的随机码（诊断用），没有返回空串 */
export function pendingToken(guildId, userId) {
  return pending.get(keyOf(guildId, userId))?.token ?? '';
}

export { randomToken };

/** 只在能确认成员没有既有禁言时应用短期禁言。状态不可查时仍允许点选。 */
export async function muteWhileVerifying(guildId: string, userId: string) {
  const key = keyOf(guildId, userId);
  const hit = pending.get(key);
  if (!hit || !getGroup(guildId).verify.muteDuring) return;
  try {
    const state = await muteState();
    if (!state.ok || state.members.some(row => row.userId === userId) || pending.get(key) !== hit || hit.expireAt <= Date.now()) return;
    const expiresAt = new Date(Math.floor(hit.expireAt / 1000) * 1000).toISOString();
    if (await muteUntil(guildId, userId, expiresAt)) return expiresAt;
  } catch (err) {
    logError('验证期间禁言失败', err);
  }
}

async function releaseMute(guildId: string, userId: string, hit: Verification) {
  const expiresAt = await hit.mute;
  if (!expiresAt || Date.parse(expiresAt) <= Date.now()) return;
  try {
    const state = await muteState();
    const current = state.ok && state.members.find(row => row.userId === userId);
    if (current && Date.parse(current.expiresAt) === Date.parse(expiresAt)) {
      await muteOne(guildId, userId, 0);
    }
  } catch (err) {
    logError('验证禁言将按原到期时间解除', err);
  }
}

export async function releaseVerification(guildId: string, userId: string) {
  const hit = pending.get(keyOf(guildId, userId));
  const removed = dropVerify(guildId, userId);
  if (hit) await releaseMute(guildId, userId, hit);
  return removed;
}
