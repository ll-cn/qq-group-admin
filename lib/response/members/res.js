import { sendCard, sendList } from "../cards/send.js";
import { command, home, info as info$1, input, members, muted, panel, rank } from "../cards/keyboard.js";
import { compat } from "../../infrastructure/platform/fields.js";
import { botRole, groupInfo, muteState } from "../../infrastructure/platform/guild.js";
import { blacklist, members as members$1 } from "../../infrastructure/platform/members.js";
import { recall, reply } from "../../infrastructure/platform/message.js";
import { getGroup } from "../../infrastructure/storage/groups.js";
import { guildId, readArgs } from "../../services/context.js";
import { requireAdmin } from "../../services/permission.js";

// src/response/members/res.ts
function pages(size, total, cmd) {
	const max = Math.max(1, Math.ceil(total / size));
	const n = Math.min(max, Number(readArgs().find((arg) => /^[1-9]\d*$/.test(arg))) || 1);
	const nav = [];
	if (n > 1) nav.push(command("上一页", cmd + " " + (n - 1), true));
	if (n < max) nav.push(command("下一页", cmd + " " + (n + 1), true));
	return {
		start: (n - 1) * size,
		end: n * size,
		nav,
		suffix: max > 1 ? " · 第 " + n + "/" + max + " 页" : ""
	};
}
/** 黑名单 */
async function banList() {
	if (!await requireAdmin()) return;
	const res = await blacklist();
	if (!res.ok) return reply(`查不到黑名单：${res.reason}`);
	if (!res.items.length) return sendList("黑名单", "已拉黑成员", ["黑名单是空的。"], [[
		members,
		panel,
		home
	]]);
	const withIds = readArgs().some((arg) => /^(openid|id|完整)$/i.test(arg));
	const { start, end, nav, suffix } = pages(20, res.items.length, withIds ? "/群管黑名单 openid" : "/群管黑名单");
	const page = start / 20 + 1;
	const lines = res.items.slice(start, end).map((item, i) => {
		const data = compat(item);
		const uid = data.userId || data.UserId;
		const name = data.userName || data.UserName || data.username;
		const label = name && name !== uid ? name : withIds ? "" : uid?.slice(0, 8) || "未知成员";
		return start + i + 1 + ". " + label + (withIds ? " " + (uid || "未提供 ID") : "");
	});
	if (withIds) return sendCard({
		fallback: ["黑名单 · " + res.items.length + " 人" + suffix, ...lines].join("\n"),
		rows: [nav, [input("解除拉黑", "/群管解除拉黑"), command("返回名单", "/群管黑名单 " + page, true)]]
	});
	return sendList("黑名单", res.items.length + " 人" + suffix, lines.map((x) => "· " + x), [
		nav,
		[command("完整ID", "/群管黑名单 openid " + page, true), input("解除拉黑", "/群管解除拉黑")],
		[members, panel]
	]);
}
/** 群成员 */
async function memberList() {
	if (!await requireAdmin()) return;
	const gid = guildId();
	const withOpenId = readArgs().some((arg) => /^(openid|id|完整)$/i.test(arg));
	const res = await members$1(gid, withOpenId);
	if (!res.items.length) return reply(`拉不到群成员列表：${res.reason}\n这个接口需要白名单权限，拉不到时可以直接用 openid 指定对象。`);
	const { start, end, nav, suffix } = pages(25, res.items.length, withOpenId ? "/群成员 openid" : "/群成员");
	const lines = [`群成员（已取 ${res.items.length} 人${withOpenId ? "，含 openid" : ""}）${withOpenId ? suffix : ""}`];
	if (res.failed) lines.push("仅显示已加载的成员：" + res.reason);
	res.items.slice(start, end).forEach((item, index) => {
		const role = item.Role === "owner" ? " [群主]" : item.Role === "admin" ? " [管理]" : "";
		lines.push(`${start + index + 1}. ${item.UserName || "（无昵称）"}${role}${withOpenId && item.UserId ? ` ${item.UserId}` : ""}`);
	});
	if (withOpenId) return sendCard({
		fallback: lines.join("\n"),
		rows: [nav, [command("返回名单", "/群成员 " + (1 + start / 25), true), panel]]
	});
	await sendList("群成员", "序号可用于指定成员" + suffix, lines, [
		nav,
		[command("完整ID", "/群成员 openid " + (1 + start / 25), true), info$1],
		[rank, panel]
	]);
}
/** 群信息 */
async function info() {
	const gid = guildId();
	const group = getGroup(gid);
	const lines = [];
	const res = await groupInfo();
	if (res.ok) {
		const data = compat(res.data);
		lines.push(`群名：${data.GuildName ?? data.groupName ?? data.name ?? "未知"}`);
		const count = data.MemberCount ?? data.memberCount;
		if (count != null) lines.push(`人数：${count}`);
	} else lines.push(`群信息：${res.reason}`);
	const role = await botRole();
	lines.push(`我的身份：${role.ok ? roleText(role.role) : `查询失败（${role.reason}）`}`);
	const state = await muteState();
	lines.push(`全员禁言：${state.ok ? state.global?.mode === "always" ? "开" : state.global?.mode === "schedule" ? "定时禁言" : "关" : "查不到"}`);
	lines.push(`自动群管：${group.auto.enabled ? "开" : "关"}`);
	lines.push(`本群累计：禁言 ${group.stats.muted ?? 0} 次、移出 ${group.stats.kicked ?? 0} 次`);
	await sendList("群信息", "当前群聊概览", lines, [[
		members,
		rank,
		panel
	], [muted, home]]);
}
function roleText(role) {
	if (role === "owner") return "群主";
	if (role === "admin") return "管理员";
	if (role === "member") return "普通成员（没有管理权限）";
	return role || "未知";
}
/** 撤回自己上一条消息 */
async function recallSelf() {
	if (!await requireAdmin()) return;
	if (!await recall()) await reply("撤回失败。官方接口只能撤回我自己发的消息。");
}

export { banList, info, memberList, recallSelf };