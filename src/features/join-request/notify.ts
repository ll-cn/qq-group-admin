import { sendCard } from '@src/response/cards/send';
import { reply } from '@src/infrastructure/platform/message';
import { getGroup } from '@src/infrastructure/storage/groups';
import { rememberName } from '@src/infrastructure/storage/nickname';
import { pass } from '@src/shared/middleware';
import { logError } from '@src/shared/util';
/** 按模板渲染通知：某一行用到的变量全为空，就整行不显示 */
export function renderTemplate(template, vars) {
  const list = Array.isArray(template) ? template : typeof template === 'string' ? template.split(/\r?\n/) : [];
  const lines = [];
  for (const item of list) {
    const line = String(item ?? '');
    if (!line.trim()) {
      lines.push('');
      continue;
    }
    const keys = [...line.matchAll(/\{(\w+)\}/g)].map(match => match[1]);
    if (keys.length && keys.every(key => !vars[key])) continue;
    lines.push(line.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? ''));
  }
  return lines.join('\n').trim();
}

/** 入群申请通知：机器人是群管理员时官方才会推这个事件 */
export async function onJoinRequest(event, next) {
  try {
    const raw = event?.value ?? {};
    const guildId = event?.GuildId ?? raw.group_openid ?? '';
    if (!guildId || !raw.join_request_id) return pass(next);
    rememberName(guildId, raw.member_openid, raw.username);
    const group = getGroup(guildId);
    if (!group.joinRequest?.notify) return pass(next);

    const name = raw.username || String(raw.member_openid ?? '').slice(0, 8) || '未知';
    const openid = String(raw.member_openid ?? '');
    const verify = raw.verify_info?.verify_message;
    const questions = Array.isArray(raw.verify_info?.review_qa_list) ? raw.verify_info.review_qa_list : [];
    const inviter = raw.invited_by ? String(raw.invited_by).slice(0, 8) : '';

    const vars = {
      name,
      openid,
      openid8: openid.slice(0, 8),
      verify: verify ?? '',
      qa: questions
        .slice(0, 3)
        .map(item => `问题：${item.question ?? ''}\n答案：${item.answer ?? ''}`)
        .join('\n'),
      source: raw.apply_source === 'invited' ? `被邀请${inviter ? `（邀请人 ${inviter}…）` : ''}` : '主动申请',
      risk: raw.risk_tips ?? '',
      bot: raw.bot ? '注意：这是机器人账号' : ''
    };

    const text = renderTemplate(group.joinRequest?.template, vars);

    if (group.joinRequest.buttons && openid) {
      await sendCard({
        card: { kind: 'list', title: '新的入群申请', subtitle: '请核对申请信息后再操作', lines: text.replace(/\*\*/g, '').split('\n') },
        fallback: text,
        requireButtons: true,
        rows: [
          [
            { title: '通过', data: `join_ok:${raw.join_request_id}:${raw.member_openid}`, permission: { type: 1 } },
            { title: '拒绝', data: `join_no:${raw.join_request_id}:${raw.member_openid}`, permission: { type: 1 } }
          ]
        ]
      });
    } else {
      await reply(`${text}\n处理：/群管同意 序号 ｜ /群管拒绝 序号（先发 /入群申请）`);
    }
    return pass(next);
  } catch (err) {
    logError('入群申请通知失败', err);
    return pass(next);
  }
}
