import { takeActor } from "../../infrastructure/platform/message.js";
import { logError } from "../../shared/util.js";
import { keyboard } from "./keyboard.js";
import { Format, ResultCode, useEvent, useMedia, useMessage } from "alemonjs";

// src/response/cards/send.ts
const shared = /* @__PURE__ */ new Map();
function clearCardCache() {
	shared.clear();
}
function renderCard(card, platform) {
	const theme = platform === "qq-bot" ? "qq" : "harbor";
	const key = theme + ":" + card.kind;
	if (card.kind !== "help" && card.kind !== "panel") return render(card, theme);
	const cached = shared.get(key);
	if (cached) return cached;
	const task = render(card, theme);
	shared.set(key, task);
	task.then((result) => {
		if (!result && shared.get(key) === task) shared.delete(key);
	});
	return task;
}
async function render(card, theme) {
	let timer;
	try {
		const render = async () => {
			const { renderComponentIsHtmlToBuffer } = await import("jsxp");
			const { default: View } = await import("../../img/views/Card.js");
			const image = await renderComponentIsHtmlToBuffer(View, {
				card,
				theme
			}, { shotium: { viewport: {
				width: 1e3,
				height: 420
			} } });
			return Buffer.isBuffer(image) && image.length ? image : null;
		};
		return await Promise.race([render(), new Promise((resolve) => {
			timer = setTimeout(() => resolve(null), 15e3);
		})]);
	} catch (err) {
		if (err?.code !== "ERR_MODULE_NOT_FOUND") logError("卡片渲染失败，使用文字版", err);
		return null;
	} finally {
		clearTimeout(timer);
	}
}
function rejected(r) {
	return r?.media?.stage === "prepare" || r?.media && "rejectedBeforeDelivery" in r.media && r.media.rejectedBeforeDelivery === true || r?.message === "媒体上传失败";
}
async function sendCard({ card, rows, fallback, buttonText, mention, caption, requireButtons, current }) {
	const [ref] = useEvent();
	const event = ref.current;
	const [message] = useMessage(event);
	const actor = mention ?? takeActor();
	const buttons = keyboard(rows);
	const reply = event.name === "interaction.create" || event.name === "private.interaction.create" ? { eventId: "EventId" in event && typeof event.EventId === "string" && event.EventId || event.MessageId } : event.name?.endsWith("message.create") ? { replyId: event.MessageId } : {};
	const qq = event.Platform === "qq-bot";
	const media = qq ? useMedia(event)[0] : void 0;
	const rules = ((await media?.capabilities().catch(() => null))?.data)?.combinations;
	const markdownKeys = rules?.markdown?.buttonGroup === true && !rules.buttonGroup?.asText;
	const useMarkdown = rules?.image?.buttonGroup === false && markdownKeys;
	if (card?.kind === "verify" && (rules?.buttonGroup?.asText || rules?.image?.buttonGroup === false && !useMarkdown)) return [];
	const send = async (format, withKeys = true, strict = false) => {
		if (current && !current()) return [];
		if (withKeys && rows.length) format.addButtonGroup(buttons);
		return message.send({
			format,
			...reply,
			...strict ? { strategy: "strict" } : {}
		});
	};
	const text = (body = fallback) => {
		if (!actor && event.Platform !== "qq-bot") return send(Format.create().addText(fallback));
		const md = Format.createMarkdown();
		if (actor) md.addMention(actor, { belong: "user" });
		md.addContent((actor ? " " : "") + body);
		return send(Format.create().addMarkdown(md), true, qq);
	};
	if (!card) {
		if (qq && rules && !markdownKeys) return send(Format.create().addText(fallback), false);
		const result = await text(qq && markdownKeys && buttonText ? buttonText : fallback);
		if (qq && result?.length === 1 && rejected(result[0]) && result[0].code !== ResultCode.Ok) return send(Format.create().addText(fallback), false);
		return result;
	}
	const image = await renderCard(card, event.Platform);
	if (!image) return text();
	const picture = () => {
		const format = Format.create().addImage(image);
		if (actor) format.addMention(actor, { belong: "user" });
		if (caption) format.addText(caption);
		return format;
	};
	const markdownPicture = () => {
		if (!media) return picture();
		const md = Format.createMarkdown();
		if (actor) md.addMention(actor, { belong: "user" });
		const size = cardSize(image);
		md.addImage(media.create({ data: image.toString("base64") }), size);
		if (caption) md.addContent("\n" + caption);
		return Format.create().addMarkdown(md);
	};
	const first = await send(useMarkdown ? markdownPicture() : picture(), true, qq);
	if (event.Platform !== "qq-bot" || first?.length !== 1 || first[0].code === ResultCode.Ok || !rejected(first[0])) return first;
	const reason = first[0].media?.reason;
	if (!useMarkdown && markdownKeys && reason === "MESSAGE_COMBINATION_UNSUPPORTED") {
		const retry = await send(markdownPicture(), true, true);
		if (retry?.length !== 1 || retry[0].code === ResultCode.Ok || !rejected(retry[0])) return retry;
		return text();
	}
	if (!useMarkdown && !requireButtons && [
		"MESSAGE_COMBINATION_UNSUPPORTED",
		"MEDIA_QUOTA_EXCEEDED",
		"MEDIA_USAGE_UNSUPPORTED"
	].includes(reason ?? "")) {
		const commands = rows.flat().filter((b) => b.type === "command").map((b) => b.data);
		if (commands.length === rows.flat().length) {
			const retry = await send(picture().addText("\n" + commands.join("\n")), false);
			if (retry?.length !== 1 || retry[0].code === ResultCode.Ok || !rejected(retry[0])) return retry;
		}
	}
	return text();
}
function sendList(title, subtitle, lines, rows) {
	return sendCard({
		card: {
			kind: "list",
			title,
			subtitle,
			lines
		},
		rows,
		fallback: [title, ...lines].join("\n")
	});
}
function cardSize(image) {
	if (image.length < 24) return;
	if (image.toString("ascii", 1, 4) === "PNG") return {
		width: image.readUInt32BE(16),
		height: image.readUInt32BE(20)
	};
	if (image.toString("ascii", 0, 4) !== "RIFF" || image.toString("ascii", 8, 12) !== "WEBP") return;
	const chunk = image.toString("ascii", 12, 16);
	if (chunk === "VP8L" && image.length >= 25) {
		const bits = image.readUInt32LE(21);
		return {
			width: (bits & 16383) + 1,
			height: (bits >>> 14 & 16383) + 1
		};
	}
	if (image.length < 30) return;
	if (chunk === "VP8X") return {
		width: image.readUIntLE(24, 3) + 1,
		height: image.readUIntLE(27, 3) + 1
	};
	if (chunk === "VP8 ") return {
		width: image.readUInt16LE(26) & 16383,
		height: image.readUInt16LE(28) & 16383
	};
}

export { clearCardCache, renderCard, sendCard, sendList };