# 官方群管（qq-group-admin）

QQ 官方机器人的群管插件，基于 QQ 机器人开放平台 v2 群接口，跑在 alemonjs 框架上。

禁言、解禁、全员禁言、踢人、拉黑、黑名单、成员列表、群信息、入群申请、进群验证、入群欢迎、退群通知、自动群管、发言榜。

## 一、官方限制

- 机器人必须是群管理员，否则禁言 / 踢人 / 入群审批全部被官方接口拒绝
- 只能处置普通成员；群主、管理员、机器人本身动不了
- 撤回只能撤机器人自己的消息
- 禁言最长 30 天、单次最多 10 人
- 群成员列表需要白名单权限（报 11253 就是没批），没权限时只能用 openid 指定对象
- 默认只推「@机器人」的消息；要收到全部消息需在群设置里给机器人开「获取群内全部消息」

## 二、安装

发布包已包含 `lib/` 和 `dist/`。如果使用 Git 源码，先在插件目录准备构建产物。开发与回归使用 Node.js 22.15+ 和 Yarn Classic。

```bash
yarn install --frozen-lockfile
yarn build
```

源码更新后请重新构建，再重载插件。直接使用发布包可以跳过构建。插件从宿主获取 ALemonJS。React、JSXP 已列入运行依赖。主机需要有 JSXP 可用的 Chromium 浏览器，渲染失败时会改发文字并保留原生按钮。

```bash
# 假设机器人根目录是 alemon（有 alemon.config.yaml 的那层）
cd alemon
# 把 qq-group-admin 整个目录放到 packages/ 下
npm i ./packages/qq-group-admin
```

在 `alemon.config.yaml` 的 `apps` 里加一行（**不要用 `alemonc add apps`，会清空 apps**）：

```yaml
apps:
  qq-group-admin: true
```

放哪个位置都行。本插件用中间件注册（`middlewareRouter`），不受 apps 加载顺序影响。

重启机器人。启动日志里出现 `[官方群管] v1.13.x 已加载` 就是好了。

首次启动会自动生成 `config/config.yaml`；`config/config.yaml` 不随包分发、也不进 git，用 git 更新插件不会因为你改过配置而冲突。

```
config/
├── default_config/
│   └── config.yaml   ← 随包分发的默认模板
└── config.yaml       ← 你的运行配置（面板保存写这里）
```

## 三、指令

推荐使用 `/`，例如 `/群管帮助`。兼容 `#`、`＃`、`!`、`！`、全角 `／` 和无前缀的新指令。数字、@ 和成员序号可紧跟指令，中文参数用空格分隔，例如 `/群管同意2`。成员序号仍用 `#`，例如 `/群管禁言 #3 2d`。

通用操作使用「群管」前缀。默认兼容 `/禁言`、`#同意2` 等旧指令，忽略没有符号的旧词（如「同意」「撤回」「确认清理」）。多插件环境若仍有冲突，可将 `command.legacyAliases` 设为 `false`，关闭所有旧指令别名。仅在启用旧别名时，`command.allowBareLegacy: true` 才会恢复无符号旧指令。历史按钮回调继续按原权限校验。

`/群管帮助`（简写 `/群管`）默认发送帮助图和同条消息中的原生按钮。`/群管帮助 文字` 直接发纯文本。

### 禁言

```
/群管禁言 @他 10m          禁言 10 分钟
/群管禁言 张三 1h           按昵称（需要群成员列表权限）
/群管禁言 #3 2d             按群成员列表里的第 3 位
/群管禁言 EC58D8... 600     直接给 openid
/群管解禁 张三              解除禁言
/群管禁言状态               当前被禁言的人 + 全员禁言状态
/群管全员禁言               开启全员禁言
/群管解除全员禁言           关闭全员禁言
```

时长写法：`600`（秒）、`600s`、`10m`、`1h`、`2d`、`10分钟`、`1天`，不写就用配置里的默认值。

### 成员

```
/群管踢人 张三              移出群
/群管拉黑 张三              移出并拉黑
/群管解除拉黑 张三          解除拉黑
/群管黑名单                 黑名单列表
/群成员                 成员编号
/群成员 openid          带上完整 openid（排查问题用）
/群管刷新成员               清空成员缓存
```

