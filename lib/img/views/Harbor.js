import React from "react";

// src/img/views/Harbor.tsx
const tones = {
	sea: [
		"#095c70",
		"#0e8393",
		"#8ddada",
		"#e3f4f2"
	],
	dawn: [
		"#813e42",
		"#b14a39",
		"#ffb279",
		"#ffede0"
	],
	dusk: [
		"#533c70",
		"#715194",
		"#eeae98",
		"#f1eafa"
	],
	night: [
		"#172f58",
		"#315689",
		"#7a9ccc",
		"#e6edfb"
	],
	jade: [
		"#105852",
		"#087461",
		"#92d6b0",
		"#e1f4ea"
	]
};
const paths = {
	guide: "M12 21C8 18 6 18 2 18V4Q8 4 12 7Q16 4 22 4V18Q16 18 12 21M12 7V21",
	panel: "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z",
	people: "M3 20V18Q3 13 9 13Q15 13 15 18V20M13 7A4 4 0 1 1 5 7A4 4 0 1 1 13 7M16 4Q22 7 16 10M18 14Q22 15 21 20",
	mute: "M3 9H7L13 4V20L7 15H3ZM17 10L22 15M22 10L17 15",
	check: "M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 11L11 14L16 9",
	mail: "M2 5H22V19H2ZM2 6L12 14L22 6",
	ban: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M6 6L18 18",
	rank: "M7 3H17V10A5 5 0 0 1 7 10ZM7 5H3Q3 12 8 12M17 5H21Q21 12 16 12M12 15V21M7 21H17",
	info: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 11V17M12 7V7.5",
	moon: "M20 15A9 9 0 0 1 9 3A9 9 0 1 0 20 15ZM18 3V9M15 6H21",
	rules: "M3 7H6M10 7H21M3 17H14M18 17H21M10 7A2 2 0 1 1 6 7A2 2 0 1 1 10 7M18 17A2 2 0 1 1 14 17A2 2 0 1 1 18 17",
	warn: "M12 3L22 21H2ZM12 10V14M12 17V17.5",
	time: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 6V12L16 14",
	word: "M3 3H21V17H10L4 21V17H3ZM7 8H17M7 12H13"
};
const topics = {
	成员身份: [
		"people",
		"sea",
		"成员资料"
	],
	我的标识: [
		"people",
		"jade",
		"个人资料"
	],
	成员禁言: [
		"mute",
		"dawn",
		"发言管理"
	],
	解除禁言: [
		"check",
		"jade",
		"发言管理"
	],
	全员禁言: [
		"mute",
		"dawn",
		"群聊限制"
	],
	全员解禁: [
		"check",
		"jade",
		"群聊限制"
	],
	移出成员: [
		"ban",
		"dawn",
		"成员管理"
	],
	拉黑成员: [
		"ban",
		"dusk",
		"访问限制"
	],
	解除拉黑: [
		"check",
		"sea",
		"访问限制"
	],
	审批结果: [
		"mail",
		"sea",
		"申请审核"
	],
	自动审批: [
		"rules",
		"jade",
		"申请策略"
	],
	验证放行: [
		"check",
		"jade",
		"身份核验"
	],
	清理报告: [
		"people",
		"night",
		"成员管理"
	],
	群管帮助: [
		"guide",
		"sea",
		"指令手册"
	],
	群管面板: [
		"panel",
		"night",
		"管理工具"
	],
	群成员: [
		"people",
		"sea",
		"成员名册"
	],
	群信息: [
		"info",
		"jade",
		"群聊概览"
	],
	黑名单: [
		"ban",
		"dusk",
		"访问限制"
	],
	禁言状态: [
		"mute",
		"dawn",
		"发言限制"
	],
	自动群管: [
		"rules",
		"jade",
		"群聊策略"
	],
	违禁词: [
		"word",
		"dusk",
		"内容管理"
	],
	刷屏设置: [
		"time",
		"night",
		"频率限制"
	],
	入群申请: [
		"mail",
		"sea",
		"申请审核"
	],
	新的入群申请: [
		"mail",
		"jade",
		"申请通知"
	],
	进群验证: [
		"check",
		"sea",
		"验证规则"
	],
	验证状态: [
		"time",
		"jade",
		"验证进度"
	],
	入群验证: [
		"check",
		"dusk",
		"身份核验"
	],
	发言榜: [
		"rank",
		"dawn",
		"活跃排行"
	],
	潜水榜: [
		"moon",
		"night",
		"活跃记录"
	],
	未发言成员: [
		"moon",
		"dusk",
		"成员记录"
	],
	清理预览: [
		"warn",
		"dawn",
		"操作确认"
	]
};
function Icon({ name, size = 40 }) {
	return /* @__PURE__ */ React.createElement("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.8",
		strokeLinecap: "round",
		strokeLinejoin: "round"
	}, /* @__PURE__ */ React.createElement("path", { d: paths[name] }));
}
function Sail() {
	return /* @__PURE__ */ React.createElement("g", null, /* @__PURE__ */ React.createElement("path", {
		d: "M847 45V224M757 213H956",
		stroke: "#163853",
		strokeWidth: "6"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#df4a31",
		d: "M849 46L909 57L849 66Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#fff6dc",
		d: "M840 61L758 200Q790 189 840 205ZM855 72Q926 120 938 202Q900 190 855 202Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#f3ca86",
		d: "M840 61L813 194L840 205ZM855 72Q912 137 904 195L938 202Q926 120 855 72Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#d85c3a",
		d: "M857 129Q881 125 913 134L923 153Q886 145 857 149Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#102e47",
		d: "M740 207Q854 232 963 205L933 244H780Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#d95a38",
		d: "M763 229Q844 244 947 225L940 236Q856 253 776 240Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#fff6dc",
		opacity: ".9",
		d: "M683 246Q732 233 793 245L972 243L898 249H780ZM795 260H933L889 265Z"
	}));
}
function Station({ mill }) {
	return /* @__PURE__ */ React.createElement("g", null, /* @__PURE__ */ React.createElement("path", {
		fill: "#fff1cd",
		d: "M800 147H909V217H800Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#386077",
		d: "M868 147H909V217H868Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#163853",
		d: "M794 143H915V157H794ZM829 217V192A10 10 0 0 1 849 192V217Z"
	}), [
		809,
		830,
		851,
		874,
		895
	].map((x) => /* @__PURE__ */ React.createElement("path", {
		key: x,
		d: `M${x} 164h8v12h-8Z`,
		fill: x > 870 ? "#ffe5a1" : "#163853"
	})), mill ? /* @__PURE__ */ React.createElement("g", null, /* @__PURE__ */ React.createElement("path", {
		fill: "#bd4f33",
		d: "M792 143L854 89L916 143Z"
	}), [
		30,
		120,
		210,
		300
	].map((a) => /* @__PURE__ */ React.createElement("g", {
		key: a,
		transform: `rotate(${a} 854 119)`
	}, /* @__PURE__ */ React.createElement("path", {
		fill: "#133551",
		d: "M851 120V20H877V86H857V120Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#fff3cb",
		d: "M857 25H872V80H857Z"
	}))), /* @__PURE__ */ React.createElement("circle", {
		cx: "854",
		cy: "119",
		r: "10",
		fill: "#ffbe5d"
	})) : /* @__PURE__ */ React.createElement("g", null, /* @__PURE__ */ React.createElement("path", {
		fill: "#e2ecf6",
		d: "M800 143A54 54 0 0 1 908 143Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#6084a0",
		d: "M859 89Q892 104 892 143H909Q906 92 859 89Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#14344c",
		d: "M825 143Q828 94 879 94L896 106Q857 106 855 143Z"
	}), /* @__PURE__ */ React.createElement("g", { transform: "rotate(-34 855 121)" }, /* @__PURE__ */ React.createElement("path", {
		fill: "#eda44c",
		d: "M855 110H948V132H855Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "#17354c",
		d: "M891 107H900V135H891ZM938 101H955V141H938Z"
	})), [
		[765, 50],
		[972, 101],
		[840, 51]
	].map(([x, y]) => /* @__PURE__ */ React.createElement("path", {
		key: x,
		fill: "#fff5b2",
		d: `M${x} ${y}l3 10 9 3-9 3-3 10-3-10-9-3 9-3Z`
	}))));
}
function Coast({ night, title }) {
	const boat = [
		"发言榜",
		"群信息",
		"群成员",
		"入群申请",
		"新的入群申请"
	].includes(title);
	const mill = [
		"自动群管",
		"违禁词",
		"刷屏设置",
		"群管面板"
	].includes(title);
	const station = mill || [
		"潜水榜",
		"未发言成员",
		"入群验证",
		"验证状态",
		"进群验证"
	].includes(title);
	return /* @__PURE__ */ React.createElement("svg", {
		className: "coast",
		viewBox: "0 0 1000 300",
		preserveAspectRatio: "xMaxYMax slice",
		"aria-hidden": "true"
	}, /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("linearGradient", {
		id: "sky",
		x2: "0",
		y2: "1"
	}, /* @__PURE__ */ React.createElement("stop", { stopColor: "var(--mid)" }), /* @__PURE__ */ React.createElement("stop", {
		offset: ".75",
		stopColor: "var(--sky)"
	}), /* @__PURE__ */ React.createElement("stop", {
		offset: "1",
		stopColor: "#ffdda1"
	})), /* @__PURE__ */ React.createElement("linearGradient", { id: "veil" }, /* @__PURE__ */ React.createElement("stop", { stopColor: "var(--deep)" }), /* @__PURE__ */ React.createElement("stop", {
		offset: ".42",
		stopColor: "var(--deep)",
		stopOpacity: ".94"
	}), /* @__PURE__ */ React.createElement("stop", {
		offset: ".78",
		stopColor: "var(--deep)",
		stopOpacity: "0"
	})), /* @__PURE__ */ React.createElement("linearGradient", { id: "ray" }, /* @__PURE__ */ React.createElement("stop", {
		stopColor: "#ffe393",
		stopOpacity: "0"
	}), /* @__PURE__ */ React.createElement("stop", {
		offset: "1",
		stopColor: "#fff6c2",
		stopOpacity: ".85"
	}))), /* @__PURE__ */ React.createElement("path", {
		fill: "url(#sky)",
		d: "M0 0H1000V300H0Z"
	}), [
		95,
		74,
		53
	].map((r, i) => /* @__PURE__ */ React.createElement("circle", {
		key: r,
		cx: "739",
		cy: "149",
		r,
		fill: night ? "#fffbea" : "#fff2be",
		opacity: [
			.12,
			.22,
			1
		][i]
	})), /* @__PURE__ */ React.createElement("g", {
		fill: "#fff9e8",
		opacity: ".53"
	}, /* @__PURE__ */ React.createElement("path", { d: "M880 85q20-9 34-6q17-30 47-18q12-35 60-20v46ZM585 124q23-26 53-17q22-9 41 3l52 12Z" })), /* @__PURE__ */ React.createElement("path", {
		fill: "var(--mid)",
		opacity: ".53",
		d: "M455 215L580 141L632 170L665 167L732 208L796 177L820 184L966 120L1010 124V238H455Z"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "var(--deep)",
		opacity: ".6",
		d: "M470 213L586 180L647 188L705 217H779L896 178L910 182L1000 141V227H470Z"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M0 216H1000V300H0Z",
		fill: "var(--mid)"
	}), [
		0,
		1,
		2,
		3,
		4,
		5,
		6,
		7,
		8,
		9
	].map((i) => /* @__PURE__ */ React.createElement("path", {
		key: i,
		d: `M${682 + i % 3 * 21} ${220 + i * 7}h${105 - i * 6}m-157 4h49m231 -3h36`,
		stroke: "#fff2bb",
		strokeWidth: i % 3 + 1,
		opacity: ".65"
	})), boat ? /* @__PURE__ */ React.createElement(Sail, null) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("g", { fill: "#163853" }, station ? /* @__PURE__ */ React.createElement(Station, { mill }) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("path", {
		d: "M830 85L410 7V157L830 98Z",
		fill: "url(#ray)"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M811 224L829 101H858L880 224Z",
		fill: "#ffedd1"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M847 101H858L880 224H851Z",
		fill: "#a5bcc2"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M824 132H864L868 155H821ZM816 185H873L877 207H813Z",
		fill: "#cb5239"
	}), /* @__PURE__ */ React.createElement("path", { d: "M815 100H872L866 110H821ZM818 79L843 60L869 79ZM841 51H845V66H841ZM824 79H863V101H824Z" }), /* @__PURE__ */ React.createElement("path", {
		d: "M829 82H839V98H829ZM842 82H853V98H842Z",
		fill: "#fff7aa"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M838 114h6v12h-6ZM836 163h7v13h-7ZM878 184H946V223H878Z",
		fill: "#17344a"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M883 186L902 167L919 186V222H883Z",
		fill: "#ffe1ab"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M874 187L901 161H934L956 187H915L901 173L886 187Z",
		fill: "#a7372d"
	})), /* @__PURE__ */ React.createElement("path", { d: "M732 300L793 259L782 248L835 213L903 214L928 198L960 201L1000 174V300Z" }), /* @__PURE__ */ React.createElement("path", {
		d: "M733 300L837 218L878 220L855 240L898 233L846 270L815 267L793 300Z",
		fill: "#396075"
	}), [
		954,
		976,
		995
	].map((x, i) => /* @__PURE__ */ React.createElement("path", {
		key: x,
		transform: `translate(${x} ${151 - i * 24})`,
		d: "M0 0L-13 33H-7L-20 60H20L7 33H13Z"
	})))), /* @__PURE__ */ React.createElement("path", {
		stroke: "#183d53",
		strokeWidth: "4",
		fill: "none",
		d: "M659 79q12 0 19 9q5-12 18-16M709 50q8 1 12 6q5-8 14-10M625 98q9 0 12 6q4-8 12-9"
	}), /* @__PURE__ */ React.createElement("path", {
		fill: "url(#veil)",
		d: "M0 0H1000V300H0Z"
	}));
}
function Harbor({ title, subtitle, children }) {
	const [icon, tone, label] = topics[title] ?? topics.群信息;
	const [deep, mid, sky, pale] = tones[tone];
	return /* @__PURE__ */ React.createElement("div", { style: {
		"--deep": deep,
		"--mid": mid,
		"--sky": sky,
		"--pale": pale
	} }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement(Coast, {
		title,
		night: tone === "night" || tone === "dusk"
	}), /* @__PURE__ */ React.createElement("article", null, /* @__PURE__ */ React.createElement("div", { className: "brand" }, /* @__PURE__ */ React.createElement(Icon, {
		name: icon,
		size: 32
	}), " 群管助手 ", /* @__PURE__ */ React.createElement("i", null), " ", label), /* @__PURE__ */ React.createElement("h1", null, title), /* @__PURE__ */ React.createElement("div", { className: "sub" }, subtitle))), children);
}

export { Harbor, Icon, topics };