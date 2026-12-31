import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { getConfig, ResultCode, createResult } from 'alemonjs';
import { createTestApp } from 'alemonjs/testing';
import { Playwright, BrowserManager, closeRenderers } from 'jsxp';
const { handleFrameworkAction } = await import(new URL('./framework-actions.js', import.meta.resolve('@alemonjs/qq-bot')));
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'group-admin-card-')));
const base = pathToFileURL(dir + '/').href;
const external = new Map(['jsxp', 'alemonjs', 'alemonjs/panel', 'react', 'yaml'].map(name => [name, import.meta.resolve(name)]));
// 保留每种真实请求的首份输入，同一数据交给另一主题复核，不替换 JSXP 渲染。
writeFileSync(
  join(dir, 'observe.mjs'),
  `
  import {renderComponentIsHtmlToBuffer as render} from ${JSON.stringify(external.get('jsxp'))};
  export const inputs=new Map();
  export function renderComponentIsHtmlToBuffer(view,props,options){
    const {card,theme}=props;
    const key=card.title??card.kind;
    if(theme==='qq'&&!inputs.has(key))inputs.set(key,card);
    return render(view,props,options);
  }
`
);
external.set('jsxp', base + 'observe.mjs');
const { inputs } = await import(base + 'observe.mjs');
const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (ctx.parentURL?.startsWith(base) && external.has(name)) return { shortCircuit: true, url: external.get(name) };
    return next(name, ctx);
  }
});
const layouts = [];
const inspector = new Playwright();
const originalRender = BrowserManager.prototype.render;
// 用真实输出检查格式和高度，独立浏览器只负责 DOM 溢出与文字断言。
BrowserManager.prototype.render = async function (html, options) {
  const webp = await originalRender.call(this, html, options);
  assert.equal(webp.toString('ascii', 8, 16), 'WEBPVP8 ');
  await inspector.withPage(html, { playwright: { context: { viewport: { width: 1000, height: 420 } } } }, async page => {
    layouts.push(
      await page.locator('body').evaluate(body => ({
        title: body.querySelector('h1').innerText,
        content: body.querySelector('main').innerText,
        subtitle: body.querySelector('.sub').innerText,
        coast: !!body.querySelector('.coast'),
        penguin: !!body.querySelector('#penguin'),
        token: body.querySelector('.token svg')?.dataset.qqIcon,
        qqIcons: body.querySelectorAll('[data-qq-icon]').length,
        genericIcons: body.querySelectorAll('svg[stroke="currentColor"]').length,
        bottom: body.querySelector('footer').getBoundingClientRect().bottom,
        words: [...body.querySelectorAll('.words em')].map(tag => tag.textContent),
        text: body.innerText,
        fields: [...body.querySelectorAll('.field')].map(row => row.innerText),
        overflow: [body, ...body.querySelectorAll('main *,header *,footer *')]
          .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.className || el.tagName)
      }))
    );
    layouts.at(-1).height = webp.readUInt16LE(28) & 0x3fff;
  });
  return webp;
};
const app = createTestApp({ timeoutMs: 25000 });
after(async () => {
  await app.dispose();
  getConfig().dispose();
  BrowserManager.prototype.render = originalRender;
  await closeRenderers();
  await inspector.close();
  hooks.deregister();
  rmSync(dir, { recursive: true, force: true });
});
cpSync('lib', join(dir, 'lib'), { recursive: true });
cpSync('config/default_config', join(dir, 'config/default_config'), { recursive: true });
writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
const load = file => import(base + 'lib/' + file + '.js');
const { default: plugin, router } = await load('index');
const config = await load('app/config');
assert.equal(config.ROOT, dir);
const { layout } = await load('response/cards/keyboard');
const uploads = [],
  posts = [],
  attempts = [];
