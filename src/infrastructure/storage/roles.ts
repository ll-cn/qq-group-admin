import { DATA_DIR } from '@src/app/config';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 群内角色缓存：{ "群id:openid": { role, at } }
 * 来源只有消息事件的 author.member_role —— 官方交互事件（点按钮）不带身份，
 * 所以谁在群里说过话，我们就把他的角色记下来，之后点按钮时按这个判。
 * 带时间戳并且会过期：管理员被撤权后，旧缓存不能一直生效。
 */
const FILE = path.join(DATA_DIR, 'roles.json');
const MAX = 2000;
const SAVE_DELAY = 2000;
const STALE_MS = 3 * 24 * 3600 * 1000;

let store: Map<string, { role: string; at: number }> | null = null;
let timer: NodeJS.Timeout | null = null;

function load() {
  if (store) return store;
  store = new Map();
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const [key, value] of Object.entries<string | { role: string; at: number }>(raw)) {
      if (typeof value === 'string' && value) store.set(key, { role: value, at: 0 });
      else if (value && typeof value === 'object' && typeof value.role === 'string') {
        store.set(key, { role: value.role, at: Number(value.at) || 0 });
      }
    }
  } catch {}
  return store;
}

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(store)), 'utf8');
  } catch {}
}

function scheduleSave() {
  if (timer) return;
  timer = setTimeout(flush, SAVE_DELAY);
  timer.unref?.();
}

function keyOf(guildId, userId) {
  return `${guildId}:${userId}`;
}

/** 记下角色（member / admin / owner），无效值忽略 */
export function rememberRole(guildId, userId, role) {
  const gid = String(guildId ?? '');
  const uid = String(userId ?? '');
  const value = String(role ?? '').trim();
  if (!gid || !uid || !['member', 'admin', 'owner'].includes(value)) return;
  const map = load();
  const key = keyOf(gid, uid);
  const prev = map.get(key);
  if (prev && prev.role === value && Date.now() - prev.at < 3600 * 1000) return;
  if (!prev && map.size >= MAX) map.delete(map.keys().next().value);
  map.set(key, { role: value, at: Date.now() });
  scheduleSave();
}

/** 查角色，没有或已过期返回空串 */
export function lookupRole(guildId, userId) {
  const gid = String(guildId ?? '');
  const uid = String(userId ?? '');
  if (!gid || !uid) return '';
  const hit = load().get(keyOf(gid, uid));
  if (!hit) return '';
  if (Date.now() - hit.at > STALE_MS) return '';
  return hit.role;
}

/** 立即落盘 */
export function flushRoles() {
  load();
  flush();
}

export function disposeRoles() {
  if (timer) flush();
  store = null;
}
