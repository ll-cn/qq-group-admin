import { Format, ResultCode, useMessage, useEvent, useMedia } from 'alemonjs';
import { takeActor } from '@src/infrastructure/platform/message';
import { logError } from '@src/shared/util';
import { keyboard, type Rows } from './keyboard';
import type { Card } from '@src/img/views/Card';

// 仅共享没有群、账号或会话数据的静态模板，首次并发请求复用同一渲染任务。
const shared = new Map<string, Promise<Buffer | null>>();
export function clearCardCache() {
  shared.clear();
}
export function renderCard(card: Card, platform?: string) {
  const theme = platform === 'qq-bot' ? 'qq' : 'harbor';
  const key = theme + ':' + card.kind;
  if (card.kind !== 'help' && card.kind !== 'panel') return render(card, theme);
  const cached = shared.get(key);
  if (cached) return cached;
  const task = render(card, theme);
  shared.set(key, task);
  void task.then(result => {
    if (!result && shared.get(key) === task) shared.delete(key);
  });
  return task;
}
async function render(card: Card, theme: 'qq' | 'harbor'): Promise<Buffer | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const render = async () => {
      const { renderComponentIsHtmlToBuffer } = await import('jsxp');
      const { default: View } = await import('@src/img/views/Card');
      const image = await renderComponentIsHtmlToBuffer(
        View,
        { card, theme },
        { shotium: { viewport: { width: 1000, height: 420 } } }
      );
      return Buffer.isBuffer(image) && image.length ? image : null;
    };
    return await Promise.race([
      render(),
      new Promise<null>(resolve => {
        timer = setTimeout(() => resolve(null), 15000);
      })
    ]);
  } catch (err) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND') logError('卡片渲染失败，使用文字版', err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type Options = {
  card?: Card;
  rows: Rows;
  fallback: string;
  buttonText?: string;
  mention?: string;
  caption?: string;
  // 必须保留按钮的验证题和审批操作不能降级成不可点击的图片。
  requireButtons?: boolean;
  current?: () => boolean;
};
type Receipt = Awaited<ReturnType<ReturnType<typeof useMessage>[0]['send']>>[number];
function rejected(r: Receipt) {
  return (
    r?.media?.stage === 'prepare' ||
    (r?.media && 'rejectedBeforeDelivery' in r.media && r.media.rejectedBeforeDelivery === true) ||
    r?.message === '媒体上传失败'
  );
}

