import { sendCard } from "./send.js";
import { lookupAvatar, lookupName } from "../../infrastructure/storage/nickname.js";
import { guildId } from "../../services/context.js";

// src/response/cards/report.ts
function report(data, rows, caption) {
	const stats = data.counts?.map(([label, n]) => label + " " + n).join(" · ");
	return sendCard({
		card: {
			kind: "report",
			...data
		},
		rows,
		caption,
		fallback: [
			data.title,
			data.subtitle,
			data.name,
			stats,
			...data.lines,
			caption
		].filter(Boolean).join("\n")
	});
}
function profile(uid, name, role, extra, rows, self = false, avatar) {
	return report({
		title: self ? "我的标识" : "成员身份",
		subtitle: "OpenID 见消息正文，可直接复制",
		name: [name, lookupName(guildId(), uid)].find((label) => label && label !== uid) || "未知昵称",
		avatar: avatar || lookupAvatar(guildId(), uid),
		lines: [role && "群内角色：" + ({
			owner: "群主",
			admin: "管理员",
			member: "成员"
		}[role] || role), ...extra].filter(Boolean)
	}, rows, uid);
}

export { profile, report };