import { getConfig } from "../app/config.js";
import { compat } from "../infrastructure/platform/fields.js";
import { members } from "../infrastructure/platform/members.js";
import { reply, sendMarkdown } from "../infrastructure/platform/message.js";
import { lookupRole, rememberRole } from "../infrastructure/storage/roles.js";
import { event } from "./context.js";
import { isOk, logError, logInfo } from "../shared/util.js";
import { useMember } from "alemonjs";

// src/services/permission.ts
/** 事件里带的群内角色：框架把 author.member_role 放在 event.Role（原始 payload 里也有） */
function roleOf(evt) {
	return String(evt?.Role || evt?.value?.author?.member_role || evt?.MemberRole || "");
}
const checks = /* @__PURE__ */ new WeakMap();
async function resolveRole(evt) {
	const gid = String(evt?.GuildId ?? "");
	const uid = String(evt?.UserId ?? "");
	if (!gid || !uid) return "";
	try {
		const [member] = useMember();
		const result = await member.info({
			userId: uid,
			guildId: gid
		});
		if (isOk(result)) {
			const item = compat(result.data);
			const role = item.Role || item.role || item.member_role;
			if (role) {
				rememberRole(gid, uid, role);
				return role;
			}
		}
	} catch {}
	try {
		const res = await members(gid, true);
		const item = res.items.find((member) => String(member.UserId) === uid);
		if (item?.Role) {
			rememberRole(gid, uid, item.Role);
			return item.Role;
		}
		if (!res.failed) return "";
	} catch {}
	return lookupRole(gid, uid);
}
async function effectiveRole(evt) {
	if (evt?.IsMaster) return "owner";
	const role = roleOf(evt);
	if (role || !evt) return role;
	let pending = checks.get(evt);
	if (!pending) {
		pending = resolveRole(evt);
		checks.set(evt, pending);
	}
	return pending;
}
async function isOwnerStrict(evt = event()) {
	return await effectiveRole(evt) === "owner";
}
/**
* 审批按钮的权限：按 joinRequest.approval 决定门槛。
* admin = 群主 + 管理员 + 主人；owner = 只有群主 + 主人。
*/
async function canApprove(evt = event()) {
	if ((getConfig().joinRequest?.approval === "owner" ? "owner" : "admin") === "owner") return isOwnerStrict(evt);
	return hasAdminAccess(evt);
}
/** 按钮点击的回执 @ 上点击者，让人看出是谁点的；指令消息保持纯文本 */
async function sayTo(evt, text) {
	const uid = String(evt?.UserId ?? "");
	if (!uid || !String(evt?.name ?? "").includes("interaction")) return reply(text);
	return sendMarkdown(text, uid);
}
/**
* 按钮点击的回执：默认不回复，避免群里刷屏。
* 只有真的执行了操作（成功或接口报错）才提示，权限不足一律静默。
*/
async function requireOwner() {
	const evt = event();
	if (await isOwnerStrict(evt)) return true;
	logInfo(`授权被拒：openid=${evt?.UserId}（不是主人也不是群主）`);
	return false;
}
/** 无权限时返回 false，默认静默（不回消息） */
async function hasAdminAccess(evt) {
	const role = await effectiveRole(evt);
	return role === "owner" || role === "admin";
}
async function requireAdmin() {
	const evt = event();
	if (await hasAdminAccess(evt)) return true;
	logInfo(`权限不足：openid=${evt?.UserId}`);
	return false;
}
/**
* 声明式权限校验（对标 Yunzai 的 rule permission）：
* 指令和按钮在注册时声明 permission，分发前统一在这里校验。
* admin = 机器人主人 / 事件自带角色 / 本地角色缓存 / 平台侧接口兜底；all = 任何人可用。
* 校验失败只返回 false，不回复消息 —— 由调用方决定要不要提示（按钮一律静默）。
*/
async function checkPermission(permission = "admin") {
	if (permission === "all") return true;
	if (permission === "admin") return requireAdmin();
	if (permission === "owner") return requireOwner();
	logError(`未知的 permission：${permission}`);
	return false;
}
/** 指令被拒时的提示（按钮不走这里，保持静默） */
async function replyNoPermission(permission = "admin") {
	if (permission === "owner") return reply("这个操作只有机器人主人或群主能做。");
	return reply("这个指令只有群管理员能用。");
}

export { canApprove, checkPermission, replyNoPermission, requireAdmin, requireOwner, sayTo };