### 其他

```
/群信息                 群名、人数、我的身份、全员禁言状态、自动群管状态、累计处置数
/群管撤回                   撤回我自己上一条消息
/群管面板               按钮面板，点一下直接执行
/入群申请               待审批列表（机器人需是群管理员）
/群管同意 2 ｜ /群管拒绝 2 理由   按列表序号审批（/群管通过 2 同样可用）
/群管自动审批               查看/开关本群的自动审批策略
/群管发言榜 7               最近 7 天发言次数排行（天数可改）
/群管潜水榜 7               有发言记录但 7 天没说话的人
/群管查昵称 @某人           按 @ 或 openid 查昵称
/群管我的openid             查自己的 openid
```

### 未发言成员清理

- `/查看从未发言的人`、`/查看7天未发言的人` 查看名单。
- `/清理从未发言的人`、`/清理7天未发言的人` 生成预览。仅清理统计启动后加入的成员。
- 五分钟内发送预览里的确认指令（如 `/群管确认清理30天未发言的人`），或发 `/群管取消清理`。确认前会重新核对入群时间、身份和发言记录，名单不再符合条件或成员列表不可用时跳过处置。

### 发言榜 / 潜水榜

数据来自 `data/speak.json`，只统计机器人收到过消息的人：

- `/群管发言榜 [天数]`：最近 N 天发过言的人按累计次数排序，默认渲染成图片，失败退回表格
- `/群管潜水榜 [天数]`：有发言记录但最近 N 天没说话的人
- 「累计次数」是自统计起点累计的，窗口只决定最近有没有出现

### 入群申请

机器人是群管理员时，官方会推 `GROUP_JOIN_REQUEST`，插件往群里发一条带「通过 / 拒绝」按钮的通知。

- 按钮 `data` 直接带 `join_request_id` 和申请人 openid，点一下就走审批接口
- `/入群申请` 用图片卡片列出待审批的人，带「通过 N / 拒绝 N」按钮（超过 5 人时按钮只覆盖前 5 位，其余用指令）
- 入群申请按最近一次列表的序号处理，审批完成后其他人的序号保持不变。入群申请通知和列表**不做撤回**（审批后也不撤），唯一会撤消息的是 `/群管撤回` 指令
- 谁能点「通过 / 拒绝」：审批按钮声明 `permission: { type: 1 }`，非群管理员点击时 QQ 客户端直接提示「无权限操作」；插件再按 `joinRequest.approval` 兜底校验
  - `admin`（默认）：群主 + 群管理员 + 机器人主人
  - `owner`：只有群主 + 机器人主人
- 按钮点击的回执会 @ 操作者；用聊天指令操作则保持纯文本

#### 自定义通知文案

`config/config.yaml` 里的 `joinRequest.template`，一行一项：

```yaml
joinRequest:
  notify: true
  buttons: true
  approval: admin          # 谁能审批：admin / owner
  template:
    - "**有新成员申请加群**"
    - ""
    - "昵称：{name}"
    - "验证消息：{verify}"
    - "{qa}"
    - "来源：{source}"
    - "风险：{risk}"
    - "{bot}"
```

可用变量：`{name}` 昵称、`{verify}` 验证消息、`{qa}` 问答、`{source}` 来源、`{risk}` 风险、`{bot}` 机器人标记。

- 一行里用到的变量全为空时，这一行不显示
- 空字符串行保留成空行
- 以 `*` 开头的行必须加引号，否则 YAML 解析失败

### 进群验证

新人入群后要在限定时间内点出指定字符，否则移出群聊。**默认关闭**。

三种开启方式，可以叠加：

| 方式 | 作用范围 | 指令 / 位置 |
| --- | --- | --- |
| 全局默认 | 所有没单独设置过的群 | 面板「进群验证」卡片，或 config 里 `verify.enabled` |
| 强制开启名单 | `openGroups` 里列出的群，无视全局开关 | config 的 `verify.openGroups`、面板同名输入框 |
| 单群开关 | 一个群 | 群里发 `/群管开启验证` / `/群管关闭验证` |

已有群文件里的单群开关优先。未保存单群开关时，`openGroups` 名单内的群开启验证，其余群跟随全局。

流程：

