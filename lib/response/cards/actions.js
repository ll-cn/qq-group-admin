import { guildId } from "../../services/context.js";
import { reply } from "../../infrastructure/platform/message.js";
import { randomUUID } from "node:crypto";

// src/response/cards/actions.ts
const pending = /* @__PURE__ */ new Map();
function resetActions() {
	pending.clear();
}
function bound(title, run, scope) {
	const now = Date.now();
	for (const [id, entry] of pending) if (entry.expires <= now) pending.delete(id);
	if (pending.size >= 1e3) pending.delete(pending.keys().next().value);
	const data = (scope === "clear" ? "admin:clear:" : "admin:") + randomUUID();
	pending.set(data, {
		guild: guildId(),
		expires: now + 3e5,
		run
	});
	return {
		title,
		data,
		permission: { type: 1 }
	};
}
async function executeBound(key) {
	const entry = pending.get(key);
	if (!entry || !entry.guild || entry.guild !== guildId() || entry.expires <= Date.now()) return reply("按钮已失效，请重新查询。");
	pending.delete(key);
	await entry.run();
}

export { bound, executeBound, resetActions };