const upload = async (_, body) => {
  const png = Buffer.from(body.file_data, 'base64');
  uploads.push([png.toString('ascii', 8, 12), png.readUInt16LE(26) & 0x3fff, png.readUInt16LE(28) & 0x3fff]);
  return { file_info: 'card' };
};
const routeButtons = new Map();
const send = async (_, body) => {
  for (const { buttons } of body.keyboard?.content?.rows ?? [])
    for (const { render_data, action } of buttons) {
      if (action.type === 2) routeButtons.set(action.data, { ...action, label: render_data.label });
    }
  posts.push(body);
  return { id: 'accepted' };
};
const client = { postRichMediaByGroup: upload, postRichMediaByUser: upload, groupOpenMessages: send, usersOpenMessages: send };
let failure;
let nativeImage = false;
let quotaExceeded = false;
let disableKeys = false;
const reference = 'qqbot-media://image/v1/test-card';
app.actions.on('media.resource.capabilities', () => [
  createResult(ResultCode.Ok, 'fixture', {
    combinations: {
      image: { buttonGroup: nativeImage, markdown: false },
      text: { buttonGroup: false },
      markdown: { buttonGroup: !disableKeys },
      buttonGroup: { placement: 'markdown', maxRows: 5, maxColumns: 5 }
    },
    usages: {
      message: { available: true, upload: true, scope: 'conversation' },
      markdown: { available: true, upload: true, externalUrl: true, compatibleWith: ['message'], mixedAttachments: false }
    }
  })
]);
app.actions.on('media.resource.resolve', async request => {
  if (quotaExceeded) return [{ code: ResultCode.Fail, media: { reason: 'MEDIA_QUOTA_EXCEEDED' } }];
  await upload(null, { file_data: request.payload.params.image.source.data });
  return [
    createResult(ResultCode.Ok, 'material', {
      id: 'card',
      kind: 'media-resource',
      type: 'image',
      usage: 'markdown',
      reference,
      owner: { platform: 'qq-bot', botId: 'test-bot' }
    })
  ];
});
app.actions.on('message.send', request => {
  attempts.push(request.payload.params.format.map(p => p.type));
  if (failure) {
    const result = failure;
    failure = null;
    return [result];
  }
  return handleFrameworkAction(client, request, 'test-bot');
});
let applicants, roster, blocked;
app.actions.on('request.guild.list', () => [
  createResult(ResultCode.Ok, 'requests', {
    Items: applicants ?? [{ id: 'id1', userId: 'uid1', userName: '星月', verification: { message: 'hello' }, risk: '请核实申请来源' }]
  })
]);
app.actions.on('member.blacklist.list', () => [
  createResult(ResultCode.Ok, 'blocked', { Items: blocked ?? [{ userName: '夜风' }, { userName: '小满' }] })
]);
app.actions.on('guild.info', () => [createResult(ResultCode.Ok, 'guild', { GuildName: '测试群' })]);
app.actions.on('guild.bot.info', () => [createResult(ResultCode.Ok, 'state', { role: 'admin' })]);
app.actions.on('guild.mute.get', () => [createResult(ResultCode.Ok, 'state', { global: { mode: 'none' }, members: [] })]);
app.actions.on('mention.get', () => [createResult(ResultCode.Ok, 'mentions', [])]);
let joinedAt;
const operated = [];
for (const method of [
  'member.ban',
  'member.unban',
  'member.kick',
  'member.kick.batch',
  'member.mute',
  'message.delete',
  'request.policy.update'
]) {
  app.actions.on(method, r => {
    operated.push([method, r.payload]);
    return [createResult(ResultCode.Ok, 'ok', {})];
  });
}
app.actions.on('request.policy.create', () => [createResult(ResultCode.Ok, 'new policy', { id: 'created-77', enabled: true })]);
app.actions.on('request.policy.list', () => [
  createResult(ResultCode.Ok, 'policies', { Items: [{ guildIds: ['test-room'], id: 'policy-42', enabled: true, remark: '自动接收' }] })
]);
app.actions.on('member.list', () => [
  createResult(ResultCode.Ok, 'members', {
    Items: roster ?? [
      { UserId: 'test-openid-1234567890', Role: 'owner', UserName: '小满' },
      { UserId: 'other-1234567890', UserName: '清风', Role: 'member', JoinedAt: (joinedAt ??= Date.now()) }
    ]
  })
]);
let liveRole = 'member';
const mutations = [];
app.actions.on('member.info', () => [createResult(ResultCode.Ok, 'member', { Role: liveRole })]);
for (const name of ['member.mute.batch', 'request.guild.decide']) {
  app.actions.on(name, request => {
    mutations.push(request.payload.params);
    return [createResult(ResultCode.Ok, 'ok', {})];
  });
}
await app.mount(plugin, {}, 'qq-group-admin');
async function dispatch(text, mode = 'groupMessage', fields = {}) {
  uploads.length = posts.length = attempts.length = 0;
  await app.clock.advance(1200);
  const ev = app.events[mode]({ text, platform: 'qq-bot' }, { Role: 'admin', UserName: '星河', ...fields });
  const result = await app.dispatch(ev);
  assert.deepEqual(result.errors, []);
  return posts[0];
}
function validate(body, label) {
  assert.equal(posts.length, 1, label);
  assert.equal(attempts.length, 1, label);
  assert.equal(uploads.length, 1, label);
  assert.equal(uploads[0][0], 'WEBP');
  assert.equal(uploads[0][1], 1000);
  if (nativeImage) {
    assert.equal(body.msg_type, 7);
    assert.equal(body.media.file_info, 'card');
  } else {
    assert.equal(body.msg_type, 2);
    assert.ok(body.markdown.content.includes(reference));
    assert.ok(body.markdown.content.includes(`#1000px #${uploads[0][2]}px`));
  }
  const rows = body.keyboard.content.rows;
  for (const { action } of rows.flatMap(row => row.buttons)) {
    if (action.type === 2) assert.ok(action.data.startsWith('/'), action.data);
  }
  assert.ok(rows.length > 0 && rows.length <= 5);
  for (const row of rows) {
    assert.ok(row.buttons.length > 0 && row.buttons.length <= 5);
    assert.ok(row.buttons.reduce((n, b) => n + Array.from(b.render_data.label).length, 0) <= 8);
  }
  console.info(label, uploads[0].slice(1).join('x'), rows.map(r => r.buttons.length).join('+'));
  return rows.flatMap(r => r.buttons.map(b => b.action));
}
test('real help WEBP and keyboard share the same QQ group and C2C post', async () => {
  for (const mode of ['groupMessage', 'privateMessage']) {
    const actions = validate(await dispatch('/群管帮助', mode, { Role: 'member' }), mode);
    assert.ok(uploads[0][2] < 2200);
    assert.ok(actions.every(a => a.type === 2 && a.enter));
    assert.equal(actions.find(a => a.data === '/群管面板').permission.type, 1);
    assert.equal(actions.find(a => a.data === '/群管发言榜').permission.type, 2);
  }
});
test('panel, requests and rank retain callback permissions', async () => {
  const buttons = validate(await dispatch('/群管面板'), 'panel');
  for (const data of ['/群管全员禁言', '/群管解除全员禁言']) {
    const action = buttons.find(a => a.data === data);
    assert.equal(action.type, 1);
    assert.equal(action.permission.type, 1);
  }
  const approval = validate(await dispatch('/入群申请'), 'requests');
  assert.match(layouts.at(-1).text, /hello[\s\S]*风险提示：请核实申请来源/);
  assert.deepEqual(
    approval.map(a => a.data),
    ['join_ok:id1:uid1', 'join_no:id1:uid1']
  );
  assert.ok(approval.every(a => a.type === 1 && a.permission.type === 1));
  const nick = await load('infrastructure/storage/nickname');
  const speak = await load('infrastructure/storage/speak');
  for (const [index, name] of ['浅夏', '云间拾月', '薄荷与柠檬', '北海以北', '长安', 'Orbit', '小满', '风筝', '岛屿来信'].entries()) {
    const id = 'viewer' + index;
    nick.rememberName('test-room', id, name);
    for (let i = 0; i < 125 - index * 13; i++) speak.rememberSpeak('test-room', id);
  }
  validate(await dispatch('/群管发言榜 7'), 'rank');
});
test('manual text help and unauthorized users do not receive image buttons', async () => {
  for (const cmd of ['/群管帮助 文字', '/群管面板']) {
    await dispatch(cmd, 'groupMessage', { Role: 'member' });
    assert.deepEqual(attempts, [['Text']]);
  }
});
test('explicit pre-delivery rejection can retry, ambiguous delivery never duplicates', async t => {
  nativeImage = true;
  t.after(() => {
    nativeImage = false;
  });
  validate(await dispatch('/群管帮助'), 'native group');
  validate(await dispatch('/群管帮助', 'privateMessage'), 'native private');
  failure = { code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } };
  const body = await dispatch('/群管帮助');
  assert.equal(attempts.length, 2);
  assert.equal(body.msg_type, 2);
  assert.ok(body.markdown.content.includes(reference));
  assert.ok(body.keyboard.content.rows.length);
  failure = { code: ResultCode.Fail, message: 'ETIMEDOUT' };
  await dispatch('/群管帮助');
  assert.equal(attempts.length, 1);
  assert.equal(posts.length, 0);
});
test('layout respects Unicode, original data and five-row limits', () => {
  const button = { title: '通过 1', data: 'join_ok:42:u' };
  assert.deepEqual(layout([[button, button]]), [[button]]);
  assert.throws(() => layout([Array.from({ length: 26 }, (_, i) => ({ title: '字', data: String(i) }))]), RangeError);
});
test('verification card carries one native challenge, original label data and actor mention', async () => {
  const verify = await load('features/verification/session');
  config.saveConfig({ verify: { enabled: true, delaySeconds: 0, choiceCount: 9, choiceTargets: 2, choiceSets: ['digit'] } });
  const ev = app.events.groupMessage(
    { userId: 'new-member', groupId: 'new-group', platform: 'qq-bot' },
    { Role: 'member', UserName: '小明' }
  );
  uploads.length = posts.length = attempts.length = 0;
  const run = await app.runHandler(e => verify.startVerify(e), ev);
  assert.deepEqual(run.errors, []);
  const actions = validate(posts[0], 'verification');
  assert.equal(actions.length, 9);
  assert.equal(actions.filter(a => a.data.includes(':1:')).length, 2);
  assert.ok(actions.every(a => a.type === 1 && a.data.startsWith('vfy:')));
  for (const action of actions) {
    assert.equal(action.permission.type, 0);
    assert.deepEqual(action.permission.specify_user_ids, ['new-member']);
  }
  assert.match(posts[0].markdown.content, /new-member/);
  verify.clearPending();
});
test('image upload failure keeps the approval controls in a single Markdown fallback', async () => {
  failure = { code: ResultCode.Fail, message: '媒体上传失败' };
  const body = await dispatch('/入群申请');
  assert.equal(attempts.length, 2);
  assert.equal(posts.length, 1);
  assert.equal(body.msg_type, 2);
  assert.equal(body.keyboard.content.rows[0].buttons[0].action.data, 'join_ok:id1:uid1');
  assert.equal(body.keyboard.content.rows[0].buttons[0].action.permission.type, 1);
});