1. 收到 `member.add`，按 `verify.delaySeconds`（默认 3 秒）延迟发送
2. 发送字符网格按钮。按钮发送失败时取消本次验证，避免无法作答的成员被超时移出。
3. 该成员点击按钮作答：点齐所有目标字符 → 通过；点错 → 扣一次机会；次数用尽 → 移出群聊
4. 超时 → 移出群聊；`remindSeconds > 0` 时在最后一段先提醒一次

命令：

| 指令 | 说明 |
| --- | --- |
| `/进群验证` | 查看开关与参数；`/进群验证 开` / `关` 切换本群 |
| `/群管开启验证` / `/群管关闭验证` | 一键开关本群 |
| `/群管验证状态` | 正在验证的成员、剩余时间与剩余机会 |
| `/群管重新验证 @他` | 对指定成员重新发起验证 |
| `/群管绕过验证 @他` | 直接放行，结束该成员的验证 |

配置项（面板里都能改）：

```yaml
verify:
  enabled: false            # 全局默认
  openGroups: []            # 强制开启的群，一行一个群 openid
  times: 5                  # 最多点错几次
  timeout: 300              # 超时秒数
  remindSeconds: 60         # 最后多少秒提醒一次，0 = 不提醒
  choiceCount: 9            # 按钮数量 4~12，一行 3 个
  choiceTargets: 2          # 需要点出几个字符 1~3
  choiceSets:               # 字符池：lower/upper/digit/cn，每道题只取一种
    - lower
    - upper
    - digit
    - cn
  delaySeconds: 3           # 收到进群事件后延迟多久发验证
  muteDuring: false         # 可选临时禁言，状态不可查或已有禁言时跳过
  blockAdmins: true         # 群主/管理员进群跳过验证
```

文案变量：`{time}` 超时秒数、`{left}` 剩余秒数、`{answer}` 要点的字符、`{title}` 完整题目、`{user}` 昵称、`{group}` 群标识，共 5 段：`choicePrompt` / `successText` / `timeoutText` / `failKickText` / `remindText`。

限制：待验证状态只放内存，重启后不续计时；移出依赖批量移除成员接口，仍是内邀状态可能报 11253。

### 入群欢迎 / 退群通知

入群欢迎默认开启，退群通知默认关闭：

```yaml
welcome:
  enabled: true
  mention: true            # 是否 @ 新成员
  text: "欢迎 {user} 加入本群，可以发 /群管帮助 查看群管功能"

leave:
  enabled: false
  text: "{user} 退出了群聊"
```

- `{user}` 替换成昵称
- 官方事件不带昵称，插件按「事件里的 UserName → 本地昵称库 → 成员列表接口」三级兜底，查不到显示「某位群友」/「新成员」
- 官方的退群事件没有原因，「主动退群」和「被移出」区分不出来
- 发完欢迎/退群通知后照常 `next()`，云崽和其它插件照样能收到事件

### 自动群管

```
/群管开关               查看状态
/群管开关 开/关          开启 / 关闭本群自动群管
/群管违禁词                 查看
/群管违禁词 添加 引流        添加
/群管违禁词 删除 引流        删除
/群管违禁词 清空             清空
/群管刷屏设置 10 8 600      10 秒内 8 条 → 禁言 600 秒
/群管刷屏设置               查看当前规则
```

对每条机器人能收到的消息生效；命中违禁词 / 刷屏后，同一人 60 秒内不会被重复处置；管理员和群主不会被自动处置。

## 四、配置

浏览器打开面板：

```
http://<机器人地址>:<serverPort>/apps/qq-group-admin/
```

`serverPort` 就是 `alemon.config.yaml` 里的那个（默认 18110）。页面上可以改所有配置，保存即时生效，不用重启。默认没有口令，建议设 `web.token`。

也可以手改 `config/config.yaml`，以及群级数据 `data/groups/<group_openid>.json`。

## 五、对外接口（expose）

插件注册了 `qq-group-admin` 协议，其它插件或 AI 可以直接调用群管能力：

```js
import { Expose } from 'alemonjs'

const client = Expose.create()
const provider = client.list('qq-group-admin')[0]
if (provider) {
  const result = await provider.invoke('group_info', { guildId: '群openid' })
  // { status: 'success', data: { groupName, memberCount, ... } }
}
```

