import { useEvent, useRoute } from 'alemonjs';
/** 当前事件 */
export function event() {
  const [ref] = useEvent({ selects: ['message.create', 'private.message.create'] });
  return ref.current ?? ({} as Partial<NonNullable<typeof ref.current>>);
}

/** 指令后面的参数 */
export function readArgs() {
  const [route] = useRoute();
  return route.matched ? [...route.rawArgs] : [];
}

/** 群号（官方群场景下就是 group_openid） */
export function guildId() {
  return event().GuildId ?? '';
}
