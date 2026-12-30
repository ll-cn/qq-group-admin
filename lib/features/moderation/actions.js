import { banOne, kickOne, muteOne, unbanOne } from "../../infrastructure/platform/members.js";
import { bumpStats } from "../../infrastructure/storage/groups.js";
import { describe } from "../../shared/util.js";

// src/features/moderation/actions.ts
function apply(gid, uid, operation) {
	switch (operation.kind) {
		case "mute": return muteOne(gid, uid, operation.seconds);
		case "unmute": return muteOne(gid, uid, 0);
		case "kick": return kickOne(gid, uid);
		case "ban": return banOne(gid, uid);
		case "unban": return unbanOne(gid, uid);
	}
}
function record(gid, { kind }, count) {
	if (!count) return;
	if (kind === "mute") bumpStats(gid, "muted", count);
	if (kind === "kick" || kind === "ban") bumpStats(gid, "kicked", count);
}
async function moderate(gid, uid, operation) {
	const outcome = await apply(gid, uid, operation);
	if (outcome.ok) record(gid, operation, 1);
	return outcome;
}
async function moderateBatch(gid, targets, operation) {
	const done = [];
	const failed = [];
	try {
		for (const item of targets) {
			const outcome = await apply(gid, item.userId, operation);
			if (outcome.ok) done.push(item);
			else failed.push({
				...item,
				reason: describe(outcome.result)
			});
		}
	} finally {
		record(gid, operation, done.length);
	}
	return {
		done,
		failed
	};
}

export { moderate, moderateBatch };