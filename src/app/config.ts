import { parseDocument, isMap } from 'yaml';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type AdminConfig, DEFAULTS, OLD_WELCOME_TEXTS, OLD_VERIFY_TEXTS, merge, normalize } from './config-schema';
import { renderConfigYaml } from './config-yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '../..');
export const CONFIG_FILE = path.join(ROOT, 'config', 'config.yaml');
export const DEFAULT_CONFIG_FILE = path.join(ROOT, 'config', 'default_config', 'config.yaml');
export const DATA_DIR = path.join(ROOT, 'data');
export const GROUP_DIR = path.join(DATA_DIR, 'groups');

/** 配置文件的变更签名：修改时间 + 文件大小（只看 mtime 会漏掉同一毫秒内的改动） */
function fileSignature(file) {
  try {
    const info = fs.statSync(file);
    return `${info.mtimeMs}:${info.size}`;
  } catch {
    return '';
  }
}

/** 配置文件缺失/被清空时写回的默认内容 */
const DEFAULT_YAML = renderConfigYaml(DEFAULTS);

function ensureFile() {
  try {
    if (fs.existsSync(CONFIG_FILE) && fs.statSync(CONFIG_FILE).size > 0) return;
    fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
    if (fs.existsSync(DEFAULT_CONFIG_FILE) && fs.statSync(DEFAULT_CONFIG_FILE).size > 0) {
      fs.copyFileSync(DEFAULT_CONFIG_FILE, CONFIG_FILE);
    } else {
      fs.writeFileSync(CONFIG_FILE, DEFAULT_YAML, 'utf8');
    }
  } catch {}
}

let cached: AdminConfig | null = null;
let cachedMtime = '';

function readDocument() {
  const doc = parseDocument(fs.readFileSync(CONFIG_FILE, 'utf8'));
  if (doc.errors.length || (doc.contents && !isMap(doc.contents))) throw new Error('config/config.yaml 格式错误，已保留原文件');
  return doc;
}

/** 用 YAML 节点更新，保留旧配置中已有的字段及注释，包括行内映射。 */
function persist(doc: ReturnType<typeof readDocument>) {
  const text = doc.toString({ lineWidth: 0 });
  if (parseDocument(text).errors.length) throw new Error('无法生成有效的插件配置');
  fs.writeFileSync(CONFIG_FILE, text, 'utf8');
  cachedMtime = fileSignature(CONFIG_FILE);
}

export function acceptsLegacy(prefixed: boolean) {
  const { command } = getConfig();
  return command.legacyAliases && (prefixed || command.allowBareLegacy);
}

export function getConfig(): AdminConfig {
  ensureFile();
  const sig = fileSignature(CONFIG_FILE);
  if (cached && sig === cachedMtime) return cached;
  const doc = readDocument();
  const raw = doc.toJS() ?? {};
  const config = normalize(raw);
  const missing = raw.joinRequest === undefined || (isMap(doc.get('joinRequest', true)) && raw.joinRequest?.template === undefined);
  const oldWelcome = isMap(doc.get('welcome', true)) && OLD_WELCOME_TEXTS.includes(raw.welcome?.text);
  const oldVerify = isMap(doc.get('verify', true)) && OLD_VERIFY_TEXTS.includes(raw.verify?.successText);
  const missingKeys = Object.keys(DEFAULTS.command).filter(
    key => raw.command?.[key] === undefined && (raw.command === undefined || isMap(doc.get('command', true)))
  );
  if (missing || oldWelcome || oldVerify || missingKeys.length) {
    for (const key of missingKeys) doc.setIn(['command', key], DEFAULTS.command[key]);
    if (oldVerify) doc.setIn(['verify', 'successText'], config.verify.successText);
    if (missing) doc.setIn(['joinRequest', 'template'], config.joinRequest.template);
    if (oldWelcome) doc.setIn(['welcome', 'text'], config.welcome.text);
    try {
      persist(doc);
    } catch {
      /* 只读安装仍可使用内存中的迁移结果 */
    }
  }
  cachedMtime = fileSignature(CONFIG_FILE);
  cached = config;
  return config;
}

export function clearConfigCache() {
  cached = null;
  cachedMtime = '';
}

export function saveConfig(patch) {
  ensureFile();
  const doc = readDocument();
  const next = normalize(merge(doc.toJS() ?? {}, patch ?? {}));
  // 逐字段更新所有已知设置，包含连带变更的上限和默认值。
  for (const [key, value] of Object.entries(next)) {
    if (!Object.hasOwn(DEFAULTS, key)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (!isMap(doc.get(key, true))) doc.set(key, doc.createNode({}));
      for (const [name, field] of Object.entries(value)) doc.setIn([key, name], doc.createNode(field));
    } else doc.set(key, value);
  }
  persist(doc);
  cached = next;
  return next;
}
