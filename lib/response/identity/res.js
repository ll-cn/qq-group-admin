import { profile } from "../cards/report.js";
import { home, rank } from "../cards/keyboard.js";
import { reply } from "../../infrastructure/platform/message.js";
import { event } from "../../services/context.js";

// src/response/identity/res.ts
/** ==================== 自助查询 ==================== */
/** /群管我的openid：任何人可用，方便把自己或别人的 openid 抄出来 */
async function myOpenid() {
	const uid = String(event()?.UserId ?? "");
	if (!uid) return reply("暂时拿不到你的 openid，稍后再试。");
	const evt = event();
	await profile(uid, evt.UserName, evt.Role, [], [[rank, home]], true, evt.UserAvatar);
}

export { myOpenid };