export async function sendCard({ card, rows, fallback, buttonText, mention, caption, requireButtons, current }: Options) {
  const [ref] = useEvent();
  const event = ref.current;
  const [message] = useMessage(event);
  const actor = mention ?? takeActor();
  const buttons = keyboard(rows);
  // 群申请的 MessageId 是适配器合成值。交互使用 event_id，只有聊天消息使用 msg_id。
  const reply =
    event.name === 'interaction.create' || event.name === 'private.interaction.create'
      ? { eventId: ('EventId' in event && typeof event.EventId === 'string' && event.EventId) || event.MessageId }
      : event.name?.endsWith('message.create')
        ? { replyId: event.MessageId }
        : {};
  const qq = event.Platform === 'qq-bot';
  const media = qq ? useMedia(event)[0] : undefined;
  const caps = (await media?.capabilities().catch(() => null))?.data;
  const rules = caps?.combinations;
  const markdownKeys = rules?.markdown?.buttonGroup === true && !rules.buttonGroup?.asText;
  const useMarkdown = rules?.image?.buttonGroup === false && markdownKeys;
  // 不给无法点击的验证题启动超时踢人流程。
  if (card?.kind === 'verify' && (rules?.buttonGroup?.asText || (rules?.image?.buttonGroup === false && !useMarkdown))) return [];
  const send = async (format: Format, withKeys = true, strict = false) => {
    if (current && !current()) return [];
    if (withKeys && rows.length) format.addButtonGroup(buttons);
    return message.send({ format, ...reply, ...(strict ? { strategy: 'strict' as const } : {}) });
  };
  const text = (body = fallback) => {
    if (!actor && event.Platform !== 'qq-bot') return send(Format.create().addText(fallback));
    const md = Format.createMarkdown();
    if (actor) md.addMention(actor, { belong: 'user' });
    md.addContent((actor ? ' ' : '') + body);
    return send(Format.create().addMarkdown(md), true, qq);
  };
  if (!card) {
    if (qq && rules && !markdownKeys) return send(Format.create().addText(fallback), false);
    const result = await text(qq && markdownKeys && buttonText ? buttonText : fallback);
    if (qq && result?.length === 1 && rejected(result[0]) && result[0].code !== ResultCode.Ok)
      return send(Format.create().addText(fallback), false);
    return result;
  }
  const image = await renderCard(card, event.Platform);
  if (!image) return text();
  const picture = () => {
    const format = Format.create().addImage(image);
    if (actor) format.addMention(actor, { belong: 'user' });
    if (caption) format.addText(caption);
    return format;
  };
  // 显式构造同一条 Markdown，保留原图比例，素材配额耗尽时禁止框架拆发。
  const markdownPicture = () => {
    if (!media) return picture();
    const md = Format.createMarkdown();
    if (actor) md.addMention(actor, { belong: 'user' });
    const size = cardSize(image);
    md.addImage(media.create({ data: image.toString('base64') }), size);
    if (caption) md.addContent('\n' + caption);
    return Format.create().addMarkdown(md);
  };
  const first = await send(useMarkdown ? markdownPicture() : picture(), true, qq);
  if (event.Platform !== 'qq-bot' || first?.length !== 1 || first[0].code === ResultCode.Ok || !rejected(first[0])) return first;
  // 仅在适配器明确告知尚未投递时重试。超时、部分成功和未知回执不补发。
  const reason = first[0].media?.reason;
  if (!useMarkdown && markdownKeys && reason === 'MESSAGE_COMBINATION_UNSUPPORTED') {
    const retry = await send(markdownPicture(), true, true);
    if (retry?.length !== 1 || retry[0].code === ResultCode.Ok || !rejected(retry[0])) return retry;
    return text();
  }
  if (
    !useMarkdown &&
    !requireButtons &&
    ['MESSAGE_COMBINATION_UNSUPPORTED', 'MEDIA_QUOTA_EXCEEDED', 'MEDIA_USAGE_UNSUPPORTED'].includes(reason ?? '')
  ) {
    const commands = rows
      .flat()
      .filter(b => b.type === 'command')
      .map(b => b.data);
    if (commands.length === rows.flat().length) {
      const retry = await send(picture().addText('\n' + commands.join('\n')), false);
      if (retry?.length !== 1 || retry[0].code === ResultCode.Ok || !rejected(retry[0])) return retry;
    }
  }
  return text();
}
export function sendList(title: string, subtitle: string, lines: string[], rows: Rows) {
  return sendCard({ card: { kind: 'list', title, subtitle, lines }, rows, fallback: [title, ...lines].join('\n') });
}

// QQ Markdown 需要实际像素尺寸。WebP 的三种数据块使用不同的尺寸编码。
function cardSize(image: Buffer) {
  if (image.length < 24) return;
  if (image.toString('ascii', 1, 4) === 'PNG') return { width: image.readUInt32BE(16), height: image.readUInt32BE(20) };
  if (image.toString('ascii', 0, 4) !== 'RIFF' || image.toString('ascii', 8, 12) !== 'WEBP') return;
  const chunk = image.toString('ascii', 12, 16);
  if (chunk === 'VP8L' && image.length >= 25) {
    const bits = image.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (image.length < 30) return;
  if (chunk === 'VP8X') return { width: image.readUIntLE(24, 3) + 1, height: image.readUIntLE(27, 3) + 1 };
  if (chunk === 'VP8 ') return { width: image.readUInt16LE(26) & 0x3fff, height: image.readUInt16LE(28) & 0x3fff };
}
