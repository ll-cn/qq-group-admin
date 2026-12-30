import { useEvent, useRoute } from "alemonjs";

// src/services/context.ts
/** 当前事件 */
function event() {
	const [ref] = useEvent({ selects: ["message.create", "private.message.create"] });
	return ref.current ?? {};
}
/** 指令后面的参数 */
function readArgs() {
	const [route] = useRoute();
	return route.matched ? [...route.rawArgs] : [];
}
/** 群号（官方群场景下就是 group_openid） */
function guildId() {
	return event().GuildId ?? "";
}

export { event, guildId, readArgs };