test('ordinary information panels send native keyboards and explicit openids remain copyable', async () => {
  for (const [command, label] of [
    ['群信息', 'group'],
    ['群成员', 'members'],
    ['群管禁言状态', 'muted'],
    ['群管开关', 'guard'],
    ['群管验证状态', 'status'],
    ['群管刷屏设置', 'flood'],
    ['群管黑名单', 'blocked'],
    ['群管违禁词', 'words'],
    ['进群验证', 'settings'],
    ['群管潜水榜 7', 'dormant'],
    ['查看从未发言的人', 'silent'],
    ['清理从未发言的人', 'cleanup']
  ]) {
    const body = await dispatch('/' + command);
    validate(body, label);
    if (label === 'status' || label === 'settings') {
      const { fields } = layouts.at(-1);
      for (const key of ['进群验证', '点选验证', '到期前提醒', '验证期间禁言', '群管理跳过验证']) {
        assert.ok(
          fields.some(line => line.startsWith(key)),
          key
        );
      }
    }
    if (label === 'cleanup') assert.doesNotMatch(layouts.at(-1).text, /群管确认清理|群管取消清理/);
    if (label === 'cleanup') assert.match(body.markdown.content, /\/群管确认清理从未发言的人/);
  }
  await dispatch('/群成员 openid');
  assert.ok(posts[0].keyboard);
  assert.match(posts[0].markdown.content, /test-openid-1234567890/);
});
test('unauthorized interaction cannot trigger an all-member mute', async () => {
  const ev = app.events.interaction({ text: '全员禁言', platform: 'qq-bot' }, { Role: 'member' });
  const run = await app.dispatch(ev);
  assert.deepEqual(run.errors, []);
  assert.ok(!run.actions.some(a => a.name === 'member.mute.batch'));
});

