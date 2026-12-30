import { moderate } from "../moderation/actions.js";
import { reply } from "../../infrastructure/platform/message.js";
import { getGroup } from "../../infrastructure/storage/groups.js";
import { pass } from "../../shared/middleware.js";
import { COMMAND_PREFIX, formatDuration, logError } from "../../shared/util.js";

// src/features/auto-guard/guard.ts
const floodMap = /* @__PURE__ */ new Map();
const coolMap = /* @__PURE__ */ new Map();
const COOL_MS = 6e4;
function keyOf(guildId, userId) {
	return `${guildId}:${userId}`;
}
/** 定期清掉过期记录，避免长跑内存涨 */
function sweep(now) {
	if (floodMap.size < 800) return;
	for (const [key, list] of floodMap) if (!list.length || now - list[list.length - 1] > 12e4) floodMap.delete(key);
	for (const [key, at] of coolMap) if (now - at > COOL_MS) coolMap.delete(key);
}
/** 命中违禁词则返回那个词 */
function hitWord(text, words) {
	if (!text || !words?.length) return "";
	const lower = String(text).toLowerCase();
	return words.find((word) => word && lower.includes(String(word).toLowerCase())) ?? "";
}
/** 自动群管：每条消息过一遍，命中就处置，最后放行给下一个 app */
async function guard(event, next) {
	try {
		if (event?.name !== "message.create" && event?.name !== "private.message.create") return pass(next);
		const guildId = event?.GuildId ?? "";
		const userId = event?.UserId ?? "";
		if (!guildId || !userId) return pass(next);
		if (event?.IsBot) return pass(next);
		const group = getGroup(guildId);
		if (!group.auto.enabled) return pass(next);
		const role = event?.value?.author?.member_role ?? event?.Role ?? event?.MemberRole ?? "";
		if (event?.IsMaster || role === "admin" || role === "owner") return pass(next);
		const now = Date.now();
		sweep(now);
		const key = keyOf(guildId, userId);
		if (now - (coolMap.get(key) ?? 0) < COOL_MS) return pass(next);
		const text = String(event?.MessageText ?? "");
		if (COMMAND_PREFIX.test(text.trim())) return pass(next);
		const word = hitWord(text, group.auto.words);
		if (word) {
			await punish(event, group.auto.bannedMuteSeconds, `发了违禁词「${word}」`);
			return pass(next);
		}
		if (!text.trim()) return pass(next);
		const window = group.auto.floodSeconds * 1e3;
		const list = (floodMap.get(key) ?? []).filter((at) => now - at <= window);
		list.push(now);
		floodMap.set(key, list);
		if (list.length > group.auto.floodCount) {
			floodMap.delete(key);
			await punish(event, group.auto.floodMuteSeconds, `${group.auto.floodSeconds} 秒内发了 ${list.length} 条消息`);
		}
		return pass(next);
	} catch (err) {
		logError("自动群管处理失败", err);
		return pass(next);
	}
}
async function punish(event, seconds, reason) {
	const guildId = event.GuildId;
	const userId = event.UserId;
	if (seconds <= 0) {
		await reply(`注意：${reason}，再刷就禁言了。`);
		return;
	}
	if (!(await moderate(guildId, userId, {
		kind: "mute",
		seconds
	})).ok) return;
	coolMap.set(keyOf(guildId, userId), Date.now());
	await reply(`因为${reason}，已被禁言 ${formatDuration(seconds)}。`);
}
function resetGuard() {
	floodMap.clear();
	coolMap.clear();
}

export { guard, hitWord, resetGuard };