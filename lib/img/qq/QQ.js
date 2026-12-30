import { icons } from "./icons.js";
import { topics } from "../views/Harbor.js";
import React from "react";

// src/img/qq/QQ.tsx
const artwork = {
	成员身份: "user-circle",
	成员禁言: "sound-mute-1",
	解除禁言: "task-checked",
	全员禁言: "sound-mute-1",
	全员解禁: "task-checked",
	移出成员: "user-blocked",
	拉黑成员: "user-blocked",
	解除拉黑: "usergroup-add",
	审批结果: "mail",
	自动审批: "chat-setting",
	验证放行: "secured",
	清理报告: "delete-time",
	群管帮助: "chat-bubble-help",
	群管面板: "dashboard",
	群成员: "usergroup",
	群信息: "info-circle",
	黑名单: "user-blocked",
	禁言状态: "sound-mute-1",
	自动群管: "chat-setting",
	违禁词: "chat-error",
	刷屏设置: "alarm",
	入群申请: "mail",
	新的入群申请: "usergroup-add",
	进群验证: "lock-checked",
	验证状态: "task-checked",
	入群验证: "secured",
	发言榜: "chart-bar",
	潜水榜: "moon",
	未发言成员: "user-invisible",
	清理预览: "delete-time",
	完整指令: "book-open",
	我的标识: "user-circle"
};
const palette = {
	sea: [
		"#0757ae",
		"#007bdd",
		"#28b7ff",
		"#e5f5ff"
	],
	night: [
		"#25328b",
		"#4056cd",
		"#659dff",
		"#e9efff"
	],
	dawn: [
		"#983708",
		"#c24515",
		"#ff9756",
		"#fff0e7"
	],
	dusk: [
		"#4935a1",
		"#6650cd",
		"#a18aff",
		"#f0edff"
	],
	jade: [
		"#036056",
		"#037d78",
		"#29d8bc",
		"#dcf9f5"
	]
};
function QQIcon({ name, size = 40 }) {
	return /* @__PURE__ */ React.createElement("svg", {
		"data-qq-icon": name,
		viewBox: name === "logo-qq" ? "0 0 26 26" : "0 0 24 24",
		fill: "currentColor",
		width: size,
		height: size,
		"aria-hidden": "true"
	}, icons[name].map((d, i) => /* @__PURE__ */ React.createElement("path", {
		key: i,
		d
	})));
}
function Penguin() {
	return /* @__PURE__ */ React.createElement("svg", {
		width: "142",
		height: "142",
		viewBox: "0 0 26 26"
	}, /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("linearGradient", {
		id: "ink",
		x2: "0.3",
		y2: "1"
	}, /* @__PURE__ */ React.createElement("stop", { stopColor: "#243653" }), /* @__PURE__ */ React.createElement("stop", {
		offset: "1",
		stopColor: "#07152c"
	})), /* @__PURE__ */ React.createElement("clipPath", { id: "penguin" }, /* @__PURE__ */ React.createElement("path", { d: icons["logo-qq"][0] }))), /* @__PURE__ */ React.createElement("path", {
		d: icons["logo-qq"][0],
		fill: "url(#ink)"
	}), /* @__PURE__ */ React.createElement("g", { clipPath: "url(#penguin)" }, /* @__PURE__ */ React.createElement("path", {
		d: "M3 20Q10 22 13 24Q17 21 23 20V26H3Z",
		fill: "#ffac16"
	}), /* @__PURE__ */ React.createElement("ellipse", {
		cx: "12.75",
		cy: "16.2",
		rx: "6.45",
		ry: "6.8",
		fill: "#fff"
	})), /* @__PURE__ */ React.createElement("ellipse", {
		cx: "10.7",
		cy: "6.6",
		rx: "1.6",
		ry: "2.36",
		fill: "white"
	}), /* @__PURE__ */ React.createElement("ellipse", {
		cx: "14.9",
		cy: "6.6",
		rx: "1.6",
		ry: "2.36",
		fill: "white"
	}), /* @__PURE__ */ React.createElement("ellipse", {
		cx: "11.3",
		cy: "6.8",
		rx: ".62",
		ry: "1.06",
		fill: "#102035"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M14 7.2Q14.8 5.3 15.75 7.1",
		stroke: "#102035",
		strokeWidth: ".62",
		fill: "none",
		strokeLinecap: "round"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M8.2 9.6Q12.9 7.7 17.3 9.6Q12.9 12.4 8.2 9.6",
		fill: "#ffb200"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M4.6 10.5Q12.7 13 20.9 10.5L21.8 13.2Q13 16.3 3.8 13.2Z",
		fill: "#ff3646"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M7.6 13.5L10.8 14V18.4L7.5 18Z",
		fill: "#ea2538"
	}));
}
function QQBadge({ title }) {
	const tone = topics[title]?.[1] ?? "sea";
	return /* @__PURE__ */ React.createElement("span", {
		className: "badge",
		style: {
			background: palette[tone][3],
			color: palette[tone][1]
		}
	}, /* @__PURE__ */ React.createElement(QQIcon, { name: artwork[title] ?? "info-circle" }));
}
const qqStyles = `
.qq{background:linear-gradient(164deg,#dcf3ff,transparent 490px),#f2f6fc;color:#163458}
.qq header{background:radial-gradient(ellipse at 80% 125%,#9ff9ff,transparent 55%),linear-gradient(118deg,#064db7,#0089eb 53%,#28b7ff 84%,#56e2ff);overflow:hidden}
.qq header:before,.qq header:after{content:"";position:absolute;width:760px;height:320px;border:2px solid #ffffff4f;border-radius:50%;right:-200px;top:-89px;transform:rotate(-24deg);background:linear-gradient(140deg,#ffffff10,#ffffff02)}
.qq header:after{right:-98px;top:135px;transform:rotate(-14deg);background:linear-gradient(165deg,#ffffff38,transparent 55%)}
.qq article{z-index:1;width:636px}
.qq .brand{color:white;letter-spacing:2px}
.qq .brand i{background:white;opacity:.72}
.qq h1{font-weight:800;letter-spacing:2px}
.qq .sub{color:#f5fcff;text-shadow:0 2px 4px #06449755}
.qq section,.qq main>h2:first-child,.qq main>h2:first-child+div,.qq main>h2:first-child+section{background:#fff;border-color:white}
.qq section{box-shadow:0 6px 20px #1258aa0d}
.qq .tiles section{box-shadow:none}
.qq .tiles section+section,.qq .tool,.qq .row{border-color:#e7eef7}
.qq h2:before{background:#09adff;border-radius:8px;width:9px;height:30px;transform:none}
.qq .tip{background:#dfeffd;color:#125391}
.qq .badge{border-radius:50%}
.qq .track div{background:linear-gradient(90deg,#1586ff,#40d6ff)}
.qq .challenge .targets b{background:linear-gradient(145deg,#eefaff,#e6eaff);border-color:#abcaff;color:#224999;box-shadow:0 6px #c6deff}
.qq .podium section{background:linear-gradient(#e0ecff,white 60%);border-color:#9db5cb}
.qq .podium section:first-child{background:linear-gradient(#ffe3a6,white 68%);border-color:#ecaa3a}
.qq .podium section:nth-child(3){background:linear-gradient(#ffddca,white 60%);border-color:#d2875c}
.qq-art{position:absolute;right:0;width:370px;height:300px;bottom:0;z-index:1;display:grid;place-items:center}
.qq-art .bubble,.qq-art .token,.qq-art .mini{display:grid;place-items:center;position:absolute;color:white}
.qq-art .bubble{width:203px;height:181px;top:48px;left:62px;border-radius:72px;transform:rotate(-12deg);background:linear-gradient(150deg,#97faff 1%,#21c7ff 34%,#0081fc 75%);box-shadow:inset 3px 5px 5px #fff9,inset -6px -13px 9px #0061ef80,0 11px #0077dc,0 21px 22px #0046bd55}
.qq-art .bubble:after{content:"";position:absolute;bottom:-21px;left:51px;border:17px solid transparent;border-left:28px solid #0083f7;transform:rotate(12deg)}
.qq-art .bubble svg{filter:drop-shadow(0 5px 1px #007bd8)}
.qq-art .token{right:31px;bottom:58px;transform:rotate(13deg);width:103px;height:103px;border-radius:34px;color:var(--mid);background:linear-gradient(155deg,white 35%,var(--pale));box-shadow:0 7px 0 #b9dfff,0 16px 18px #07549d40}
.qq-art .mini{left:28px;top:45px;border-radius:50%;background:linear-gradient(#ffe784,#ff9e23);width:65px;height:65px;transform:rotate(-16deg);box-shadow:inset 2px 3px 4px #fff9,0 5px #ed851d,0 10px 18px #074ebd40}
.qq-art .spark{position:absolute;right:38px;top:46px;color:white;transform:rotate(13deg)}
.qq-art .dots{position:absolute;left:37px;bottom:79px;width:14px;height:14px;background:white;border-radius:50%;box-shadow:-24px -20px 0 -3px #fff9,249px -79px 0 1px #fff9,216px -147px 0 -3px white}
`;
function QQ({ title, subtitle, children }) {
	const [, tone, label] = topics[title] ?? topics.群信息;
	const [deep, mid, sky, pale] = palette[tone];
	return /* @__PURE__ */ React.createElement("div", {
		className: "qq",
		style: {
			"--deep": deep,
			"--mid": mid,
			"--sky": sky,
			"--pale": pale
		}
	}, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("div", { className: "qq-art" }, /* @__PURE__ */ React.createElement("div", { className: "bubble" }, /* @__PURE__ */ React.createElement(Penguin, null)), /* @__PURE__ */ React.createElement("div", { className: "mini" }, /* @__PURE__ */ React.createElement(QQIcon, {
		name: "chat-bubble-smile",
		size: 40
	})), /* @__PURE__ */ React.createElement("div", { className: "spark" }, /* @__PURE__ */ React.createElement(QQIcon, {
		name: "star",
		size: 36
	})), /* @__PURE__ */ React.createElement("div", { className: "dots" }), /* @__PURE__ */ React.createElement("div", { className: "token" }, /* @__PURE__ */ React.createElement(QQIcon, {
		name: artwork[title] ?? "chat-setting",
		size: 64
	}))), /* @__PURE__ */ React.createElement("article", null, /* @__PURE__ */ React.createElement("div", { className: "brand" }, /* @__PURE__ */ React.createElement(QQIcon, {
		name: "logo-qq",
		size: 34
	}), " QQ 群管 ", /* @__PURE__ */ React.createElement("i", null), label), /* @__PURE__ */ React.createElement("h1", null, title), /* @__PURE__ */ React.createElement("div", { className: "sub" }, subtitle))), children);
}

export { QQ, QQBadge, QQIcon, qqStyles };