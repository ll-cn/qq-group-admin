// 只迁移旧版原样发布过的文案，保留用户定制内容。
export const OLD_WELCOME_TEXTS = ['欢迎 {user} 加入本群，可以发#帮助查看机器人功能', '欢迎 {user} 加入本群，可以发 /帮助 查看机器人功能'];
export const OLD_VERIFY_TEXTS = ['验证通过，欢迎 {user} 加入本群。', '验证通过，欢迎 {user} 加入本群，可以发 /帮助 查看机器人功能'];

/** 进程级默认配置（与 DEFAULT_YAML 保持同结构） */
export const DEFAULTS = {
  configVersion: 1,
  command: { legacyAliases: true, allowBareLegacy: false },
  defaultMuteSeconds: 600,
  maxMuteSeconds: 2592000,
  verifyAfterMute: true,
  memberCacheSeconds: 600,
  memberMaxPages: 4,
  auto: {
    enabled: false,
    floodSeconds: 10,
    floodCount: 8,
    floodMuteSeconds: 600,
    bannedMuteSeconds: 600,
    words: [] as string[]
  },
  joinRequest: {
    notify: true,
    buttons: true,
    approval: 'admin',
    template: ['**有新成员申请加群**', '', '昵称：{name}', '验证消息：{verify}', '{qa}', '来源：{source}', '风险：{risk}', '{bot}']
  },
  welcome: {
    enabled: true,
    mention: true,
    text: '欢迎 {user} 加入本群，可以发 /群管帮助 查看群管功能'
  },
  leave: {
    enabled: false,
    text: '{user} 退出了群聊'
  },
  verify: {
    enabled: false,
    openGroups: [] as string[],
    times: 5,
    timeout: 300,
    remindSeconds: 60,
    choiceCount: 9,
    choiceTargets: 2,
    choiceSets: ['lower', 'upper', 'digit', 'cn'],
    delaySeconds: 3,
    muteDuring: false,
    blockAdmins: true,
    choicePrompt: '欢迎 {user} 加入本群！\n为了确认你不是机器人，请在「{time}」内依次点出：{answer}。\n\n{title}',
    successText: '验证通过，欢迎 {user} 加入本群，可以发 /群管帮助 查看群管功能',
    timeoutText: '还没点完验证字符，先把位置腾出来，请重新申请入群。',
    failKickText: '连续点错，已移出群聊，请重新申请入群。',
    remindText: '还有 {left} 秒，请依次点出：{answer}'
  },
  web: {
    token: ''
  },
  expose: {
    writes: true
  }
};

export function merge(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === null) continue;
    const prev = out[key];
    if (prev && typeof prev === 'object' && !Array.isArray(prev) && typeof value === 'object' && !Array.isArray(value))
      out[key] = merge(prev, value);
    else out[key] = value;
  }
  return out;
}

function positive(value, def) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : def;
}

