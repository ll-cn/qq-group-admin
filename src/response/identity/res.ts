import { profile } from '@src/response/cards/report';
import { rank, home } from '@src/response/cards/keyboard';
import { reply } from '@src/infrastructure/platform/message';
import { event } from '@src/services/context';
/** ==================== 自助查询 ==================== */

/** /群管我的openid：任何人可用，方便把自己或别人的 openid 抄出来 */
export async function myOpenid() {
  const uid = String(event()?.UserId ?? '');
  if (!uid) return reply('暂时拿不到你的 openid，稍后再试。');
  const evt = event();
  await profile(uid, evt.UserName, evt.Role, [], [[rank, home]], true, evt.UserAvatar);
}
