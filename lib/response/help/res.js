import { sendCard } from "../cards/send.js";
import { command, helpRows, requests, verification } from "../cards/keyboard.js";
import { reply } from "../../infrastructure/platform/message.js";
import { HELP_TEXT } from "../../render/help.js";
import { readArgs } from "../../services/context.js";
import { requireAdmin } from "../../services/permission.js";

// src/response/help/res.ts
async function help() {
	const first = String(readArgs()[0] ?? "").trim().toLowerCase();
	if ([
		"文字",
		"文本",
		"text",
		"txt"
	].includes(first)) return reply(HELP_TEXT);
	return sendCard({
		card: { kind: "help" },
		rows: helpRows,
		fallback: HELP_TEXT
	});
}
/** 按钮面板：点一下直接执行 */
async function panel() {
	if (!await requireAdmin()) return;
	const admin = { type: 1 };
	await sendCard({
		card: { kind: "panel" },
		fallback: "群管面板，点按钮直接执行。全员禁言和全员解禁立即生效。",
		rows: [
			[{
				title: "禁言状态",
				data: "/群管禁言状态",
				permission: admin
			}, {
				title: "群成员",
				data: "/群成员",
				permission: admin
			}],
			[{
				title: "全员禁言",
				data: "/群管全员禁言",
				permission: admin
			}, {
				title: "全员解禁",
				data: "/群管解除全员禁言",
				permission: admin
			}],
			[{
				title: "群信息",
				data: "/群信息",
				permission: admin
			}, {
				title: "群管帮助",
				data: "/群管帮助"
			}],
			[
				requests,
				verification,
				command("自动群管", "/群管开关", true)
			]
		]
	});
}

export { help, panel };