- 读接口：`group_info`、`bot_state`、`mute_state`、`member_list`、`ban_list`、`join_requests`、`stats`
- 写接口（默认开启，`expose.writes: false` 可关）：`mute`、`unmute`、`kick`、`ban`、`unban`、`set_all_mute`、`approve_join`、`reject_join`
- 统一返回 `{ status: 'success', data }` 或 `{ status: 'error', code, message }`
- 写接口绕过聊天指令的群管理员校验，默认全开是为了让 AI 开箱即用


## 图片和按钮

卡片根据事件的平台标识选择本地素材。`qq-bot` 使用 QQ 蓝色主题，其他平台使用通用海岸主题。静态图片缓存按主题隔离。QQ 主题的图标、插画与配色在 `src/img/qq/`，来源及许可见 [TDESIGN-NOTICE.md](./TDESIGN-NOTICE.md)。运行 `yarn view` 后，访问 `/help` 预览 QQ 帮助图，访问 `/harbor/help` 对照通用版本。

帮助、面板、群信息、成员、榜单、禁言状态、自动群管、入群审批、未发言名单及进群验证等功能共用卡片发送器。QQ 适配器要求 Markdown 时，按原图尺寸嵌入图片并附上原生按钮。支持附件带按钮的环境直接同发。请开启 QQ 的 Markdown 和按钮权限，关闭 `markdownToText`。图片渲染失败时保留文字和按钮。只有适配器明确表示消息未投递时才尝试降级。投递结果不明时不补发。

- 查询按钮执行原有指令，管理指令继续校验身份。全员禁言、审批和验证沿用回调。审批按钮保留申请 ID 和成员标识，验证题在 QQ 按钮和服务端同时限制为待验证本人。已知按钮不可用时不会启动验证倒计时。
- `/群管帮助 文字`、`/群成员 openid`、`/群管我的openid` 保留可复制的文字。清理预览保留手动确认步骤。
- 运行 `yarn view` 可在本机 8080 端口预览 `/help`、`/panel`、`/group`、`/requests`、`/rank` 和 `/verification`。预览使用示例数据，原生键盘由 QQ 客户端绘制。
- 卡片组件位于 `src/img/views/Card.tsx`。按钮布局和投递逻辑位于 `src/response/cards/`。`test/cards.test.mjs` 通过 JSXP 生成 PNG，用已安装的 QQ 适配器组装出站请求，上传和发消息接口在本地模拟。

## 开发与回归

- `src/index.ts` 注册中间件、面板 API 和 Expose。`src/app/lifecycle.ts` 管理加载与卸载。
- `src/router.ts` 使用 ALemonJS Router 匹配指令。保留中间件入口，让未匹配的消息进入自动群管，并继续传递事件给其他插件。
- `src/response/` 编排指令和按钮回复。`src/features/` 处理手动处置、自动群管、入群验证、入群审批、欢迎和清理。
- `src/services/` 提供调用上下文、权限判断和目标解析。`src/infrastructure/` 负责平台调用与文件存储。
- `src/app/` 管理配置校验、YAML 模板及面板设置。`frontend/` 提供面板源码，`yarn build-fe` 将 CSS 和 JS 内嵌到原有单页。
- `yarn test` 运行类型检查、ESLint、LvyJS 构建和 Node 回归。测试用临时插件目录，使用真实框架路由和消息格式，模拟 QQ 接口。指令、协议及面板路由基线在 `test/compat.json`。
- `npm pack` 会先构建，运行包只需要构建产物、默认配置和包说明文件。请勿直接修改构建产物。

### 从 1.13.10 源码升级

保留插件根目录的 `config/config.yaml`、`data/groups/*.json`、`data/nickname.json`、`data/roles.json` 和 `data/speak.json`。沿用原目录时无需导入或改名。更换安装目录前先停用旧实例并备份上述文件，再将其恢复到新插件的相同相对路径。待验证会话、审批序号和待确认清理任务仍只保存在内存中。

聊天指令和审批按钮根据当前用户身份鉴权。Expose 写入仍由 `expose.writes` 控制，默认开启，调用方负责授权。面板口令 `web.token` 为空时插件不额外校验口令。