test('every native command routes back through its intended access check', async t => {
  const command = config.getConfig().command;
  t.after(() => config.saveConfig({ command }));
  config.saveConfig({ command: { legacyAliases: false } });
  const publicCommands = ['/群管帮助', '/群管帮助 文字', '/群管发言榜', '/群管发言榜 1', '/群管发言榜 7', '/群管发言榜 30'];
  const restricted = [
    '/群管面板',
    '/群信息',
    '/群成员',
    '/群管禁言状态',
    '/入群申请',
    '/群管验证状态',
    '/群管开关',
    '/群管开关 开',
    '/群管违禁词',
    '/群管刷屏设置',
    '/群管潜水榜 7',
    '/查看从未发言的人'
  ];
  const seen = new Set();
  for (const cmd of ['/群管帮助', '/群管面板', '/群管发言榜', '/群管开关', '/清理从未发言的人']) {
    const actions = validate(await dispatch(cmd), cmd);
    for (const a of actions.filter(a => a.type === 2)) {
      assert.equal(a.enter, true);
      assert.equal(a.permission.type, publicCommands.includes(a.data) ? 2 : 1, a.data);
      seen.add(a.data);
    }
  }
  assert.deepEqual(seen, new Set([...publicCommands, ...restricted]));
  for (const cmd of seen) {
    const admin = restricted.includes(cmd);
    if (admin) {
      const denied = await dispatch(cmd, 'groupMessage', { Role: 'member' });
      if (cmd.startsWith('/查看')) assert.equal(denied, undefined);
      else assert.match(denied.content, /群管理员/, cmd);
    }
    const result = await dispatch(cmd, 'groupMessage', { Role: admin ? 'admin' : 'member' });
    if (cmd === '/群管帮助 文字') assert.match(result.content, /群管帮助/);
    else validate(result, cmd);
  }
});

test('panel callbacks enforce live roles and run the exact operation', async t => {
  const command = config.getConfig().command;
  t.after(() => config.saveConfig({ command }));
  config.saveConfig({ command: { legacyAliases: false } });
  const callbacks = validate(await dispatch('/群管面板'), 'callbacks').filter(a => a.type === 1);
  assert.deepEqual(
    callbacks.map(a => a.data),
    ['/群管禁言状态', '/群成员', '/群管全员禁言', '/群管解除全员禁言', '/群信息', '/群管帮助']
  );
  mutations.length = 0;
  for (const a of callbacks) {
    const restricted = a.data !== '/群管帮助';
    assert.equal(a.permission.type, restricted ? 1 : 2);
    liveRole = 'member';
    if (restricted) assert.equal(await dispatch(a.data, 'interaction', { Role: undefined }), undefined);
    liveRole = restricted ? 'admin' : 'member';
    const result = await dispatch(a.data, 'interaction', { Role: undefined });
    if (a.data.includes('全员')) {
      validate(result, a.data === '/群管全员禁言' ? 'muteall' : 'unmuteall');
      assert.equal(mutations.at(-1).members[0].operation, a.data === '/群管全员禁言' ? 'add' : 'del');
    } else {
      validate(result, a.data);
      assert.ok(result.event_id);
      assert.equal(result.msg_id, undefined);
    }
  }
  assert.equal(mutations.length, 2);
});

