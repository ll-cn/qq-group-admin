import { GROUP_DIR, getConfig, saveConfig } from '@src/app/config';
import fs from 'node:fs';
import path from 'node:path';
function groupFile(guildId) {
  return path.join(GROUP_DIR, `${String(guildId).replace(/[^\w-]/g, '')}.json`);
}

/**
 * 群级配置：没存过就用进程默认值。
 * 群文件里的 verify 只记本群自己的开关（enabled），其余字段跟随全局，
 * 这样面板改阈值/文案对所有群立刻生效，不会被各群的旧快照盖住。
 */
export function getGroup(guildId) {
  const base = getConfig();
  const group = {
    auto: { ...base.auto, words: [...base.auto.words] },
    joinRequest: { ...base.joinRequest },
    welcome: { ...base.welcome },
    leave: { ...base.leave },
    verify: { ...base.verify, enabled: isVerifyOpen(guildId, base.verify) },
    stats: { muted: 0, kicked: 0, recalled: 0, approved: 0, rejected: 0, verified: 0 }
  };
  try {
    const saved = JSON.parse(fs.readFileSync(groupFile(guildId), 'utf8'));
    group.auto = {
      ...group.auto,
      ...(saved.auto ?? {}),
      words: Array.isArray(saved.auto?.words) ? saved.auto.words : group.auto.words
    };
    group.stats = { ...group.stats, ...(saved.stats ?? {}) };
    if (saved.verify && typeof saved.verify === 'object') {
      if (saved.verify.enabled === true) group.verify.enabled = true;
      else if (saved.verify.enabled === false) group.verify.enabled = false;
    }
    return group;
  } catch {
    return group;
  }
}

/** 本群是否开启验证：openGroups 命中一律算开；群文件里显式关掉的算关；否则看全局 */
function isVerifyOpen(guildId, verifyConfig) {
  const gid = String(guildId ?? '');
  if (gid && verifyConfig.openGroups.includes(gid)) return true;
  return verifyConfig.enabled === true;
}

/** 单个群的验证开关（写进 data/groups/<群>.json，不影响其它群） */
export function setGroupVerify(guildId, enabled) {
  saveGroup(guildId, { verify: { enabled: !!enabled } });
  return !!enabled;
}

/** 全局默认验证开关（写进 config.yaml 与例子模板） */
export function setGlobalVerify(enabled) {
  const config = getConfig();
  const openGroups = config.verify.openGroups.filter(Boolean);
  saveConfig({ verify: { ...config.verify, enabled: !!enabled, openGroups } });
  return !!enabled;
}

/** 写群级配置：只覆盖传入的字段 */
export function saveGroup(guildId, patch) {
  // 不将全局默认值固化为群设置。保留旧版及扩展字段，无法解析时禁止回写。
  const file = groupFile(guildId);
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  if (!saved || Array.isArray(saved) || typeof saved !== 'object') throw new Error('群配置格式错误，已保留原文件');
  for (const field of ['auto', 'verify', 'stats']) {
    if (patch[field]) saved[field] = { ...saved[field], ...patch[field] };
  }
  fs.mkdirSync(GROUP_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(saved, null, 2), 'utf8');
  return getGroup(guildId);
}

/** 累加统计数字 */
export function bumpStats(guildId, key, delta = 1) {
  const group = getGroup(guildId);
  const stats = { ...group.stats };
  stats[key] = (Number(stats[key]) || 0) + delta;
  saveGroup(guildId, { stats });
}
