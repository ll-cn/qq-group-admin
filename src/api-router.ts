import { registerPanelRoutes, requirePanelSession } from 'alemonjs/panel';
import { getConfig, saveConfig } from '@src/app/config';
import { readBody, sendStatus, toPatch } from '@src/app/panel/settings';
import { pendingCount } from '@src/features/verification/session';
import { getGroup, setGroupVerify } from '@src/infrastructure/storage/groups';
import { logError } from '@src/shared/util';
const ROUTES = [
  {
    method: 'GET',
    permission: 'read',
    path: '/api/status',
    async handler(ctx) {
      await sendStatus(ctx);
    }
  },
  {
    method: 'GET',
    permission: 'read',
    path: '/api/config',
    async handler(ctx) {
      ctx.status = 200;
      ctx.body = { code: 200, message: 'ok', data: { config: getConfig() } };
    }
  },
  {
    method: 'POST',
    permission: 'manage',
    path: '/api/config',
    async handler(ctx) {
      const patch = toPatch(await readBody(ctx));
      requirePanelSession(ctx, 'manage');
      const saved = saveConfig(patch);
      ctx.status = 200;
      ctx.body = { code: 200, message: '已保存，改动即时生效', data: { config: saved } };
    }
  },
  {
    method: 'GET',
    permission: 'read',
    path: '/api/verify/groups',
    async handler(ctx) {
      const config = getConfig();
      ctx.status = 200;
      ctx.body = {
        code: 200,
        message: 'ok',
        data: {
          enabled: config.verify.enabled,
          openGroups: config.verify.openGroups,
          active: pendingCount()
        }
      };
    }
  },
  {
    method: 'POST',
    permission: 'manage',
    path: '/api/verify/groups',
    async handler(ctx) {
      const body = await readBody(ctx);
      requirePanelSession(ctx, 'manage');
      const action = String(body?.action ?? '').trim();
      const guildId = String(body?.guildId ?? '').trim();
      if (action === 'global') {
        const next = saveConfig({ verify: { enabled: body?.enabled === true } });
        ctx.status = 200;
        ctx.body = {
          code: 200,
          message: `全局默认已验证${next.verify.enabled ? '开启' : '关闭'}`,
          data: { openGroups: next.verify.openGroups }
        };
        return;
      }
      if (action === 'add' || action === 'remove') {
        if (!guildId) throw new Error('缺少群 openid');
        const list = getConfig().verify.openGroups.filter(item => item !== guildId);
        if (action === 'add') list.push(guildId);
        const next = saveConfig({ verify: { openGroups: list } });
        ctx.status = 200;
        ctx.body = {
          code: 200,
          message: action === 'add' ? '已加入强制开启名单' : '已从强制开启名单移除',
          data: { openGroups: next.verify.openGroups }
        };
        return;
      }
      if (action === 'group') {
        if (!guildId) throw new Error('缺少群 openid');
        const enabled = body?.enabled === true;
        setGroupVerify(guildId, enabled);
        ctx.status = 200;
        ctx.body = { code: 200, message: `该群验证已${enabled ? '开启' : '关闭'}`, data: { group: getGroup(guildId).verify } };
        return;
      }
      throw new Error('未知操作');
    }
  }
];

/** 兼容 koa-router 的最小实现：routes()/allowedMethods() 各返回一个中间件 */
export const koaRouter = {
  routes() {
    return async (ctx, next) => {
      const route = ROUTES.find(item => item.method === ctx.method && item.path === ctx.path);
      if (!route) return next();
      try {
        requirePanelSession(ctx, route.permission);
        await route.handler(ctx);
        return;
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          ctx.status = err.status;
          ctx.body = { code: err.status, message: err.message };
          return;
        }
        logError('面板接口处理失败', err);
        ctx.status = 500;
        ctx.body = { code: 500, message: String(err?.message ?? err) };
        return;
      }
    };
  },
  allowedMethods() {
    return async (_ctx, next) => next();
  }
};

registerPanelRoutes(koaRouter, Object.fromEntries(ROUTES.map(route => [route.method + ' ' + route.path, route.permission])), {
  manage: { label: '修改群管配置及入群验证' }
});
