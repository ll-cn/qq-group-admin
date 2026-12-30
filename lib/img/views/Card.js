import { Harbor, Icon, topics } from "./Harbor.js";
import { QQ, QQBadge, QQIcon, qqStyles } from "../qq/QQ.js";
import { css } from "./style.js";
import { VERSION } from "../../shared/version.js";
import React from "react";

// src/img/views/Card.tsx
const guide = [
	[
		"群信息",
		"/群信息",
		"/群管面板"
	],
	[
		"群成员",
		"/群成员",
		"/群管查昵称 @成员"
	],
	[
		"禁言状态",
		"/群管禁言 @成员 10m",
		"/群管解禁 @成员"
	],
	[
		"入群申请",
		"/入群申请",
		"/群管同意 2　/群管拒绝 2"
	],
	[
		"验证状态",
		"/群管验证状态",
		"/进群验证"
	],
	[
		"自动群管",
		"/群管开关",
		"/群管违禁词\n/群管刷屏设置"
	],
	[
		"潜水榜",
		"/群管潜水榜 7",
		"/查看30天未发言的人"
	],
	[
		"黑名单",
		"/群管黑名单",
		"/群管解除拉黑 openid"
	]
];
const panel = [
	["禁言状态", "全员设置与禁言剩余时间"],
	["群成员", "查看成员编号与身份"],
	["群信息", "人数、权限和管理统计"],
	["群管帮助", "查看指令和用法"],
	["入群申请", "通过或拒绝入群申请"],
	["验证状态", "查看验证规则和进度"],
	["自动群管", "违禁词与刷屏规则"]
];
function Badge({ title }) {
	const [icon, tone] = topics[title] ?? (title === "完整指令" ? topics.群管帮助 : topics.群信息);
	return /* @__PURE__ */ React.createElement("span", { className: "badge " + tone }, /* @__PURE__ */ React.createElement(Icon, { name: icon }));
}
const QQTheme = React.createContext(false);
const detailIcons = {
	warn: "error-triangle",
	ban: "user-blocked",
	time: "time"
};
function DetailIcon({ name, size }) {
	return React.useContext(QQTheme) ? /* @__PURE__ */ React.createElement(QQIcon, {
		name: detailIcons[name],
		size
	}) : /* @__PURE__ */ React.createElement(Icon, {
		name,
		size
	});
}
function Guide({ admin }) {
	const EntryIcon = React.useContext(QQTheme) ? QQBadge : Badge;
	return /* @__PURE__ */ React.createElement(React.Fragment, null, !admin && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("h2", null, "常用查询"), /* @__PURE__ */ React.createElement("div", { className: "tiles" }, [
		["发言榜", "/群管发言榜 7"],
		["完整指令", "/群管帮助 文字"],
		["我的标识", "/群管我的openid"]
	].map(([name, cmd]) => /* @__PURE__ */ React.createElement("section", { key: name }, /* @__PURE__ */ React.createElement(EntryIcon, { title: name }), /* @__PURE__ */ React.createElement("b", null, name), /* @__PURE__ */ React.createElement("small", null, cmd))))), /* @__PURE__ */ React.createElement("h2", null, admin ? "管理工具" : "管理指令", /* @__PURE__ */ React.createElement("small", null, "群主与管理员")), /* @__PURE__ */ React.createElement("section", { className: "grid" }, (admin ? panel : guide).map(([title, a, b]) => /* @__PURE__ */ React.createElement("div", {
		className: "tool",
		key: title
	}, /* @__PURE__ */ React.createElement(EntryIcon, { title }), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, title), /* @__PURE__ */ React.createElement("small", null, a, b && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("br", null), b)))))), admin ? /* @__PURE__ */ React.createElement("div", { className: "alert" }, /* @__PURE__ */ React.createElement(DetailIcon, { name: "warn" }), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "全员禁言　/　全员解禁"), /* @__PURE__ */ React.createElement("div", null, "点击下方对应按钮后立即生效，请先确认当前群聊。"))) : /* @__PURE__ */ React.createElement("div", { className: "tip" }, "发 /群管 打开帮助，点「文字版」查看全部指令和清理步骤。", /* @__PURE__ */ React.createElement("br", null), "指定成员可用 openid 或「#序号」。机器人收到提及时也可用 @。"));
}
function Ranking({ rows }) {
	const face = (r) => /* @__PURE__ */ React.createElement("div", { className: "avatar" }, Array.from(r.name)[0], r.avatar && /^https?:\/\//i.test(r.avatar) && /* @__PURE__ */ React.createElement("img", {
		alt: "",
		src: r.avatar
	}));
	return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "podium" }, rows.slice(0, 3).map((r, i) => /* @__PURE__ */ React.createElement("section", { key: i }, /* @__PURE__ */ React.createElement("strong", null, "NO. ", i + 1), face(r), /* @__PURE__ */ React.createElement("b", null, r.name), /* @__PURE__ */ React.createElement("div", { className: "count" }, r.count.toLocaleString("en-US"), " ", /* @__PURE__ */ React.createElement("small", null, "次")), /* @__PURE__ */ React.createElement("small", null, r.percent, "　·　", r.last)))), rows.length > 3 && /* @__PURE__ */ React.createElement("section", null, rows.slice(3).map((r, i) => /* @__PURE__ */ React.createElement("div", {
		className: "row",
		key: i
	}, /* @__PURE__ */ React.createElement("strong", null, i + 4), face(r), /* @__PURE__ */ React.createElement("div", { className: "grow" }, /* @__PURE__ */ React.createElement("b", null, r.name), /* @__PURE__ */ React.createElement("small", null, r.last), /* @__PURE__ */ React.createElement("div", { className: "track" }, /* @__PURE__ */ React.createElement("div", { style: { width: r.barPercent + "%" } }))), /* @__PURE__ */ React.createElement("div", { className: "score" }, /* @__PURE__ */ React.createElement("b", null, r.count.toLocaleString("en-US")), /* @__PURE__ */ React.createElement("small", null, r.percent))))));
}
function List({ title, lines, words }) {
	const roster = title === "群成员";
	const rules = title === "进群验证" || title === "验证状态";
	const data = lines.filter(Boolean).flatMap((line) => rules && !line.startsWith("· ") ? line.split(/[\n｜]/).filter(Boolean) : [line]);
	if (title === "违禁词") return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("section", { className: "words" }, (words?.length ? words : (data[0] ?? "").split("、")).map((word, i) => /* @__PURE__ */ React.createElement("em", { key: i }, word))), data.length > 1 && /* @__PURE__ */ React.createElement("div", { className: "tip" }, data.slice(1).join("\n")));
	return /* @__PURE__ */ React.createElement(React.Fragment, null, title === "清理预览" && /* @__PURE__ */ React.createElement("div", { className: "alert" }, /* @__PURE__ */ React.createElement(DetailIcon, { name: "warn" }), "5 分钟内有效，执行前将重新核对成员身份和发言记录。"), /* @__PURE__ */ React.createElement("section", { className: roster ? "grid roster" : title === "群信息" ? "overview" : "" }, data.map((line, i) => {
		const entry = /^(\d+)\. (.*)$/s.exec(line);
		if (entry) {
			const [, id, name] = entry;
			return /* @__PURE__ */ React.createElement("div", {
				className: "row",
				key: i
			}, /* @__PURE__ */ React.createElement("strong", null, id.padStart(2, "0")), /* @__PURE__ */ React.createElement("div", { className: "grow" }, title === "潜水榜" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("b", null, name.split("   ·   ")[0]), /* @__PURE__ */ React.createElement("small", null, name.split("   ·   ").slice(1).join(" · "))) : name));
		}
		const pair = !line.startsWith("· ") && /^([^：\n]{1,12})：(.+)$/s.exec(line);
		const timer = (title === "禁言状态" || title === "验证状态") && /^· (.+) 剩 (.+)$/s.exec(line);
		if (timer) return /* @__PURE__ */ React.createElement("div", {
			className: "row timer",
			key: i
		}, /* @__PURE__ */ React.createElement(DetailIcon, {
			name: "time",
			size: 32
		}), /* @__PURE__ */ React.createElement("div", { className: "grow" }, timer[1]), /* @__PURE__ */ React.createElement("em", null, "剩 ", timer[2]));
		if (pair) {
			const [, label, value] = pair;
			return /* @__PURE__ */ React.createElement("div", {
				key: i,
				className: value.length > 18 || label === "测试" ? "row field stacked" : "row field"
			}, /* @__PURE__ */ React.createElement("strong", null, label), [
				"开",
				"关",
				"是",
				"否",
				"禁言中",
				"未开启"
			].includes(value) ? /* @__PURE__ */ React.createElement("em", { className: [
				"关",
				"否",
				"未开启"
			].includes(value) ? "off" : "" }, "●　", value) : /* @__PURE__ */ React.createElement("span", null, value));
		}
		return /* @__PURE__ */ React.createElement("div", {
			key: i,
			className: "row wide " + (/\/[\u4e00-\u9fff]/.test(line) ? "hint" : "")
		}, title === "黑名单" && line.startsWith("· ") ? /* @__PURE__ */ React.createElement(DetailIcon, {
			name: "ban",
			size: 30
		}) : title === "刷屏设置" ? /* @__PURE__ */ React.createElement(DetailIcon, {
			name: "time",
			size: 32
		}) : null, title === "黑名单" ? line.replace(/^· /, "") : line);
	})));
}
function ReportView({ card }) {
	const { name, avatar, lines, counts, accent = "blue" } = card;
	const BadgeIcon = React.useContext(QQTheme) ? QQBadge : Badge;
	return /* @__PURE__ */ React.createElement("section", { className: "report " + accent }, /* @__PURE__ */ React.createElement("div", { className: "row subject" }, avatar || card.title === "成员身份" || card.title === "我的标识" ? /* @__PURE__ */ React.createElement("div", { className: "avatar" }, Array.from(name)[0], avatar && /^https?:\/\//i.test(avatar) && /* @__PURE__ */ React.createElement("img", {
		src: avatar,
		alt: ""
	})) : /* @__PURE__ */ React.createElement(BadgeIcon, { title: card.title }), /* @__PURE__ */ React.createElement("b", { className: "grow" }, name)), counts?.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "counts" }, counts.map(([label, value]) => /* @__PURE__ */ React.createElement("div", { key: label }, /* @__PURE__ */ React.createElement("b", null, value), /* @__PURE__ */ React.createElement("small", null, label)))), lines.map((line, i) => {
		const at = line.indexOf("：");
		return at > 0 && at <= 9 ? /* @__PURE__ */ React.createElement("div", {
			className: "row field",
			key: i
		}, /* @__PURE__ */ React.createElement("strong", null, line.slice(0, at)), /* @__PURE__ */ React.createElement("span", { className: "grow" }, line.slice(at + 1))) : /* @__PURE__ */ React.createElement("div", {
			key: i,
			className: "row wide"
		}, line);
	}));
}
function Board({ card }) {
	switch (card.kind) {
		case "help":
		case "panel": return /* @__PURE__ */ React.createElement(Guide, { admin: card.kind === "panel" });
		case "list": return /* @__PURE__ */ React.createElement(List, card);
		case "report": return /* @__PURE__ */ React.createElement(ReportView, { card });
		case "rank": return /* @__PURE__ */ React.createElement(Ranking, card);
		case "applications": return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("section", null, card.entries.map((e, i) => /* @__PURE__ */ React.createElement("div", {
			className: "row apply",
			key: i
		}, /* @__PURE__ */ React.createElement("strong", null, String(i + 1).padStart(2, "0")), /* @__PURE__ */ React.createElement("div", { className: "grow" }, /* @__PURE__ */ React.createElement("b", null, e.name), /* @__PURE__ */ React.createElement("small", null, e.detail), e.risk && /* @__PURE__ */ React.createElement("small", { className: "risk" }, "风险提示：", e.risk)), /* @__PURE__ */ React.createElement("em", null, e.source)))), card.entries.length > 5 && /* @__PURE__ */ React.createElement("div", { className: "tip" }, "按钮对应前 5 人。其余申请请按序号处理。", /* @__PURE__ */ React.createElement("br", null), "/群管同意 序号　/群管拒绝 序号 [理由]"));
		case "verify": return /* @__PURE__ */ React.createElement("section", { className: "challenge" }, /* @__PURE__ */ React.createElement("div", null, card.prompt), /* @__PURE__ */ React.createElement("div", { className: "targets" }, card.targets.map((t, i) => /* @__PURE__ */ React.createElement("b", { key: i }, t))), /* @__PURE__ */ React.createElement("small", null, "请使用消息下方的按钮作答"));
	}
}
function View({ card, theme = "harbor" }) {
	const qq = theme === "qq";
	const Frame = qq ? QQ : Harbor;
	const title = "title" in card ? card.title : card.kind === "help" ? "群管帮助" : "群管面板";
	const subtitle = "subtitle" in card ? card.subtitle : card.kind === "help" ? "发送指令或点击消息下方的快捷按钮" : "点击消息下方的按钮管理当前群聊";
	return /* @__PURE__ */ React.createElement("html", { lang: "zh-CN" }, /* @__PURE__ */ React.createElement("head", null, /* @__PURE__ */ React.createElement("meta", { charSet: "utf-8" }), /* @__PURE__ */ React.createElement("style", null, qq ? css + qqStyles : css)), /* @__PURE__ */ React.createElement("body", null, /* @__PURE__ */ React.createElement(Frame, {
		title,
		subtitle
	}, /* @__PURE__ */ React.createElement("main", null, /* @__PURE__ */ React.createElement(QQTheme.Provider, { value: qq }, /* @__PURE__ */ React.createElement(Board, { card }))), /* @__PURE__ */ React.createElement("footer", null, /* @__PURE__ */ React.createElement("span", null, qq ? /* @__PURE__ */ React.createElement(QQIcon, {
		name: "logo-qq",
		size: 27
	}) : /* @__PURE__ */ React.createElement(Icon, {
		name: "check",
		size: 27
	}), card.kind === "rank" ? "按最近发言时间筛选，次数为累计值" : card.kind === "verify" ? "仅限本人作答" : qq ? "QQ 群管理助手" : "群管理助手"), /* @__PURE__ */ React.createElement("span", null, "v", VERSION)))));
}

export { View as default };