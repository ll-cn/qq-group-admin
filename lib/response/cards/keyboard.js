import { Format } from "alemonjs";

// src/response/cards/keyboard.ts
function command(title, data, admin = false) {
	return {
		title,
		data,
		type: "command",
		permission: admin ? { type: 1 } : void 0
	};
}
const home = command("帮助", "/群管帮助");
const panel = command("面板", "/群管面板", true);
const members = command("成员", "/群成员", true);
const info = command("群信息", "/群信息", true);
const rank = command("发言榜", "/群管发言榜");
const requests = command("申请", "/入群申请", true);
const verification = command("验证", "/群管验证状态", true);
const muted = command("禁言状态", "/群管禁言状态", true);
const policyRows = [[command("群管开关", "/群管开关", true), command("违禁词", "/群管违禁词", true)], [
	command("刷屏设置", "/群管刷屏设置", true),
	panel,
	home
]];
const helpRows = [
	[rank, command("文字版", "/群管帮助 文字")],
	[
		panel,
		info,
		members
	],
	[
		muted,
		requests,
		verification
	]
];
const rankRows = [[
	command("1天", "/群管发言榜 1"),
	command("7天", "/群管发言榜 7"),
	command("30天", "/群管发言榜 30")
], [command("潜水榜", "/群管潜水榜 7", true), home]];
function layout(rows) {
	const result = [];
	const seen = /* @__PURE__ */ new Set();
	for (const source of rows) {
		let row = [], width = 0;
		for (const button of source) {
			if (seen.has(button.data)) continue;
			seen.add(button.data);
			const length = Array.from(button.title).length;
			if (!length || length > 4) throw new RangeError("按钮标签需要 1 至 4 个字");
			if (row.length >= 5 || width + length > 8) {
				result.push(row);
				row = [];
				width = 0;
			}
			row.push(button);
			width += length;
		}
		if (row.length) result.push(row);
	}
	if (result.length > 5) throw new RangeError("按钮超出五行，请分页");
	return result;
}
function keyboard(rows) {
	const group = Format.createButtonGroup();
	layout(rows).forEach((row, index) => {
		group.addRow();
		for (const { title, data, type = "call", permission } of row) group.addButton(title, data, {
			type,
			autoEnter: type === "command",
			style: index === 0 ? "blue" : "gray",
			rawData: {},
			...permission ? { permission } : {}
		});
	});
	return group;
}

export { command, helpRows, home, info, keyboard, layout, members, muted, panel, policyRows, rank, rankRows, requests, verification };