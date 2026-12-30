import { koaRouter } from '@src/api-router';
import { expose } from '@src/expose';
import { defineChildren } from 'alemonjs';
import { lifecycle } from './app/lifecycle';
import { middlewareRouter } from './router';
export default defineChildren({
  register() {
    return { middlewareRouter, koaRouter, expose };
  },
  ...lifecycle
});
export { router } from './router';
export { VERSION } from './shared/version';
