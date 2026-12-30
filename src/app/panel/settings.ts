import { DATA_DIR, getConfig } from '@src/app/config';
import { pendingCount } from '@src/features/verification/session';
import { countNames } from '@src/infrastructure/storage/nickname';
import { PLUGIN_NAME, VERSION } from '@src/shared/version';

/**
 * 网页面板的后端路由。
 * 框架会把 /apps/qq-group-admin/api/xxx 透传给这里的中间件（ctx.path 已剥掉前缀），
 * 所以路由都按 /api/xxx 写。
 */

const NUMBER_FIELDS: [string, number][] = [
  ['defaultMuteSeconds', 60],
  ['maxMuteSeconds', 60],
  ['memberCacheSeconds', 0],
  ['memberMaxPages', 1],
  ['auto.floodSeconds', 1],
  ['auto.floodCount', 2],
  ['auto.floodMuteSeconds', 0],
  ['auto.bannedMuteSeconds', 0],
  ['verify.times', 1],
  ['verify.timeout', 30],
  ['verify.remindSeconds', 0],
  ['verify.choiceCount', 4],
  ['verify.choiceTargets', 1],
  ['verify.delaySeconds', 0]
];

const BOOL_FIELDS = [
  'command.legacyAliases',
  'command.allowBareLegacy',
  'verifyAfterMute',
  'auto.enabled',
  'joinRequest.notify',
  'joinRequest.buttons',
  'welcome.enabled',
  'welcome.mention',
  'leave.enabled',
  'verify.enabled',
  'verify.muteDuring',
  'verify.blockAdmins'
];

const STRING_FIELDS = [
  'welcome.text',
  'leave.text',
  'web.token',
  'joinRequest.approval',
  'verify.choicePrompt',
  'verify.successText',
  'verify.timeoutText',
  'verify.failKickText',
  'verify.remindText'
];

const LIST_FIELDS = ['auto.words', 'joinRequest.template', 'verify.openGroups', 'verify.choiceSets'];

export function pick(obj, path) {
  let cur = obj;
  for (const key of path.split('.')) {
    cur = cur?.[key];
    if (cur === undefined) return undefined;
  }
  return cur;
}

export function setByPath(obj, path, value) {
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i += 1) {
    cur[keys[i]] ??= {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
}

/** 把请求体整理成合法补丁；未知字段一律丢弃 */
export function toPatch(body) {
  const patch = {};
  for (const [field, min] of NUMBER_FIELDS) {
    const value = pick(body, field);
    if (value === undefined || value === null || value === '') continue;
    const num = Number(value);
    if (!Number.isFinite(num) || num < min) continue;
    setByPath(patch, field, Math.floor(num));
  }
  for (const field of BOOL_FIELDS) {
    const value = pick(body, field);
    if (value === undefined) continue;
    setByPath(patch, field, value === true || value === 'true' || value === 1 || value === '1');
  }
  for (const field of STRING_FIELDS) {
    const value = pick(body, field);
    if (value === undefined || value === null) continue;
    setByPath(patch, field, String(value));
  }
  for (const field of LIST_FIELDS) {
    const value = pick(body, field);
    if (value === undefined || value === null) continue;
    let list = typeof value === 'string' ? value.split(/\r?\n/) : value;
    if (!Array.isArray(list)) continue;
    list = list.map(item => String(item ?? '').replace(/\r/g, ''));
    if (field === 'joinRequest.template') list = list.filter((line, index) => line.trim() || index < list.length - 1);
    setByPath(patch, field, list);
  }
  return patch;
}

export async function readBody(ctx) {
  const raw = ctx.request?.body;
  if (raw !== undefined && raw !== null) {
    if (typeof raw === 'object') return raw;
    try {
      return JSON.parse(String(raw));
    } catch {
      throw new Error('请求体不是合法 JSON');
    }
  }
  const chunks = [];
  for await (const chunk of ctx.req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('请求体不是合法 JSON');
  }
}

export function tokenOk(ctx) {
  const token = getConfig().web.token;
  if (!token) return true;
  const header = String(ctx.get?.('x-panel-token') ?? '');
  const given = header || String(ctx.query?.token ?? '');
  if (given.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i += 1) diff |= token.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

export async function sendStatus(ctx) {
  let groups = 0;
  try {
    groups = (await import('node:fs')).readdirSync(DATA_DIR + '/groups').filter(name => name.endsWith('.json')).length;
  } catch {}
  ctx.status = 200;
  ctx.body = {
    code: 200,
    message: 'ok',
    data: {
      plugin: PLUGIN_NAME,
      version: VERSION,
      groups,
      nicknames: countNames(),
      verifying: pendingCount()
    }
  };
}
