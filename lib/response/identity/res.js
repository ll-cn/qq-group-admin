import { reply } from "../../infrastructure/platform/message.js";
import { event } from "../../services/context.js";

// src/response/identity/res.ts
/** ==================== 自助查询 ==================== */
/** /群管我的openid：任何人可用，方便把自己或别人的 openid 抄出来 */
async function myOpenid() {
	const uid = String(event()?.UserId ?? "");
	if (!uid) return reply("暂时拿不到你的 openid，稍后再试。");
	await reply(`你的 openid：\n${uid}\n（发出来可以定位问题，也可以直接贴给管理员）`);
}

export { myOpenid };