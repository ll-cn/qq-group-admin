import { decideJoin } from "../../infrastructure/platform/requests.js";
import { bumpStats } from "../../infrastructure/storage/groups.js";

// src/features/join-request/decision.ts
const pendingMap = /* @__PURE__ */ new Map();
const deciding = /* @__PURE__ */ new Set();
const completed = /* @__PURE__ */ new Map();
function resetRequests() {
	pendingMap.clear();
	completed.clear();
}
async function decide(guildId, input) {
	const key = JSON.stringify([
		guildId,
		input.requestId,
		input.userId
	]);
	if ((completed.get(key) ?? 0) > Date.now()) return {
		ok: false,
		result: {
			code: 409,
			message: "这条申请已处理，请刷新列表。"
		}
	};
	if (deciding.has(key)) return {
		ok: false,
		result: {
			code: 409,
			message: "这条申请正在处理中"
		}
	};
	deciding.add(key);
	try {
		const outcome = await decideJoin(input);
		if (outcome.ok) {
			if (completed.size >= 2048) completed.delete(completed.keys().next().value);
			completed.set(key, Date.now() + 864e5);
			const list = pendingMap.get(guildId);
			const slot = list?.findIndex((row) => row?.id === input.requestId && row.userId === input.userId);
			if (list && slot >= 0) list[slot] = void 0;
			bumpStats(guildId, input.approve ? "approved" : "rejected");
		}
		return outcome;
	} finally {
		deciding.delete(key);
	}
}

export { decide, pendingMap, resetRequests };