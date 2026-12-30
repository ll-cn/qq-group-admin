import { isOk, logError } from "../../shared/util.js";
import { Format, useMessage } from "alemonjs";
import { AsyncLocalStorage } from "node:async_hooks";

// src/infrastructure/platform/message.ts
const actors = new AsyncLocalStorage();
function withActor(userId, run) {
	return actors.run({ userId: String(userId ?? "") }, run);
}
/** 发送结果里有没有成功的（qq-bot 失败时返回的 code 不是 2000） */
function sentOk(list) {
	if (!Array.isArray(list) || !list.length) return false;
	return list.some((item) => item?.code === 2e3);
}
/** 从发送结果里取消息 id（撤回要用），取不到返回空串 */
function receiptId(list) {
	if (!Array.isArray(list)) return "";
	const hit = list.find((item) => item?.code === 2e3 && item?.data?.id);
	return hit ? String(hit.data.id) : "";
}
function takeActor() {
	const context = actors.getStore();
	if (context?.userId) {
		const actor = context.userId;
		context.userId = "";
		return actor;
	}
}
async function reply(text) {
	const actor = takeActor();
	if (actor) return sendMarkdown(text, actor);
	const [message] = useMessage();
	const list = await message.send({ format: Format.create().addText(String(text)) });
	if (!sentOk(list)) logError("文本发送失败", JSON.stringify(list));
	return list;
}
/**
* 发一条 markdown 文本，可在开头 @ 某人。
* 群里 @ 人是 markdown 的 <qqbot-at-user id="openid" />，纯文本里塞不生效。
*/
async function sendMarkdown(text, mentionUserId) {
	const format = Format.create();
	const md = Format.createMarkdown();
	if (mentionUserId) md.addMention(mentionUserId, { belong: "user" });
	md.addContent(mentionUserId ? ` ${text}` : String(text));
	format.addMarkdown(md);
	const [message] = useMessage();
	const list = await message.send({ format });
	if (!sentOk(list)) {
		logError("markdown 发送失败，退回纯文本", JSON.stringify(list));
		return reply(String(text).replace(/\*\*/g, ""));
	}
	return list;
}
/** 撤回消息（不传 messageId 则撤回触发消息）；evt 用于没有事件上下文时显式传入 */
async function recall(messageId, evt) {
	const [message] = useMessage(evt);
	const result = await message.delete(messageId ? { messageId } : void 0);
	return isOk(result);
}

export { recall, receiptId, reply, sendMarkdown, sentOk, takeActor, withActor };