test('owner-only approvals reject demoted owners, malformed callbacks and extra fields', async () => {
  config.saveConfig({ joinRequest: { approval: 'owner' } });
  const actions = validate(await dispatch('/入群申请'), 'owner approval');
  const roles = await load('infrastructure/storage/roles');
  mutations.length = 0;
  for (const a of actions) {
    roles.rememberRole('test-room', 'test-user', 'owner');
    liveRole = 'admin';
    await dispatch(a.data, 'interaction', { Role: undefined });
    liveRole = 'owner';
    await dispatch(a.data + ':extra', 'interaction', { Role: undefined });
    const response = await dispatch(a.data, 'interaction', { Role: undefined });
    if (a.data.startsWith('join_ok:')) validate(response, 'decision');
    else assert.match(response.markdown.content, /已处理/);
  }
  assert.deepEqual(
    mutations.map(p => [p.requestId, p.userId, p.approve]),
    [['id1', 'uid1', true]]
  );
});

test('material quota cannot split a card into two messages', async t => {
  quotaExceeded = true;
  t.after(() => {
    quotaExceeded = false;
  });
  const result = await dispatch('/群管帮助');
  assert.equal(posts.length, 1);
  assert.equal(attempts.length, 1);
  assert.equal(result.msg_type, 2);
  assert.ok(result.keyboard.content.rows.length);
  assert.match(result.markdown.content, /群管帮助/);
});

test('join notices do not reply to synthetic message IDs', async () => {
  uploads.length = posts.length = attempts.length = 0;
  const ev = app.events.event('notice.create', {
    Platform: 'qq-bot',
    GuildId: 'notice-room',
    SpaceId: 'GROUP:notice-room',
    UserId: 'applicant',
    MessageId: 'group_join_request_notice-room_r9',
    _tag: 'GROUP_JOIN_REQUEST',
    value: { member_openid: 'applicant', join_request_id: 'r9', username: '新人' }
  });
  const run = await app.dispatch(ev);
  assert.deepEqual(run.errors, []);
  const actions = validate(posts[0], 'join notice');
  assert.equal(posts[0].msg_id, undefined);
  assert.deepEqual(
    actions.map(a => a.data),
    ['join_ok:r9:applicant', 'join_no:r9:applicant']
  );
  assert.ok(actions.every(a => a.type === 1 && a.permission.type === 1));
});

test('unavailable keyboards never arm a verification timeout', async t => {
  const verify = await load('features/verification/session');
  disableKeys = true;
  t.after(() => {
    disableKeys = false;
    verify.clearPending();
  });
  config.saveConfig({ verify: { enabled: true, delaySeconds: 0 } });
  const ev = app.events.groupMessage({ userId: 'unavailable', groupId: 'disabled', platform: 'qq-bot' });
  uploads.length = posts.length = attempts.length = 0;
  const run = await app.runHandler(e => verify.startVerify(e), ev);
  assert.deepEqual(run.errors, []);
  assert.equal(verify.pendingCount(), 0);
  assert.equal(attempts.length, 0);
});

