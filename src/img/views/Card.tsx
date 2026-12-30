import React from 'react';
import { Harbor, Icon, topics } from './Harbor';
import { QQ, QQBadge, QQIcon, qqStyles } from '../qq/QQ';
import { css } from './style';
import { VERSION } from '@src/shared/version';

export type RankRow = { name: string; avatar?: string; count: number; percent: string; last: string; barPercent: number };
export type Report = {
  kind: 'report';
  title: string;
  subtitle: string;
  name: string;
  avatar?: string;
  lines: string[];
  counts?: [string, number][];
  accent?: 'orange' | 'green' | 'red' | 'blue';
};
export type Card =
  | Report
  | { kind: 'help' | 'panel' }
  | { kind: 'rank'; title: string; subtitle: string; rows: RankRow[]; total: number }
  | { kind: 'verify'; title: string; subtitle: string; prompt: string; targets: string[] }
  | { kind: 'list'; title: string; subtitle: string; lines: string[]; words?: string[] }
  | { kind: 'applications'; title: string; subtitle: string; entries: { name: string; source: string; detail: string; risk?: string }[] };
type Data<K> = Extract<Card, { kind: K }>;
const guide = [
  ['群信息', '/群信息', '/群管面板'],
  ['群成员', '/群成员', '/群管查昵称 @成员'],
  ['禁言状态', '/群管禁言 @成员 10m', '/群管解禁 @成员'],
  ['入群申请', '/入群申请', '/群管同意 2　/群管拒绝 2'],
  ['验证状态', '/群管验证状态', '/进群验证'],
  ['自动群管', '/群管开关', '/群管违禁词\n/群管刷屏设置'],
  ['潜水榜', '/群管潜水榜 7', '/查看30天未发言的人'],
  ['黑名单', '/群管黑名单', '/群管解除拉黑 openid']
];
const panel = [
  ['禁言状态', '全员设置与禁言剩余时间'],
  ['群成员', '查看成员编号与身份'],
  ['群信息', '人数、权限和管理统计'],
  ['群管帮助', '查看指令和用法'],
  ['入群申请', '通过或拒绝入群申请'],
  ['验证状态', '查看验证规则和进度'],
  ['自动群管', '违禁词与刷屏规则']
];
function Badge({ title }: { title: string }) {
  const [icon, tone] = topics[title] ?? (title === '完整指令' ? topics.群管帮助 : topics.群信息);
  return (
    <span className={'badge ' + tone}>
      <Icon name={icon} />
    </span>
  );
}
const QQTheme = React.createContext(false);
const detailIcons = { warn: 'error-triangle', ban: 'user-blocked', time: 'time' } as const;
function DetailIcon({ name, size }: { name: keyof typeof detailIcons; size?: number }) {
  return React.useContext(QQTheme) ? <QQIcon name={detailIcons[name]} size={size} /> : <Icon name={name} size={size} />;
}
function Guide({ admin }: { admin: boolean }) {
  const EntryIcon = React.useContext(QQTheme) ? QQBadge : Badge;
  return (
    <>
      {!admin && (
        <>
          <h2>常用查询</h2>
          <div className="tiles">
            {[
              ['发言榜', '/群管发言榜 7'],
              ['完整指令', '/群管帮助 文字'],
              ['我的标识', '/群管我的openid']
            ].map(([name, cmd]) => (
              <section key={name}>
                <EntryIcon title={name} />
                <b>{name}</b>
                <small>{cmd}</small>
              </section>
            ))}
          </div>
        </>
      )}
      <h2>
        {admin ? '管理工具' : '管理指令'}
        <small>群主与管理员</small>
      </h2>
      <section className="grid">
        {(admin ? panel : guide).map(([title, a, b]) => (
          <div className="tool" key={title}>
            <EntryIcon title={title} />
            <div>
              <b>{title}</b>
              <small>
                {a}
                {b && (
                  <>
                    <br />
                    {b}
                  </>
                )}
              </small>
            </div>
          </div>
        ))}
      </section>
      {admin ? (
        <div className="alert">
          <DetailIcon name="warn" />
          <div>
            <b>全员禁言　/　全员解禁</b>
            <div>点击下方对应按钮后立即生效，请先确认当前群聊。</div>
          </div>
        </div>
      ) : (
        <div className="tip">
          发 /群管 打开帮助，点「文字版」查看全部指令和清理步骤。
          <br />
          指定成员可用 openid 或「#序号」。机器人收到提及时也可用 @。
        </div>
      )}
    </>
  );
}
function Ranking({ rows }: Data<'rank'>) {
  const face = (r: RankRow) => (
    <div className="avatar">
      {Array.from(r.name)[0]}
      {r.avatar && /^https?:\/\//i.test(r.avatar) && <img alt="" src={r.avatar} />}
    </div>
  );
  return (
    <>
      <div className="podium">
        {rows.slice(0, 3).map((r, i) => (
          <section key={i}>
            <strong>NO. {i + 1}</strong>
            {face(r)}
            <b>{r.name}</b>
            <div className="count">
              {r.count.toLocaleString('en-US')} <small>次</small>
            </div>
            <small>
              {r.percent}　·　{r.last}
            </small>
          </section>
        ))}
      </div>
      {rows.length > 3 && (
        <section>
          {rows.slice(3).map((r, i) => (
            <div className="row" key={i}>
              <strong>{i + 4}</strong>
              {face(r)}
              <div className="grow">
                <b>{r.name}</b>
                <small>{r.last}</small>
                <div className="track">
                  <div style={{ width: r.barPercent + '%' }} />
                </div>
              </div>
              <div className="score">
                <b>{r.count.toLocaleString('en-US')}</b>
                <small>{r.percent}</small>
              </div>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
function List({ title, lines, words }: Data<'list'>) {
  const roster = title === '群成员';
  const rules = title === '进群验证' || title === '验证状态';
  const data = lines.filter(Boolean).flatMap(line => (rules && !line.startsWith('· ') ? line.split(/[\n｜]/).filter(Boolean) : [line]));
  if (title === '违禁词')
    return (
      <>
        <section className="words">
          {(words?.length ? words : (data[0] ?? '').split('、')).map((word, i) => (
            <em key={i}>{word}</em>
          ))}
        </section>
        {data.length > 1 && <div className="tip">{data.slice(1).join('\n')}</div>}
      </>
    );
  return (
    <>
      {title === '清理预览' && (
        <div className="alert">
          <DetailIcon name="warn" />5 分钟内有效，执行前将重新核对成员身份和发言记录。
        </div>
      )}
      <section className={roster ? 'grid roster' : title === '群信息' ? 'overview' : ''}>
        {data.map((line, i) => {
          const entry = /^(\d+)\. (.*)$/s.exec(line);
          if (entry) {
            const [, id, name] = entry;
            return (
              <div className="row" key={i}>
                <strong>{id.padStart(2, '0')}</strong>
                <div className="grow">
                  {title === '潜水榜' ? (
                    <>
                      <b>{name.split('   ·   ')[0]}</b>
                      <small>{name.split('   ·   ').slice(1).join(' · ')}</small>
                    </>
                  ) : (
                    name
                  )}
                </div>
              </div>
            );
          }
          const pair = !line.startsWith('· ') && /^([^：\n]{1,12})：(.+)$/s.exec(line);
          const timer = (title === '禁言状态' || title === '验证状态') && /^· (.+) 剩 (.+)$/s.exec(line);
          if (timer)
            return (
              <div className="row timer" key={i}>
                <DetailIcon name="time" size={32} />
                <div className="grow">{timer[1]}</div>
                <em>剩 {timer[2]}</em>
              </div>
            );
          if (pair) {
            const [, label, value] = pair;
            return (
              <div key={i} className={value.length > 18 || label === '测试' ? 'row field stacked' : 'row field'}>
                <strong>{label}</strong>
                {['开', '关', '是', '否', '禁言中', '未开启'].includes(value) ? (
                  <em className={['关', '否', '未开启'].includes(value) ? 'off' : ''}>●　{value}</em>
                ) : (
                  <span>{value}</span>
                )}
              </div>
            );
          }
          return (
            <div key={i} className={'row wide ' + (/\/[\u4e00-\u9fff]/.test(line) ? 'hint' : '')}>
              {title === '黑名单' && line.startsWith('· ') ? (
                <DetailIcon name="ban" size={30} />
              ) : title === '刷屏设置' ? (
                <DetailIcon name="time" size={32} />
              ) : null}
              {title === '黑名单' ? line.replace(/^· /, '') : line}
            </div>
          );
        })}
      </section>
    </>
  );
}
function ReportView({ card }: { card: Report }) {
  const { name, avatar, lines, counts, accent = 'blue' } = card;
  const BadgeIcon = React.useContext(QQTheme) ? QQBadge : Badge;
  return (
    <section className={'report ' + accent}>
      <div className="row subject">
        {avatar || card.title === '成员身份' || card.title === '我的标识' ? (
          <div className="avatar">
            {Array.from(name)[0]}
            {avatar && /^https?:\/\//i.test(avatar) && <img src={avatar} alt="" />}
          </div>
        ) : (
          <BadgeIcon title={card.title} />
        )}
        <b className="grow">{name}</b>
      </div>
      {counts?.length > 0 && (
        <div className="counts">
          {counts.map(([label, value]) => (
            <div key={label}>
              <b>{value}</b>
              <small>{label}</small>
            </div>
          ))}
        </div>
      )}
      {lines.map((line, i) => {
        const at = line.indexOf('：');
        return at > 0 && at <= 9 ? (
          <div className="row field" key={i}>
            <strong>{line.slice(0, at)}</strong>
            <span className="grow">{line.slice(at + 1)}</span>
          </div>
        ) : (
          <div key={i} className="row wide">
            {line}
          </div>
        );
      })}
    </section>
  );
}
function Board({ card }: { card: Card }) {
  switch (card.kind) {
    case 'help':
    case 'panel':
      return <Guide admin={card.kind === 'panel'} />;
    case 'list':
      return <List {...card} />;
    case 'report':
      return <ReportView card={card} />;
    case 'rank':
      return <Ranking {...card} />;
    case 'applications':
      return (
        <>
          <section>
            {card.entries.map((e, i) => (
              <div className="row apply" key={i}>
                <strong>{String(i + 1).padStart(2, '0')}</strong>
                <div className="grow">
                  <b>{e.name}</b>
                  <small>{e.detail}</small>
                  {e.risk && <small className="risk">风险提示：{e.risk}</small>}
                </div>
                <em>{e.source}</em>
              </div>
            ))}
          </section>
          {card.entries.length > 5 && (
            <div className="tip">
              按钮对应前 5 人。其余申请请按序号处理。
              <br />
              /群管同意 序号　/群管拒绝 序号 [理由]
            </div>
          )}
        </>
      );
    case 'verify':
      return (
        <section className="challenge">
          <div>{card.prompt}</div>
          <div className="targets">
            {card.targets.map((t, i) => (
              <b key={i}>{t}</b>
            ))}
          </div>
          <small>请使用消息下方的按钮作答</small>
        </section>
      );
  }
}
export default function View({ card, theme = 'harbor' }: { card: Card; theme?: 'qq' | 'harbor' }) {
  const qq = theme === 'qq';
  const Frame = qq ? QQ : Harbor;
  const title = 'title' in card ? card.title : card.kind === 'help' ? '群管帮助' : '群管面板';
  const subtitle =
    'subtitle' in card ? card.subtitle : card.kind === 'help' ? '发送指令或点击消息下方的快捷按钮' : '点击消息下方的按钮管理当前群聊';
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <style>{qq ? css + qqStyles : css}</style>
      </head>
      <body>
        <Frame title={title} subtitle={subtitle}>
          <main>
            <QQTheme.Provider value={qq}>
              <Board card={card} />
            </QQTheme.Provider>
          </main>
          <footer>
            <span>
              {qq ? <QQIcon name="logo-qq" size={27} /> : <Icon name="check" size={27} />}
              {card.kind === 'rank'
                ? '按最近发言时间筛选，次数为累计值'
                : card.kind === 'verify'
                  ? '仅限本人作答'
                  : qq
                    ? 'QQ 群管理助手'
                    : '群管理助手'}
            </span>
            <span>v{VERSION}</span>
          </footer>
        </Frame>
      </body>
    </html>
  );
}
