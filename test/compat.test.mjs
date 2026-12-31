import test, { after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { realpathSync, readFileSync, mkdirSync, mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { calls, events, errors } from './framework.mjs';
const baseline = JSON.parse(readFileSync(new URL('compat.json', import.meta.url)));
// Run the released file layout under an isolated root. Never point tests at a bot's config/data.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'qq-admin-')));
const dir = pathToFileURL(root + '/').href;
const adapter = new URL('framework.mjs', import.meta.url).href;
const yaml = import.meta.resolve('yaml');
const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (ctx.parentURL?.startsWith(dir) && ['alemonjs', 'alemonjs/panel', 'yaml'].includes(name))
      return { shortCircuit: true, url: name === 'yaml' ? yaml : adapter };
    return next(name, ctx);
  }
});
after(() => {
  hooks.deregister();
  rmSync(root, { recursive: true, force: true });
});
cpSync('lib', join(root, 'lib'), { recursive: true });
cpSync('config/default_config', join(root, 'config/default_config'), { recursive: true });
writeFileSync(join(root, 'package.json'), '{"type":"module"}');
mkdirSync(join(root, 'data/groups'), { recursive: true });
const fixture = (path, data) => writeFileSync(join(root, path), typeof data === 'string' ? data : JSON.stringify(data));
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const load = name => import(dir + 'lib/' + name + '.js');
const { default: plugin, router, VERSION } = await load('index');
const { middlewareRouter, expose, koaRouter } = plugin.callback.register();
const handler = await middlewareRouter.current[0].handler();
const { actions } = expose.getConfigs()[0];
const config = await load('app/config');
assert.equal(config.ROOT, root);
const groups = await load('infrastructure/storage/groups');
const speak = await load('infrastructure/storage/speak');
const roles = await load('infrastructure/storage/roles');
const nick = await load('infrastructure/storage/nickname');
const verify = await load('features/verification/session');
const { normalizeCommandText } = await load('shared/util');
const { parseSilentArgs } = await load('features/cleanup/commands');
const { renderTemplate } = await load('features/join-request/notify');
const { withActor, reply } = await load('infrastructure/platform/message');
const user = 'ABCDEF0123456789';
const event = { name: 'message.create', GuildId: 'g', UserId: 'op', UserName: '测试', Role: 'admin' };
async function send(text, extra = {}) {
  let next = 0;
  const ev = { ...event, MessageText: text, ...extra };
  await events.run(ev, () =>
    handler(ev, () => {
      next++;
    })
  );
  assert.equal(next, 1);
  return ev;
}
afterEach(() => {
  calls.length = 0;
  assert.deepEqual(errors.splice(0), []);
});
const canonical = baseline.commands.map(word =>
  ['群管帮助', '群管', '群管面板', '群管开关', '群信息', '群成员', '入群申请', '进群验证'].includes(word) ? word : '群管' + word
);
test('v1.13.10 registration, both event scopes, every command and prefix', () => {
  assert.equal(VERSION, JSON.parse(readFileSync('package.json')).version);
  assert.deepEqual(
    router.inspect().map(r => r.eventName),
    ['message.create', 'private.message.create']
  );
  for (const { routes, eventName } of router.inspect()) {
    assert.deepEqual(
      routes.map(r => r.path),
      canonical
    );
    for (const word of canonical)
      for (const prefix of ['/', '', '#', '＃', '!', '！', '／']) {
        assert.equal(router.match({ name: eventName, MessageText: prefix + word }).matchedPath, prefix === '/' ? word : undefined);
      }
  }
  assert.deepEqual(Object.keys(actions), baseline.actions);
  for (const [i, action] of Object.values(actions).entries()) assert.equal(action.effect, i < 9 ? 'read' : 'write');
});
test('slash-first command catalog and old button aliases remain compatible', async t => {
  // 首次消息会加载群数据，下一项旧数据迁移测试需要从磁盘冷启动。
  t.after(() => plugin.callback.onDispose());
  const { data } = await actions.help.handler({});
  assert.equal(data.prefixes[0], '/');
  assert.ok(data.helpCommand.startsWith('/群管帮助'));
  assert.ok(data.commands.flatMap(s => s.items).every(item => item.command.startsWith('/')));
  assert.match(data.text, /\/群管禁言/);
  assert.match(data.text, /#序号/);
  assert.doesNotMatch(data.text, /#(?!序号)\p{Script=Han}/u);
  for (const prefix of data.prefixes) {
    assert.equal(normalizeCommandText(prefix + '禁言#3 2d', baseline.commands), prefix + '禁言 #3 2d');
    await send(prefix + '群管帮助 文字');
    assert.ok(calls.at(-1).args.includes('/群管帮助'));
    await send(prefix + '禁言状态', { name: 'interaction.create' });
    assert.equal(calls.at(-1).method, 'send');
  }
});
test('compact arguments, other apps, silent member variants and notice templates', () => {
  for (const [input, output] of [
    ['/禁言5s', '/禁言 5s'],
    ['同意2', '同意 2'],
    ['/同意结文 525', '/同意结文 525'],
    ['/禁言状态', '/禁言状态']
  ])
    assert.equal(normalizeCommandText(input, baseline.commands), output);
  assert.equal(router.match({ name: event.name, MessageText: '/同意结文 525' }).matched, false);
  assert.deepEqual(parseSilentArgs('清理从未发言的人'), { days: null });
  assert.deepEqual(parseSilentArgs('查看7天未发言'), { days: 7 });
  assert.equal(renderTemplate(['{name}', '资料 {qa}'], { name: '甲' }), '甲');
});
test('legacy YAML, group overrides, nickname, roles and speak survive disposal and reload', () => {
  fixture('config/config.yaml', 'defaultMuteSeconds: 137\nwelcome:\n  text: "定制 {user}"\nverify:\n  timeout: 420\n');
  fixture('data/groups/g.json', { stats: { muted: 21 }, auto: { words: ['保留'] }, verify: { enabled: true, timeout: 31 } });
  fixture('data/nickname.json', { 'g:u': '旧昵称', 'g:v': { name: '乙', avatar: 'img' } });
  fixture('data/roles.json', { 'g:u': { role: 'admin', at: Date.now() }, 'g:v': { role: 'owner', at: 1 } });
  fixture('data/speak.json', { since: 1234, guilds: { g: { u: [Date.now(), 6] } } });
  plugin.callback.onReady();
  assert.equal(config.getConfig().defaultMuteSeconds, 137);
  assert.equal(groups.getGroup('g').verify.timeout, 420);
  assert.equal(groups.getGroup('g').verify.enabled, true);
  assert.equal(nick.lookupName('g', 'u'), '旧昵称');
  assert.equal(nick.lookupAvatar('g', 'v'), 'img');
  assert.equal(roles.lookupRole('g', 'u'), 'admin');
  assert.equal(roles.lookupRole('g', 'v'), '');
  speak.rememberSpeak('g', 'u');
  nick.rememberName('g', 'w', '丙');
  roles.rememberRole('g', 'w', 'owner');
  groups.bumpStats('g', 'muted');
  groups.setGroupVerify('g', false);
  config.saveConfig({ verify: { times: 7 } });
  plugin.callback.onDispose();
  assert.equal(read('data/speak.json').guilds.g.u[1], 7);
  assert.equal(speak.speakSince(), 1234);
  assert.equal(roles.lookupRole('g', 'w'), 'owner');
  assert.equal(nick.lookupName('g', 'w'), '丙');
  assert.equal(config.getConfig().welcome.text, '定制 {user}');
  assert.equal(groups.getGroup('g').stats.muted, 22);
  assert.deepEqual(groups.getGroup('g').auto.words, ['保留']);
  assert.equal(groups.getGroup('g').verify.enabled, false);
});
test('all five panel endpoints, framework session check and pass-through', async () => {
  const api = koaRouter.routes();
  config.saveConfig({ web: { token: 'test' } });
  for (const [method, path] of baseline.routes) {
    const ctx = {
      method,
      path,
      request: {
        body: path.endsWith('groups')
          ? { action: 'group', guildId: 'p', enabled: true }
          : { defaultMuteSeconds: 200, command: { legacyAliases: false, allowBareLegacy: true } }
      }
    };
    ctx.get = () => 'test';
    ctx.query = { token: 'test' };
    await api(ctx);
    assert.equal(ctx.status, 401);
    ctx.authenticated = true;
    await api(ctx);
    assert.equal(ctx.status, 200);
  }
  assert.equal(groups.getGroup('p').verify.enabled, true);
  assert.equal(config.getConfig().defaultMuteSeconds, 200);
  assert.deepEqual(config.getConfig().command, { legacyAliases: false });
  config.saveConfig({ command: { legacyAliases: true, allowBareLegacy: false } });
  assert.equal(await api({ path: '/other' }, () => 42), 42);
});
test('middleware dispatch, authorization, replay suppression, passthrough', async () => {
  await send('/禁言 ' + user + ' 2m', { UserId: 'ordinary', Role: 'member' });
  await send('/禁言 ' + user + ' 2m', { value: { timestamp: Date.now() - 600000 } });
  await send('/同意结文 525');
  assert.equal(
    calls.some(c => c.method === 'mute'),
    false
  );
  await send('/禁言 ' + user + ' 2m');
  assert.deepEqual(
    calls.filter(c => c.method === 'mute').map(c => c.args),
    [{ userId: user, duration: 120, guildId: 'g' }]
  );
  await send('群管我的openid', { name: 'private.message.create' });
  assert.ok(calls.at(-1).args.includes('op'));
});
test('Expose write switch, group context, operations and counts', async () => {
  config.saveConfig({ expose: { writes: false } });
  assert.equal((await actions.mute.handler({ userId: user })).code, 'WRITES_DISABLED');
  config.saveConfig({ expose: { writes: true } });
  await events.run({ ...event, GuildId: 'actions' }, async () => {
    for (const name of baseline.actions.slice(9))
      assert.equal((await actions[name].handler({ userId: user, seconds: 25, requestId: 'apply-' + name })).status, 'success', name);
  });
  assert.deepEqual(
    calls.map(c => c.method),
    ['mute', 'mute', 'kick', 'ban', 'unban', 'decide', 'decide']
  );
  assert.equal(groups.getGroup('actions').stats.muted, 1);
});
test('simultaneous button replies use independent mentions', async () => {
  await Promise.all(
    ['A100', 'B200'].map(id =>
      withActor(id, async () => {
        await Promise.resolve();
        await reply('回执' + id);
      })
    )
  );
  for (const id of ['A100', 'B200']) {
    const result = calls.find(c => c.args.includes('回执' + id));
    assert.equal(result.args.split(id).length, 3);
  }
});
test('verification timers cleared on unload', async () => {
  groups.setGroupVerify('check', true);
  const result = await events.run(event, () => verify.startVerify({ ...event, GuildId: 'check', Role: 'member' }));
  assert.equal(result.ok, true);
  assert.equal(verify.pendingCount(), 1);
  plugin.callback.onDispose();
  assert.equal(verify.pendingCount(), 0);
});
test('member joins and leaves before the delayed challenge', async () => {
  const ev = { GuildId: 'early', UserId: 'early-user', Role: 'member' };
  groups.setGroupVerify(ev.GuildId, true);
  config.saveConfig({ verify: { delaySeconds: 1 } });
  await send('', { ...ev, name: 'member.add' });
  await send('', { ...ev, name: 'member.remove' });
  await send('', { ...ev, UserId: 'another', name: 'member.add' });
  plugin.callback.onDispose();
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal(verify.pendingCount(), 0);
  assert.equal(calls.length, 0);
});
test('auto guard skips administrators, moderates banned words once and detects flood', async () => {
  groups.saveGroup('auto', {
    auto: { enabled: true, words: ['禁止词'], bannedMuteSeconds: 123, floodSeconds: 10, floodCount: 2, floodMuteSeconds: 45 }
  });
  const ev = { GuildId: 'auto', Role: 'member', UserId: 'a' };
  await send('禁止词', { ...ev, Role: 'owner' });
  assert.equal(calls.length, 0);
  for (let i = 0; i < 2; i++) await send('禁止词', ev);
  for (let i = 0; i < 3; i++) await send('正常消息', { ...ev, UserId: 'b' });
  assert.deepEqual(
    calls.filter(c => c.method === 'mute').map(c => c.args.duration),
    [123, 45]
  );
  assert.equal(groups.getGroup('auto').stats.muted, 2);
});
test('cleanup previews, cancellation and confirmation respect protected and recently active users', async () => {
  fixture('data/speak.json', { since: 1234, guilds: {} });
  speak.disposeSpeak();
  const ev = {
    GuildId: 'clean',
    items: ['bot', 'owner', 'admin', 'silent', 'active'].map(UserId => ({
      UserId,
      Role: UserId,
      IsBot: UserId === 'bot',
      JoinedAt: Date.now()
    }))
  };
  await send('/查看从未发言的人', ev);
  await send('/清理从未发言的人', ev);
  await send('/取消清理', ev);
  await send('/确认清理', ev);
  assert.equal(
    calls.some(c => c.method === 'kickMany'),
    false
  );
  await send('/清理从未发言的人', ev);
  speak.rememberSpeak('clean', 'active');
  await send('/确认清理', ev);
  await send('/确认清理', ev);
  assert.deepEqual(
    calls.filter(c => c.method === 'kickMany').map(c => c.args.userIds),
    [['silent']]
  );
});
test('real interaction callback completes only its own verification', async () => {
  const ev = { GuildId: 'join', Role: 'member', UserId: 'new' };
  groups.setGroupVerify('join', true);
  config.saveConfig({ verify: { delaySeconds: 0 } });
  await send('', { ...ev, name: 'member.add' });
  assert.equal(verify.pendingCount(), 1);
  const answers = calls.find(c => c.method === 'send').args.match(/vfy:[A-Z0-9]{4}:1:./gu);
  assert.ok(answers?.length >= 2);
  for (const answer of answers) await send(answer, { ...ev, name: 'interaction.create', UserId: 'other' });
  assert.equal(verify.pendingCount(), 1);
  for (const answer of answers) await send(answer, { ...ev, name: 'interaction.create' });
  assert.equal(verify.pendingCount(), 0);
});
test('every command reaches its handler with the expected platform action or a response', async () => {
  const targets = ['禁言', '解禁', '踢人', '拉黑', '解除拉黑', '查昵称'];
  const names = {
    禁言: 'mute',
    解禁: 'mute',
    踢人: 'kick',
    拉黑: 'ban',
    解除拉黑: 'unban',
    撤回: 'recall',
    全员禁言: 'muteMany',
    解除全员禁言: 'muteMany'
  };
  for (const word of baseline.commands) {
    const arg = targets.includes(word) ? ' ' + user : word === '群管帮助' || word === '群管' ? ' 文字' : '';
    for (const name of new Set([word, canonical[baseline.commands.indexOf(word)]])) {
      await send('/' + name + arg, { GuildId: 'smoke', IsMaster: true, items: [{ UserId: user, Role: 'member' }] });
      if (word === '发言榜' && errors.length) assert.match(errors.shift(), /加载 jsxp 失败/);
      assert.deepEqual(errors, [], word);
      assert.ok(
        calls.some(c => c.method === (names[word] ?? 'send')),
        word
      );
      calls.length = 0;
    }
  }
  plugin.callback.onDispose();
});
test('read actions can run within an ALemonJS group context', async () => {
  await events.run(event, async () => {
    for (const name of baseline.actions.slice(0, 9)) {
      const result = await actions[name].handler({ userId: user });
      assert.equal(result.status, 'success', name);
    }
  });
});
test('approval buttons enforce group-owner policy before calling QQ', async () => {
  config.saveConfig({ joinRequest: { approval: 'owner' } });
  const interaction = { name: 'interaction.create', GuildId: 'approve', UserId: 'moderator' };
  await send('join_ok:one:uid', interaction);
  assert.equal(calls.filter(c => c.method === 'decide').length, 0);
  await send('notAutoConfirmation:join_ok:one:uid', { ...interaction, Role: 'owner' });
  await send('join_no:two:uid', { ...interaction, Role: 'owner' });
  assert.deepEqual(
    calls.filter(c => c.method === 'decide').map(c => c.args.approve),
    [true, false]
  );
  const stats = groups.getGroup('approve').stats;
  assert.deepEqual([stats.approved, stats.rejected], [1, 1]);
});
test('QQ permission denial and empty payloads fall back to cached names and unknown group', async () => {
  const GuildId = 'no-list';
  nick.rememberName(GuildId, user, '旧昵称');
  for (const info of [
    { code: 11253, message: 'no permission' },
    { code: 2000, data: null }
  ]) {
    await send('/查昵称 ' + user, { GuildId, responses: { info } });
    assert.match(calls.at(-1).args, /旧昵称/);
  }
  await send('/群信息', { GuildId, responses: { groupInfo: { code: 2000, data: null } } });
  assert.match(calls.at(-1).args, /群名：未知/);
});
test('existing adapter fields in blacklists and member info', async () => {
  const responses = {
    blacklist: { code: 2000, data: { Items: [{ userId: user, userName: '甲', isBot: true }] } },
    info: { code: 2000, data: { userName: '乙', role: 'admin' } }
  };
  await send('/查昵称 ' + user, { responses });
  assert.match(calls.at(-1).args, /乙.*管理员/);
  const list = await events.run({ ...event, responses }, () => actions.ban_list.handler({}));
  assert.deepEqual(list.data.users, [{ userId: user, userName: '甲', isBot: true }]);
});
test('statistics and group edits do not freeze inherited settings or erase older fields', () => {
  const id = 'inherit';
  fixture('data/groups/inherit.json', { extension: { old: true }, auto: { words: ['保留'] }, stats: { muted: 1, old: 23 } });
  config.saveConfig({ verify: { enabled: false }, auto: { floodCount: 4 } });
  groups.bumpStats(id, 'muted');
  config.saveConfig({ verify: { enabled: true }, auto: { floodCount: 11 } });
  assert.equal(groups.getGroup(id).verify.enabled, true);
  assert.equal(groups.getGroup(id).auto.floodCount, 11);
  groups.setGroupVerify(id, false);
  groups.bumpStats(id, 'kicked');
  assert.equal(groups.getGroup(id).verify.enabled, false);
  const saved = read('data/groups/inherit.json');
  assert.equal(saved.stats.old, 23);
  assert.equal(saved.stats.muted, 2);
  assert.deepEqual(saved.extension, { old: true });
  assert.deepEqual(saved.auto, { words: ['保留'] });
  config.saveConfig({ verify: { enabled: false } });
});
test('verification accepts framework-prefixed callbacks and cancels pending delays', async () => {
  const ev = { GuildId: 'delayed', UserId: user, Role: 'member' };
  groups.setGroupVerify('delayed', true);
  verify.scheduleVerify(ev, 3000);
  assert.equal(verify.dropVerify('delayed', user), true);
  await events.run(ev, () => verify.startVerify(ev));
  const answers = calls.find(c => c.method === 'send').args.match(/vfy:[A-Z0-9]{4}:1:./gu);
  for (const answer of answers) await send('notAutoConfirmation:' + answer, { ...ev, name: 'interaction.create' });
  assert.equal(verify.pendingCount(), 0);
});
test('regular config reload and panel updates preserve inline YAML, custom fields and disabled writes', () => {
  plugin.callback.onDispose();
  fixture('config/config.yaml', 'joinRequest: {approval: owner, notify: false}\nextra: legacy\nexpose: {writes: false}\n');
  assert.equal(config.getConfig().joinRequest.approval, 'owner');
  config.saveConfig({ defaultMuteSeconds: 94 });
  plugin.callback.onDispose();
  assert.equal(config.getConfig().expose.writes, false);
  assert.equal(config.getConfig().joinRequest.notify, false);
  assert.equal(config.getConfig().extra, 'legacy');
});
test('failure to deliver verification buttons never arms a removal timer', async () => {
  const ev = { ...event, GuildId: 'no-buttons', Role: 'member', rejectButtons: true };
  groups.setGroupVerify(ev.GuildId, true);
  const outcome = await events.run(ev, () => verify.startVerify(ev));
  assert.equal(outcome.ok, false);
  assert.equal(verify.forceExpire(ev.GuildId, ev.UserId), false);
  assert.equal(
    calls.some(c => c.method === 'kick'),
    false
  );
});
test('optional verification mutes never replace or release unrelated restrictions', async () => {
  const ev = { ...event, GuildId: 'limited', UserId: user, Role: 'member' };
  groups.setGroupVerify(ev.GuildId, true);
  config.saveConfig({ verify: { muteDuring: true } });
  const state = expiresAt => ({ muteState: { code: 2000, data: { members: [{ userId: user, expiresAt }] } } });
  const existing = state(new Date(Date.now() + 800000).toISOString());
  await events.run({ ...ev, responses: existing }, () => verify.startVerify(ev));
  assert.equal(
    calls.some(c => c.method === 'muteMany'),
    false
  );
  await verify.releaseVerification(ev.GuildId, user);
  await events.run(ev, () => verify.startVerify(ev));
  await send('/绕过验证 ' + user, { GuildId: ev.GuildId, responses: existing });
  assert.equal(
    calls.some(c => c.method === 'mute'),
    false
  );
  calls.length = 0;
  await events.run(ev, () => verify.startVerify(ev));
  const expires = calls.find(c => c.method === 'muteMany').args.members[0].expiresAt;
  const answers = calls.find(c => c.method === 'send').args.match(/vfy:[A-Z0-9]{4}:1:./gu);
  for (const answer of answers) await send(answer, { ...ev, name: 'interaction.create', responses: state(expires) });
  assert.deepEqual(
    calls.filter(c => c.method === 'mute').map(c => c.args.duration),
    [0]
  );
  config.saveConfig({ verify: { muteDuring: false } });
});
test('cleanup matches the preview period, protects owners, rechecks members and excludes anyone active since preview', async () => {
  plugin.callback.onDispose();
  const now = Date.now(),
    day = 86400000;
  const id = 'age';
  fixture('data/speak.json', { since: now - 50 * day, guilds: { age: { old: [now - 12 * day, 2], active: [now - 15 * day, 1] } } });
  const ev = {
    GuildId: id,
    items: ['old', 'active', 'master', 'promoted', 'left', 'recent'].map(UserId => ({
      UserId,
      IsMaster: UserId === 'master',
      Role: 'member',
      JoinedAt: now - (UserId === 'recent' ? 1 : 30) * day
    }))
  };
  await send('/清理7天未发言的人', ev);
  await send('/确认清理30天未发言的人', ev);
  await send('/确认清理其他插件', ev);
  assert.equal(
    calls.some(c => c.method === 'kickMany'),
    false
  );
  speak.rememberSpeak(id, 'active');
  ev.items = ev.items.filter(x => x.UserId !== 'left');
  ev.items.find(x => x.UserId === 'promoted').Role = 'admin';
  ev.items.push({ UserId: 'new', JoinedAt: now - 20 * day });
  await send('/确认清理7天未发言的人', ev);
  assert.deepEqual(
    calls.filter(c => c.method === 'kickMany').map(c => c.args.userIds),
    [['old']]
  );
});
test('current role takes precedence over cached admin/owner roles', async () => {
  const ev = { name: 'interaction.create', GuildId: 'former', UserId: 'demoted', Role: 'member' };
  roles.rememberRole(ev.GuildId, ev.UserId, 'owner');
  await send('join_ok:123:applicant', ev);
  await send('全员禁言', ev);
  assert.equal(calls.length, 0);
});
test('malformed data is never replaced with default settings on write', () => {
  fixture('data/groups/invalid.json', '{"stats":');
  assert.throws(() => groups.bumpStats('invalid', 'muted'));
  assert.equal(readFileSync(join(root, 'data/groups/invalid.json'), 'utf8'), '{"stats":');
  const path = 'config/config.yaml';
  const previous = readFileSync(join(root, path), 'utf8');
  try {
    fixture(path, 'web: [');
    assert.throws(() => config.saveConfig({ defaultMuteSeconds: 123 }));
    assert.equal(readFileSync(join(root, path), 'utf8'), 'web: [');
  } finally {
    fixture(path, previous);
    config.clearConfigCache();
  }
});
test('compact approvals, buttons and concurrent decisions preserve the displayed indexes', async () => {
  config.saveConfig({ joinRequest: { approval: 'admin' } });
  const GuildId = 'index';
  const Items = [1, 2, 3, 4].map(n => ({ id: 'r' + n, userId: 'u' + n, userName: '申请' + n }));
  await send('/入群申请', { GuildId, responses: { requests: { code: 2000, data: { Items } } } });
  await send('/同意1', { GuildId });
  await send('/同意1', { GuildId });
  await send('/拒绝2 原因', { GuildId });
  await send('join_ok:r3:u3', { name: 'interaction.create', GuildId });
  await send('/拒绝3', { GuildId });
  await Promise.all([send('/同意4', { GuildId }), send('/同意4', { GuildId })]);
  const requests = calls.filter(c => c.method === 'decide').map(c => c.args);
  assert.deepEqual(
    requests.map(x => [x.requestId, x.approve]),
    [
      ['r1', true],
      ['r2', false],
      ['r3', true],
      ['r4', true]
    ]
  );
  assert.equal(requests[1].reason, '原因');
  assert.equal(groups.getGroup(GuildId).stats.approved, 3);
});

test('role notices revoke cached privileges even without member APIs and replayed messages cannot restore them', async () => {
  const GuildId = 'change-role';
  const UserId = 'former-owner';
  const unavailable = { code: 11253, message: 'no permission' };
  const ev = { GuildId, UserId, Role: undefined, responses: { info: unavailable, list: unavailable } };
  roles.rememberRole(GuildId, UserId, 'owner');
  await send('', {
    ...ev,
    name: 'notice.create',
    _tag: 'GROUP_MEMBER_ROLE_CHANGE',
    value: { member_openid: UserId, member_role: 'member' }
  });
  await send('/群管面板', { ...ev, Role: 'owner', value: { timestamp: Date.now() - 600000 } });
  assert.equal(roles.lookupRole(GuildId, UserId), 'member');
  await send('全员禁言', { ...ev, name: 'interaction.create' });
  await send('join_ok:old:applicant', { ...ev, name: 'interaction.create' });
  assert.ok(!calls.some(c => ['muteMany', 'decide'].includes(c.method)));
  await send('join_no:old:applicant', { ...ev, name: 'interaction.create', Role: 'owner', value: { timestamp: Date.now() - 600000 } });
  assert.ok(!calls.some(c => c.method === 'decide'));
});

test('legacy names are opt-in for bare text and never leak into downstream messages', async t => {
  const command = config.getConfig().command;
  t.after(() => config.saveConfig({ command }));
  assert.deepEqual(command, { legacyAliases: true });
  for (const text of ['同意', '拒绝', '撤回', '确认清理', '取消清理', '/同意结文 525']) await send(text);
  assert.deepEqual(calls, []);
  for (const text of ['/撤回']) {
    const ev = await send(text);
    assert.equal(ev.MessageText, text);
    assert.ok(
      calls.some(c => c.method === 'recall'),
      text
    );
    calls.length = 0;
  }
  config.saveConfig({ command: { legacyAliases: false, allowBareLegacy: true } });
  for (const text of ['撤回', '/撤回', '/同意2', '/确认清理', '/取消清理']) await send(text);
  assert.deepEqual(calls, []);
  await send('/群管撤回', { Role: 'member', UserId: 'ordinary' });
  assert.ok(!calls.some(c => c.method === 'recall'));
  await send('/群管撤回');
  assert.ok(calls.some(c => c.method === 'recall'));
  calls.length = 0;
  await send('/群管确认清理7天未发言的人');
  assert.ok(calls.some(c => c.method === 'send'));
  calls.length = 0;
  config.saveConfig({ command: { legacyAliases: true, allowBareLegacy: true } });
  for (const text of ['撤回', '#撤回', '＃撤回', '!撤回', '！撤回', '／撤回', '群管确认清理', '群管撤回']) await send(text);
  assert.deepEqual(calls, []);
});

test('every command appears in the published help and manual, including the short help alias', async () => {
  const { data } = await actions.help.handler({});
  for (const text of [data.text, readFileSync('README.md', 'utf8')]) {
    for (const word of canonical) assert.match(text, new RegExp('/' + word + '(?![\\u4e00-\\u9fff])'), word);
  }
});
test('member permissions for every canonical route and every legacy name', async () => {
  const member = { GuildId: 'permission-matrix', UserId: 'ordinary-member', Role: 'member' };
  const publicNames = new Set(['群管', '群管帮助', '发言榜', '我的openid']);
  for (const [i, word] of baseline.commands.entries()) {
    for (const name of new Set([canonical[i], word])) {
      await send('/' + name + (word === '群管' || word === '群管帮助' ? ' 文字' : ''), member);
      if (word === '发言榜' && errors.length) assert.match(errors.shift(), /加载 jsxp 失败/);
      const replies = calls.filter(c => c.method === 'send');
      assert.ok(replies.length, name);
      assert.equal(
        replies.some(c => c.args.includes('这个指令只有群管理员能用')),
        !publicNames.has(word),
        name
      );
      assert.ok(!calls.some(c => ['mute', 'muteMany', 'kick', 'ban', 'unban', 'recall', 'kickMany'].includes(c.method)), name);
      calls.length = 0;
    }
  }
  for (const command of ['查看7天未发言的人', '清理7天未发言的人', '群管确认清理', '群管取消清理', '确认清理', '取消清理']) {
    await send('/' + command, member);
    assert.ok(!calls.some(c => ['kickMany', 'send'].includes(c.method)), command);
  }
});
test('all legacy names honor the two switches and old panel callbacks still check permissions', async t => {
  const command = config.getConfig().command;
  t.after(() => config.saveConfig({ command }));
  const old = baseline.commands.filter((word, i) => canonical[i] !== word).concat(['确认清理', '取消清理']);
  for (const word of old) await send(word);
  assert.deepEqual(calls, []);
  config.saveConfig({ command: { legacyAliases: false, allowBareLegacy: true } });
  for (const word of old) for (const prefix of ['/', '#', '＃', '!', '！', '／', '']) await send(prefix + word);
  assert.deepEqual(calls, []);
  for (const name of ['全员禁言', '解除全员禁言']) {
    for (const role of ['member', 'admin']) {
      await send('notAutoConfirmation:/' + name, {
        name: 'interaction.create',
        Role: role,
        UserId: 'legacy-' + role,
        items: [{ UserId: user, Role: 'member' }],
        responses: { info: { code: 2000, data: { Role: role } } }
      });
      assert.equal(
        calls.some(c => c.method === 'muteMany'),
        role === 'admin',
        name + role
      );
      calls.length = 0;
    }
  }
});
test('leading mention, compact arguments and cleanup follow the same prefix rules without changing downstream text', async t => {
  const command = config.getConfig().command;
  t.after(() => config.saveConfig({ command }));
  for (const text of ['@机器人 /群管撤回', '＠机器人/撤回', '@机器人 /撤回']) {
    const route = Object.freeze({ text });
    const ev = await send(text, { __route: route });
    assert.equal(ev.__route, route);
    assert.equal(ev.MessageText, text);
    assert.equal(ev.__route.text, text);
    assert.ok(
      calls.some(c => c.method === 'recall'),
      text
    );
    calls.length = 0;
  }
  assert.ok(!Object.hasOwn(await send('/群管撤回'), '__route'));
  calls.length = 0;
  for (const text of ['@机器人 /群管同意2', '@机器人 /同意2', '@机器人 /群管取消清理']) {
    await send(text, { GuildId: 'mention' });
    assert.ok(
      calls.some(c => c.method === 'send'),
      text
    );
    calls.length = 0;
  }
  config.saveConfig({ command: { legacyAliases: false } });
  for (const text of ['@机器人 /撤回', '@机器人 /确认清理', '@机器人 请看 /群管撤回2', '@机器人 /同意2']) await send(text);
  assert.deepEqual(calls, []);
});
test('paging keeps stable member numbers and complete ID text across pages', async () => {
  const items = Array.from({ length: 51 }, (_, i) => ({ UserId: 'member-id-000000' + i, UserName: '昵称' + i }));
  const opts = {
    GuildId: 'paging',
    items,
    responses: { blacklist: { code: 2000, data: { Items: items.map(item => ({ userName: item.UserName, userId: item.UserId })) } } }
  };
  await send('/群成员 openid 2', opts);
  assert.match(calls.at(-1).args, /26\. 昵称25.*member-id-00000025/);
  assert.match(calls.at(-1).args, /群成员 openid 3/);
  assert.doesNotMatch(calls.at(-1).args, /昵称50/);
  await send('/群管黑名单 3', opts);
  assert.match(calls.at(-1).args, /41\. 昵称40/);
  assert.match(calls.at(-1).args, /群管黑名单 2/);
  assert.doesNotMatch(calls.at(-1).args, /群管黑名单 4/);
});
test('word clearing requires explicit current, authorized confirmation and cannot replay', async () => {
  const GuildId = 'confirm-words',
    opts = { GuildId };
  const words = () => groups.getGroup(GuildId).auto.words;
  const issue = async () => {
    await send('/群管违禁词 清空', opts);
    const data = calls.at(-1).args;
    const token = data.match(/admin:clear:([a-f0-9-]{36})/)[1];
    assert.ok(data.includes('/群管违禁词 确认清空 ' + token));
    return token;
  };
  await send('/群管违禁词 添加 甲', opts);
  const first = await issue();
  await send('/群管违禁词 添加 乙', opts);
  await send('/群管违禁词 确认清空 ' + first, opts);
  assert.deepEqual(words(), ['甲', '乙']);
  const second = await issue();
  await send('admin:clear:' + second, { ...opts, name: 'interaction.create', Role: 'member', UserId: 'other' });
  assert.deepEqual(words(), ['甲', '乙']);
  await send('/群管违禁词 确认清空 ' + second, opts);
  assert.deepEqual(words(), []);
  await send('/群管违禁词 添加 丙', opts);
  await send('admin:clear:' + second, { ...opts, name: 'interaction.create' });
  assert.deepEqual(words(), ['丙']);
  await send('admin:clear:' + (await issue()), { ...opts, name: 'interaction.create' });
  assert.deepEqual(words(), []);
});
test('upgrade original greetings and populate missing YAML switches without modifying customized templates', () => {
  config.clearConfigCache();
  fixture(
    'config/config.yaml',
    'command: {legacyAliases: false} # 保留注释\nwelcome:\n  text: "欢迎 {user} 加入本群，可以发 /帮助 查看机器人功能"\nverify:\n  successText: "验证通过，欢迎 {user} 加入本群，可以发 /帮助 查看机器人功能"\n'
  );
  assert.deepEqual(config.getConfig().command, { legacyAliases: false });
  const saved = readFileSync(config.CONFIG_FILE, 'utf8');
  assert.equal(saved.match(/\/群管帮助/g)?.length, 2);
  assert.match(saved, /保留注释/);
  assert.doesNotMatch(saved, /allowBareLegacy:/);
  config.clearConfigCache();
  fixture('config/config.yaml', 'welcome: {text: "定制 /帮助"}\nverify: {successText: "定制验证 /帮助"}\n');
  assert.equal(config.getConfig().welcome.text, '定制 /帮助');
  assert.equal(config.getConfig().verify.successText, '定制验证 /帮助');
});
