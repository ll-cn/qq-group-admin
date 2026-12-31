export { useMedia } from 'alemonjs';
import { AsyncLocalStorage } from 'node:async_hooks';
import {
  useRoute as readRoute,
  useEvent as readEvent,
  Format,
  ResultCode,
  Router,
  Expose,
  defineChildren,
  defineMiddleware
} from 'alemonjs';
export { Format, ResultCode, Router, Expose, defineChildren, defineMiddleware };
export const events = new AsyncLocalStorage();
export const calls = [],
  errors = [];
export const logger = {
  info() {},
  error(text) {
    errors.push(text);
  }
};
export const useEvent = options => readEvent(events.getStore(), options);
export const useRoute = () => readRoute(events.getStore());
const action =
  (method, data = {}) =>
  async args => {
    calls.push({ method, args });
    return events.getStore()?.responses?.[method] ?? { code: 2000, data };
  };
export const useMessage = () => [
  {
    delete: action('recall'),
    async send(args) {
      calls.push({
        method: 'send',
        args: JSON.stringify(typeof args.format.value === 'function' ? args.format.value() : args.format.value)
      });
      if (events.getStore()?.rejectButtons) return [{ code: 11253 }];
      return [{ code: 2000, data: { id: 'id' } }];
    }
  }
];
export const useMember = () => [
  {
    mute: action('mute'),
    muteMany: action('muteMany'),
    blacklist: action('blacklist', { Items: [] }),
    kick: action('kick'),
    ban: action('ban'),
    unban: action('unban'),
    kickMany: action('kickMany'),
    list: action('list', { Items: events.getStore()?.items ?? [] }),
    info: action('info', { Role: 'member' })
  }
];
export const useMention = () => [{ find: action('find', []) }];
export const useRequest = () => [
  { decide: action('decide'), list: action('requests', { Items: [] }), policies: { list: action('policies', { Items: [] }) } }
];
export const useGuild = () => [
  {
    info: action('groupInfo', { GuildName: '群' }),
    botInfo: action('botInfo', { role: 'admin' }),
    muteState: action('muteState', { members: [] })
  }
];

export function requirePanelSession(ctx) {
  if (!ctx.authenticated) throw Object.assign(new Error('请重新登录管理面板'), { status: 401 });
}

export function registerPanelRoutes() {}