/** 把读到的原始配置夹到合法范围 */
export function normalize(raw): AdminConfig {
  const auto = raw?.auto ?? {};
  const joinRequest = raw?.joinRequest ?? {};
  const base = merge(DEFAULTS, raw);
  base.configVersion = positive(base.configVersion, 1);
  base.maxMuteSeconds = Math.max(60, Math.min(positive(base.maxMuteSeconds, 2592000), 2592000));
  base.command = {
    legacyAliases: base.command?.legacyAliases !== false,
    allowBareLegacy: base.command?.allowBareLegacy === true
  };
  base.defaultMuteSeconds = Math.min(positive(base.defaultMuteSeconds, 600), base.maxMuteSeconds);
  base.verifyAfterMute = base.verifyAfterMute !== false;
  base.memberCacheSeconds = positive(base.memberCacheSeconds, 600);
  base.memberMaxPages = Math.max(1, Math.min(positive(base.memberMaxPages, 4), 10));
  base.auto = {
    enabled: !!auto.enabled,
    floodSeconds: Math.max(1, positive(auto.floodSeconds, 10)),
    floodCount: Math.max(2, positive(auto.floodCount, 8)),
    floodMuteSeconds: Math.min(positive(auto.floodMuteSeconds, 600), base.maxMuteSeconds),
    bannedMuteSeconds: Math.min(positive(auto.bannedMuteSeconds, 600), base.maxMuteSeconds),
    words: Array.isArray(auto.words) ? auto.words.filter(w => typeof w === 'string' && w.trim()).map(w => w.trim()) : []
  };
  let template = DEFAULTS.joinRequest.template;
  if (Array.isArray(joinRequest.template)) {
    const list = joinRequest.template.filter(item => typeof item === 'string');
    if (list.length) template = list;
  } else if (typeof joinRequest.template === 'string') {
    const list = joinRequest.template.split(/\r?\n/);
    if (list.length) template = list;
  }
  base.joinRequest = {
    notify: joinRequest.notify !== false,
    buttons: joinRequest.buttons !== false,
    approval: joinRequest.approval === 'owner' ? 'owner' : 'admin',
    template
  };
  const welcomeText = typeof base.welcome?.text === 'string' && base.welcome.text.trim() ? base.welcome.text : DEFAULTS.welcome.text;
  base.welcome = {
    enabled: !!base.welcome?.enabled,
    mention: base.welcome?.mention !== false,
    text: OLD_WELCOME_TEXTS.includes(welcomeText) ? DEFAULTS.welcome.text : welcomeText
  };
  base.leave = {
    enabled: !!base.leave?.enabled,
    text: typeof base.leave?.text === 'string' && base.leave.text.trim() ? base.leave.text : DEFAULTS.leave.text
  };
  const verify = base.verify ?? {};
  const defaults = DEFAULTS.verify;
  const pickText = (value, fallback) => (typeof value === 'string' && value.trim() ? value : fallback);
  const successRaw = pickText(verify.successText, defaults.successText);
  base.verify = {
    enabled: verify.enabled === true,
    openGroups: Array.isArray(verify.openGroups)
      ? verify.openGroups.filter(item => typeof item === 'string' && item.trim()).map(item => item.trim())
      : [],
    times: Math.max(1, Math.min(positive(verify.times, defaults.times), 20)),
    timeout: Math.max(30, Math.min(positive(verify.timeout, defaults.timeout), 3600)),
    remindSeconds: Math.min(positive(verify.remindSeconds, defaults.remindSeconds), 3600),
    choiceCount: Math.max(4, Math.min(positive(verify.choiceCount, defaults.choiceCount), 12)),
    choiceTargets: Math.max(1, Math.min(positive(verify.choiceTargets, defaults.choiceTargets), 3)),
    choiceSets: Array.isArray(verify.choiceSets)
      ? verify.choiceSets.map(item => String(item).trim()).filter(item => ['lower', 'upper', 'digit', 'cn'].includes(item))
      : defaults.choiceSets,
    delaySeconds: Math.min(positive(verify.delaySeconds, defaults.delaySeconds), 300),
    muteDuring: verify.muteDuring === true,
    blockAdmins: verify.blockAdmins !== false,
    choicePrompt: pickText(verify.choicePrompt, defaults.choicePrompt),
    successText: OLD_VERIFY_TEXTS.includes(successRaw) ? defaults.successText : successRaw,
    timeoutText: pickText(verify.timeoutText, defaults.timeoutText),
    failKickText: pickText(verify.failKickText, defaults.failKickText),
    remindText: typeof verify.remindText === 'string' ? verify.remindText : defaults.remindText
  };
  base.verify.choiceTargets = Math.min(base.verify.choiceTargets, Math.max(1, base.verify.choiceCount - 2));
  base.web = {
    token: typeof base.web?.token === 'string' ? base.web.token.trim() : ''
  };
  base.expose = {
    writes: base.expose?.writes !== false
  };
  return base;
}

export type AdminConfig = typeof DEFAULTS;
