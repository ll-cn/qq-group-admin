import { members } from "./members.js";
import { describe, isOk } from "../../shared/util.js";
import { useGuild, useMember } from "alemonjs";

// src/infrastructure/platform/guild.ts
/** 机器人群内身份（role: member / admin / owner） */
async function botRole() {
	const [guild] = useGuild();
	const result = await guild.botInfo();
	if (!isOk(result)) return {
		ok: false,
		role: "",
		reason: describe(result)
	};
	return {
		ok: true,
		role: result.data?.role ?? "",
		raw: result.data
	};
}
/** 群当前禁言状态：{ global, members } */
async function muteState() {
	const [guild] = useGuild();
	const result = await guild.muteState();
	if (!isOk(result)) return {
		ok: false,
		reason: describe(result)
	};
	return {
		ok: true,
		global: result.data?.global ?? null,
		members: result.data?.members ?? []
	};
}
/** 群基本信息 */
async function groupInfo() {
	const [guild] = useGuild();
	const result = await guild.info();
	if (!isOk(result)) return {
		ok: false,
		reason: describe(result)
	};
	return {
		ok: true,
		data: result.data
	};
}
/**
* 全员禁言 / 解除：官方动作表没有全局禁言规则，改为对全体成员分批禁言/解除。
* 依赖成员列表接口（白名单），拉不到名单时失败并带原因。
*/
async function setAllMute(guildId, enable) {
	const res = await members(guildId, true);
	if (res.failed) return {
		ok: false,
		reason: `拉不到群成员列表：${res.reason}`
	};
	const [member] = useMember();
	const targets = res.items.filter((item) => !item.IsBot && item.UserId);
	if (!targets.length) return {
		ok: false,
		reason: "当前没有可处理的成员"
	};
	for (let index = 0; index < targets.length; index += 20) {
		const chunk = targets.slice(index, index + 20);
		const result = await member.muteMany({ members: chunk.map((item) => ({
			userId: item.UserId,
			operation: enable ? "add" : "del",
			expiresAt: enable ? new Date(Date.now() + 2592e6).toISOString() : ""
		})) });
		if (!isOk(result)) return {
			ok: false,
			reason: `已提交 ${index} 人，本批 ${chunk.length} 人未确认生效，剩余 ${targets.length - index - chunk.length} 人未提交。
${describe(result)}`
		};
	}
	return {
		ok: true,
		count: targets.length
	};
}
/** 入群申请列表（机器人需是群管理员） */

export { botRole, groupInfo, muteState, setAllMute };