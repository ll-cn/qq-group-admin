import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { getConfig, ResultCode, createResult } from 'alemonjs';
import { createTestApp } from 'alemonjs/testing';
import { Playwright } from 'jsxp';
const { handleFrameworkAction } = await import(new URL('./framework-actions.js', import.meta.resolve('@alemonjs/qq-bot')));
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'group-admin-card-')));
const base = pathToFileURL(dir + '/').href;
const external = new Map(['jsxp', 'alemonjs', 'react', 'yaml'].map(name => [name, import.meta.resolve(name)]));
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
const instances = new Set(),
  start = Playwright.prototype.start;
Playwright.prototype.start = function (...args) {
  instances.add(this);
  return start.apply(this, args);
};
const layouts = [];
const withPage = Playwright.prototype.withPage;
Playwright.prototype.withPage = function (html, options, render) {
  return withPage.call(this, html, options, async page => {
    const png = await render(page);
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
    layouts.at(-1).height = png.readUInt32BE(20);
    return png;
  });
};
const app = createTestApp({ timeoutMs: 25000 });
after(async () => {
  await app.dispose();
  getConfig().dispose();
  Playwright.prototype.start = start;
  Playwright.prototype.withPage = withPage;
  for (const renderer of instances) await renderer.close();
  hooks.deregister();
  rmSync(dir, { recursive: true, force: true });
});
cpSync('lib', join(dir, 'lib'), { recursive: true });
cpSync('config/default_config', join(dir, 'config/default_config'), { recursive: true });
writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
const load = file => import(base + 'lib/' + file + '.js');
const { default: plugin } = await load('index');
const config = await load('app/config');
assert.equal(config.ROOT, dir);
const { layout } = await load('response/cards/keyboard');
const uploads = [],
  posts = [],
  attempts = [];
const upload = async (_, body) => {
  const png = Buffer.from(body.file_data, 'base64');
  uploads.push([png.toString('ascii', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)]);
  return { file_info: 'card' };
};
const send = async (_, body) => {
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
app.actions.on('request.guild.list', () => [
  createResult(ResultCode.Ok, 'requests', {
    Items: [{ id: 'id1', userId: 'uid1', userName: '星月', verification: { message: 'hello' }, risk: '请核实申请来源' }]
  })
]);
app.actions.on('member.blacklist.list', () => [
  createResult(ResultCode.Ok, 'blocked', { Items: [{ userName: '夜风' }, { userName: '小满' }] })
]);
app.actions.on('guild.info', () => [createResult(ResultCode.Ok, 'guild', { GuildName: '测试群' })]);
app.actions.on('guild.bot.info', () => [createResult(ResultCode.Ok, 'state', { role: 'admin' })]);
app.actions.on('guild.mute.get', () => [createResult(ResultCode.Ok, 'state', { global: { mode: 'none' }, members: [] })]);
app.actions.on('member.list', () => [
  createResult(ResultCode.Ok, 'members', {
    Items: [
      { UserId: 'test-openid-1234567890', Role: 'owner', UserName: '小满' },
      { UserId: 'other-1234567890', UserName: '清风', Role: 'member', JoinedAt: Date.now() }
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
  const ev = app.events[mode]({ text, platform: 'qq-bot' }, { Role: 'admin', ...fields });
  const result = await app.dispatch(ev);
  assert.deepEqual(result.errors, []);
  return posts[0];
}
function validate(body, label) {
  assert.equal(posts.length, 1, label);
  assert.equal(attempts.length, 1, label);
  assert.equal(uploads.length, 1, label);
  assert.equal(uploads[0][0], 'PNG');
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
test('real help PNG and keyboard share the same QQ group and C2C post', async () => {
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
      for (const key of ['进群验证', '点选验证', '到期前提醒', '验证期间禁言', '群管理跳过验证', '切换', '测试']) {
        assert.ok(
          fields.some(line => line.startsWith(key)),
          key
        );
      }
    }
    if (label === 'cleanup') assert.match(layouts.at(-1).text, /\/群管确认清理从未发言的人/);
    if (label === 'cleanup') assert.match(body.markdown.content, /\/群管确认清理从未发言的人[\s\S]*\/群管取消清理/);
  }
  await dispatch('/群成员 openid');
  assert.deepEqual(attempts, [['Text']]);
  assert.match(posts[0].content, /test-openid-1234567890/);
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
    await dispatch(a.data, 'interaction', { Role: undefined });
  }
  assert.deepEqual(
    mutations.map(p => [p.requestId, p.userId, p.approve]),
    [
      ['id1', 'uid1', true],
      ['id1', 'uid1', false]
    ]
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

test('long content stays inside the PNG and the last entry remains visible', async () => {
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
    assert.equal(png?.readUInt32BE(16), 1000, card.title);
    const layout = layouts.at(-1);
    assert.ok(layout.text.replace(/\s/g, '').includes(long), card.title);
    if (card.title === '违禁词') assert.deepEqual(layout.words, card.words);
    if (card.title === '入群申请') assert.ok(layout.text.replace(/\s/g, '').includes(long.repeat(6)));
    if (card.title === '验证状态') assert.match(layout.text, /｜同学/);
  }
});
test('QQ and neutral cards retain identical information with separate artwork', async () => {
  const expected = {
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
test('all 18 card screens render without clipping', () => {
  for (const layout of layouts) {
    assert.ok(layout.bottom <= layout.height + 1, layout.title);
    assert.doesNotMatch(layout.text, /#(?!序号)\p{Script=Han}/u);
  }
  assert.equal(new Set(layouts.map(x => x.title)).size, 18);
  assert.deepEqual(
    layouts.filter(x => x.overflow.length).map(({ title, overflow }) => [title, overflow]),
    []
  );
});
