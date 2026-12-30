import type { Report } from '@src/img/views/Card';
import type { Rows } from './keyboard';
import { sendCard } from './send';
import { lookupAvatar, lookupName } from '@src/infrastructure/storage/nickname';
import { guildId } from '@src/services/context';
export function report(data: Omit<Report, 'kind'>, rows: Rows, caption?: string) {
  const stats = data.counts?.map(([label, n]) => label + ' ' + n).join(' · ');
  return sendCard({
    card: { kind: 'report', ...data },
    rows,
    caption,
    fallback: [data.title, data.subtitle, data.name, stats, ...data.lines, caption].filter(Boolean).join('\n')
  });
}
export function profile(uid: string, name: string, role: string, extra: string[], rows: Rows, self = false, avatar?: string) {
  const roles: Record<string, string> = { owner: '群主', admin: '管理员', member: '成员' };
  return report(
    {
      title: self ? '我的标识' : '成员身份',
      subtitle: 'OpenID 见消息正文，可直接复制',
      name: [name, lookupName(guildId(), uid)].find(label => label && label !== uid) || '未知昵称',
      avatar: avatar || lookupAvatar(guildId(), uid),
      lines: [role && '群内角色：' + (roles[role] || role), ...extra].filter(Boolean)
    },
    rows,
    uid
  );
}