test('profile captions, policy IDs and settings keep controls separate from the image', async () => {
  const uid = 'test-openid-1234567890';
  for (const [cmd, label, value] of [
    ['/群管我的openid', 'self', 'test-user'],
    ['/群管查昵称 ' + uid, 'profile', uid],
    ['/群管自动审批', 'policy', 'policy-42']
  ]) {
    const body = await dispatch(cmd);
    validate(body, label);
    assert.ok(body.markdown.content.includes(value), label);
    assert.ok(!layouts.at(-1).text.includes(value), label);
  }
  for (const cmd of ['/群管违禁词 添加 样例词', '/群管刷屏设置 10 9 600', '/进群验证 关', '/群管开启验证']) {
    const buttons = validate(await dispatch(cmd), cmd);
    const inputs = buttons.filter(a => a.data.match(/添加|删除|刷屏设置 $|重新验证/));
    assert.ok(inputs.length, cmd);
    assert.ok(inputs.every(a => !a.enter && a.permission.type === 1));
  }
});
test('bound actions are restricted to admins and original targets, and consumed once', async () => {
  const uid = 'test-openid-1234567890';
  for (const [cmd, label, undo, method] of [
    ['禁言', 'mute', 'unmute', 'member.mute'],
    ['拉黑', 'ban', 'unban', 'member.unban']
  ]) {
    const buttons = validate(await dispatch('/群管' + cmd + ' ' + uid), label);
    const action = buttons.find(a => a.data.startsWith('admin:'));
    assert.equal(action.permission.type, 1);
    const n = operated.length;
    await dispatch(action.data, 'interaction', { Role: 'member' });
    await dispatch(action.data, 'interaction', { Role: 'admin', GuildId: 'other-room' });
    assert.equal(operated.length, n);
    validate(await dispatch(action.data, 'interaction'), undo);
    assert.equal(operated.at(-1)[0], method);
    assert.equal(operated.at(-1)[1].UserId, uid);
    await dispatch(action.data, 'interaction');
    assert.equal(operated.length, n + 1);
  }
  validate(await dispatch('/群管踢人 ' + uid + ' second-user-1234567890'), 'kick');
  validate(await dispatch('/清理从未发言的人'), 'cleanup');
  validate(await dispatch('/群管确认清理从未发言的人'), 'cleanreport');
});
test('manual verification release has its own result', async () => {
  const verify = await load('features/verification/session');
  const uid = 'verified-user-123456';
  const ev = app.events.groupMessage({ userId: uid, groupId: 'test-room', platform: 'qq-bot' }, { Role: 'member' });
  liveRole = 'member';
  await app.runHandler(e => verify.startVerify(e), ev);
  validate(await dispatch('/群管绕过验证 ' + uid), 'release');
});
test('native image mode keeps captions, actor mentions and the keyboard in one request', async t => {
  nativeImage = true;
  t.after(() => {
    nativeImage = false;
  });
  for (const [cmd, expected] of [
    ['/群管我的openid', 'test-user'],
    ['/群管自动审批', 'policy-42'],
    ['/清理从未发言的人', '/群管确认清理从未发言的人']
  ]) {
    const body = await dispatch(cmd);
    validate(body, 'native ' + cmd);
    assert.ok(body.content?.includes(expected), cmd + ' ' + body.content);
    assert.ok(!layouts.at(-1).text.includes(expected), cmd);
  }
});
test('every registered route returns the intended QQ bubble or a silent recall', async t => {
  const uid = 'other-1234567890';
  const args = {
    群管禁言: ' ' + uid + ' 10m',
    群管解禁: ' ' + uid,
    群管拉黑: ' ' + uid,
    群管解除拉黑: ' ' + uid,
    群管踢人: ' ' + uid,
    群管查昵称: ' ' + uid,
    群管通过: ' 1',
    群管同意: ' 2',
    群管拒绝: ' 3 原因',
    群管重新验证: ' ' + uid,
    群管绕过验证: ' ' + uid
  };
  const routes = router.inspect()[0].routes.map(r => r.path);
  assert.equal(routes.length, 34);
  const groups = await load('infrastructure/storage/groups');
  const previous = groups.getGroup('test-room').verify.enabled;
  groups.setGroupVerify('test-room', false);
  applicants = Array.from({ length: 6 }, (_, i) => ({
    id: 'audit' + i,
    userId: 'applicant' + i,
    userName: '申请人' + i,
    verification: { message: '入群理由' + i }
  }));
  t.after(() => {
    groups.setGroupVerify('test-room', previous);
    applicants = undefined;
  });
  liveRole = 'member';
  for (const word of routes) {
    if (word === '群管重新验证') groups.setGroupVerify('test-room', true);
    const cmd = '/' + word + (args[word] ?? '');
    const body = await dispatch(cmd, 'groupMessage', { Role: 'owner' });
    if (word === '群管撤回') {
      assert.equal(operated.at(-1)[0], 'message.delete');
      assert.equal(posts.length, 0);
      continue;
    }
    if (word === '群管刷新成员') {
      assert.equal(posts.length, 1);
      assert.ok(body.keyboard);
      assert.match(body.markdown.content, /缓存已清空/);
      continue;
    }
    const actions = validate(body, 'route ' + cmd);
    if (word === '入群申请') {
      assert.equal(actions.length, 10);
      assert.match(layouts.at(-1).text, /申请人5/);
    }
    if (word === '群管绕过验证') assert.match(layouts.at(-1).text, /清风/);
    if (word === '群管拒绝') assert.match(layouts.at(-1).text, /原因/);
    if (word === '群管重新验证') assert.ok(actions.every(a => a.permission.type === 0 && a.permission.specify_user_ids.includes(uid)));
  }
});
test('paged members and blacklist keep numbering, captions and next-page actions aligned', async t => {
  const { clearMemberCache } = await load('infrastructure/platform/members');
  roster = Array.from({ length: 51 }, (_, i) => ({ UserId: 'uid-0000000000000' + i, UserName: '成员' + i, Role: 'member' }));
  blocked = roster.map(x => ({ userId: x.UserId, userName: x.UserName }));
  clearMemberCache('test-room');
  t.after(() => {
    roster = blocked = undefined;
    clearMemberCache('test-room');
  });
  for (const [name, size] of [
    ['群成员', 25],
    ['群管黑名单', 20]
  ]) {
    const cmd = '/' + name;
    const actions = validate(await dispatch(cmd + ' 2'), cmd + ' 2');
    for (const n of [1, 3]) assert.ok(actions.some(a => a.data === cmd + ' ' + n));
    const copy = actions.find(a => a.data.includes('openid'));
    const body = await dispatch(copy.data);
    assert.equal(posts.length, 1);
    const content = body.markdown.content;
    assert.match(content, /第 2\/3 页/);
    assert.ok(content.trim().endsWith(roster[2 * size - 1].UserId));
    assert.ok(body.keyboard.content.rows.flatMap(r => r.buttons).some(b => b.action.data === cmd + ' 2'));
  }
});
test('settings actions, confirmation, long lists and empty states keep their intended controls', async t => {
  const groups = await load('infrastructure/storage/groups');
  const gid = 'test-room';
  const auto = groups.getGroup(gid).auto;
  t.after(() => {
    applicants = blocked = undefined;
    groups.saveGroup(gid, { auto });
  });
  for (const [cmd, expected] of [
    ['/群管自动审批 关', '/群管自动审批 开'],
    ['/群管开关 关', '/群管开关 开'],
    ['/群管违禁词 删除 样例词', '/群管违禁词 添加'],
    ['/群管违禁词 添加 新词', '/群管违禁词 删除']
  ]) {
    const result = validate(await dispatch(cmd), cmd);
    assert.ok(
      result.some(a => a.data.trim() === expected),
      cmd
    );
  }
  const created = await dispatch('/群管自动审批 开', 'groupMessage', { GuildId: 'new-policy' });
  validate(created, 'createdpolicy');
  assert.match(created.markdown.content, /created-77/);
  assert.doesNotMatch(layouts.at(-1).text, /created-77/);
  const confirmation = await dispatch('/群管违禁词 清空');
  assert.doesNotMatch(confirmation.markdown.content, /确认清空 |[a-f0-9-]{36}/);
  const action = confirmation.keyboard.content.rows[0].buttons[0].action;
  assert.equal(action.permission.type, 1);
  assert.equal(action.type, 1);
  await dispatch(action.data, 'interaction', { Role: 'member' });
  assert.ok(groups.getGroup(gid).auto.words.includes('新词'));
  validate(await dispatch(action.data, 'interaction'), 'clear');
  assert.equal(groups.getGroup(gid).auto.words.length, 0);
  const bad = await dispatch('/群管刷屏设置 4 错误 400');
  assert.match(bad.content, /用法/);
  const preview = validate(await dispatch('/清理从未发言的人'), 'preview');
  const cancel = preview.find(a => a.data.startsWith('admin:'));
  assert.equal(cancel.permission.type, 1);
  const cancelled = await dispatch(cancel.data, 'interaction');
  assert.match(cancelled.markdown.content, /已取消/);
  assert.equal(cancelled.keyboard.content.rows[0].buttons[0].action.data, '/查看从未发言的人');
  applicants = blocked = [];
  validate(await dispatch('/入群申请'), 'emptyrequests');
  validate(await dispatch('/群管黑名单'), 'emptyblocked');
});
test('every emitted command button resolves to a canonical route with its declared audience and submission mode', async () => {
  const open = new Set(['群管帮助', '群管', '群管发言榜', '群管我的openid']);
  const prefill = ['/群管违禁词 添加', '/群管违禁词 删除', '/群管刷屏设置', '/群管重新验证', '/群管绕过验证', '/群管解除拉黑'];
  const { parseSilentArgs } = await load('features/cleanup/commands');
  console.info('unique command buttons', routeButtons.size);
  assert.ok(routeButtons.size > 30);
  for (const [data, a] of routeButtons) {
    assert.ok(data.startsWith('/'), data);
    const word = data.slice(1).split(' ')[0];
    if (!parseSilentArgs(word)) assert.equal(router.match({ name: 'message.create', MessageText: data.trim() }).matchedPath, word, data);
    assert.equal(a.permission.type, open.has(word) ? 2 : 1, data);
    const input = prefill.includes(data.trim()) && ['添加', '删除', '修改设置', '重新验证', '放行', '解除拉黑'].includes(a.label);
    assert.equal(a.enter, !input, data);
  }
});
test('long content stays inside the WEBP and the last entry remains visible', async () => {
  const { renderCard } = await load('response/cards/send');
  const long = '测试昵称' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(3);
  const list = (title, lines) => ({ kind: 'list', title, subtitle: '边界检查', lines });
  for (const card of [
    list(
      '群成员',
      Array.from({ length: 25 }, (_, i) => i + 1 + '. ' + long + ' [管理]')
    ),
    list('群信息', ['群名：' + long, '人数：999', '全员禁言：关', '本群累计：禁言 0 次']),
    list('验证状态', ['· ' + long + '｜同学 剩 5 分钟，还有 3 次机会']),
    { ...list('违禁词', [long + '、测试、完整词', '添加：/群管违禁词 添加 关键词']), words: [long, '测试、完整词'] },
    list(
      '清理预览',
      Array.from({ length: 30 }, (_, i) => i + 1 + '. ' + long + ' 入群 2026-12-01')
    ),
    {
      kind: 'rank',
      title: '发言榜',
      subtitle: long,
      total: 123456789,
      rows: Array.from({ length: 10 }, () => ({ name: long, count: 123456789, percent: '10%', last: '12-31 18:05', barPercent: 100 }))
    },
    {
      kind: 'applications',
      title: '入群申请',
      subtitle: '50 人',
      entries: Array.from({ length: 50 }, (_, i) => ({
        name: '成员' + i,
        source: '主动申请',
        detail: i === 49 ? long.repeat(6) : '申请加入'
      }))
    }
  ]) {
    const png = await renderCard(card, 'qq-bot');
    assert.equal(png.readUInt16LE(26) & 0x3fff, 1000, card.title);
    const layout = layouts.at(-1);
    assert.ok(layout.text.replace(/\s/g, '').includes(long), card.title);
    if (card.title === '违禁词') assert.deepEqual(layout.words, card.words);
    if (card.title === '入群申请') assert.ok(layout.text.replace(/\s/g, '').includes(long.repeat(6)));
    if (card.title === '验证状态') assert.match(layout.text, /｜同学/);
  }
});
test('QQ and neutral cards retain identical information with separate artwork', async () => {
  const expected = {
    成员身份: 'user-circle',
    成员禁言: 'sound-mute-1',
    解除禁言: 'task-checked',
    全员禁言: 'sound-mute-1',
    全员解禁: 'task-checked',
    移出成员: 'user-blocked',
    拉黑成员: 'user-blocked',
    解除拉黑: 'usergroup-add',
    审批结果: 'mail',
    自动审批: 'chat-setting',
    验证放行: 'secured',
    清理报告: 'delete-time',
    我的标识: 'user-circle',
    群管帮助: 'chat-bubble-help',
    群管面板: 'dashboard',
    群成员: 'usergroup',
    群信息: 'info-circle',
    黑名单: 'user-blocked',
    禁言状态: 'sound-mute-1',
    自动群管: 'chat-setting',
    违禁词: 'chat-error',
    刷屏设置: 'alarm',
    入群申请: 'mail',
    新的入群申请: 'usergroup-add',
    进群验证: 'lock-checked',
    验证状态: 'task-checked',
    入群验证: 'secured',
    发言榜: 'chart-bar',
    潜水榜: 'moon',
    未发言成员: 'user-invisible',
    清理预览: 'delete-time'
  };
  const { renderCard } = await load('response/cards/send');
  const originals = new Map();
  for (const layout of layouts) {
    assert.equal(layout.token, expected[layout.title], layout.title);
    assert.ok(layout.penguin && !layout.coast && !layout.genericIcons, layout.title);
    if (!originals.has(layout.title)) originals.set(layout.title, layout);
  }
  assert.equal(inputs.size, Object.keys(expected).length);
  for (const card of inputs.values()) {
    const png = await renderCard(card, 'other');
    assert.ok(png);
    const neutral = layouts.at(-1);
    assert.ok(neutral.coast && !neutral.penguin && !neutral.qqIcons, neutral.title);
    assert.doesNotMatch(neutral.text, /QQ 群管/);
    const qq = originals.get(neutral.title);
    assert.equal(neutral.content, qq.content, neutral.title);
    assert.equal(neutral.subtitle, qq.subtitle, neutral.title);
  }
});
test('concurrent help and panel requests share only their own theme cache', async () => {
  const { renderCard, clearCardCache } = await load('response/cards/send');
  clearCardCache();
  for (const kind of ['help', 'panel']) {
    const [qq, neutral, qqAgain, unknown] = await Promise.all(
      ['qq-bot', 'other', 'qq-bot', undefined].map(platform => renderCard({ kind }, platform))
    );
    assert.ok(qq && neutral && !qq.equals(neutral));
    assert.equal(qqAgain, qq);
    assert.equal(unknown, neutral);
    assert.equal(await renderCard({ kind }, 'qq-bot'), qq);
    assert.equal(await renderCard({ kind }), neutral);
  }
});
test('all 31 card screens render without clipping', () => {
  for (const layout of layouts) {
    assert.ok(layout.bottom <= layout.height + 1, layout.title);
    assert.doesNotMatch(layout.text, /#(?!序号)\p{Script=Han}/u);
  }
  assert.equal(new Set(layouts.map(x => x.title)).size, 31);
  assert.deepEqual(
    layouts.filter(x => x.overflow.length).map(({ title, overflow }) => [title, overflow]),
    []
  );
});
