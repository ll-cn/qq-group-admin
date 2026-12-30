import { getConfig } from "../../app/config.js";
import { rememberName } from "../storage/nickname.js";
import { describe, isOk } from "../../shared/util.js";
import { useMember, useMention } from "alemonjs";

// src/infrastructure/platform/members.ts
const memberCache = /* @__PURE__ */ new Map();
/** 禁言 / 解除禁言单个成员（seconds=0 表示解除） */
async function muteOne(guildId, userId, seconds) {
	const [member] = useMember();
	const result = await member.mute({
		userId,
		duration: Math.max(0, Math.floor(seconds)),
		guildId
	});
	return {
		ok: isOk(result),
		result
	};
}
/** 移出群（不加黑名单） */
async function kickOne(guildId, userId) {
	const [member] = useMember();
	const result = await member.kick({
		userId,
		guildId
	});
	return {
		ok: isOk(result),
		result
	};
}
/** 移出群并拉黑 */
async function banOne(guildId, userId) {
	const [member] = useMember();
	const result = await member.ban({
		userId,
		guildId
	});
	return {
		ok: isOk(result),
		result
	};
}
/** 解除拉黑 */
async function unbanOne(guildId, userId) {
	const [member] = useMember();
	const result = await member.unban({
		userId,
		guildId
	});
	return {
		ok: isOk(result),
		result
	};
}
/** 黑名单列表 */
async function blacklist() {
	const [member] = useMember();
	const result = await member.blacklist();
	if (!isOk(result)) return {
		ok: false,
		reason: describe(result),
		items: []
	};
	return {
		ok: true,
		items: result.data?.Items ?? []
	};
}
/** 群成员列表（带缓存）。白名单机器人才能用，没权限时 failed=true 并带原因。成功时顺带记全量昵称 */
async function members(guildId, force = false) {
	const config = getConfig();
	const hit = memberCache.get(guildId);
	const ttl = hit?.failed ? 300 : config.memberCacheSeconds;
	if (hit && Date.now() - hit.at < ttl * 1e3 && (!force || hit.failed)) return hit;
	const [member] = useMember();
	const items = [];
	let cursor = "";
	for (let page = 0; page < config.memberMaxPages; page += 1) {
		const result = await member.list({
			guildId,
			pagination: {
				Cursor: cursor,
				Limit: 30
			}
		});
		if (!isOk(result)) {
			const entry = {
				at: Date.now(),
				items: items.length ? items : [],
				failed: true,
				reason: describe(result)
			};
			memberCache.set(guildId, entry);
			return entry;
		}
		items.push(...result.data?.Items ?? []);
		cursor = result.data?.NextCursor ?? "";
		if (!result.data?.HasMore || !cursor) break;
	}
	const entry = {
		at: Date.now(),
		items,
		failed: false,
		reason: ""
	};
	memberCache.set(guildId, entry);
	for (const item of items) rememberName(guildId, item?.UserId, item?.UserName);
	return entry;
}
/** 清空成员缓存 */
function clearMemberCache(guildId) {
	if (guildId) memberCache.delete(guildId);
	else memberCache.clear();
}
/** 单个群成员信息（内邀白名单，没权限会报 11253） */
async function memberInfo(guildId, userId) {
	const [member] = useMember();
	const result = await member.info({
		guildId,
		userId
	});
	if (!isOk(result)) return {
		ok: false,
		reason: describe(result),
		data: void 0
	};
	return {
		ok: true,
		reason: "",
		data: result.data
	};
}
/** 当前消息里 @ 的人（官方群默认只收 @机器人 的消息，这里常年为空） */
async function mentions() {
	try {
		const [mention] = useMention();
		const result = await mention.find();
		if (!result?.data?.length) return [];
		return result.data;
	} catch {
		return [];
	}
}
/** 记录明确的到期时刻，验证完成后可核对当前禁言是否仍属本次验证。 */
async function muteUntil(guildId, userId, expiresAt) {
	const [member] = useMember();
	return isOk(await member.muteMany({
		guildId,
		members: [{
			userId,
			operation: "add",
			expiresAt
		}]
	}));
}

export { banOne, blacklist, clearMemberCache, kickOne, memberInfo, members, mentions, muteOne, muteUntil, unbanOne };