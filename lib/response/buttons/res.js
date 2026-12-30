import { executeBound } from "../cards/actions.js";
import { COMMAND_PREFIX } from "../../shared/util.js";
import { handleChoice } from "../../features/verification/session.js";
import { withActor } from "../../infrastructure/platform/message.js";
import { help } from "../help/res.js";
import { decideFromButton } from "../join-request/res.js";
import { info, memberList } from "../members/res.js";
import { allMute, muteStatus } from "../moderation/res.js";
import { checkPermission } from "../../services/permission.js";

// src/response/buttons/res.ts
/** 按钮回调：button_data 就是这里的分发键，每个按钮声明 permission */
const BUTTON_MAP = {
	禁言状态: {
		permission: "admin",
		run: () => muteStatus()
	},
	群成员: {
		permission: "admin",
		run: () => memberList()
	},
	全员禁言: {
		permission: "admin",
		run: () => allMute(true)
	},
	解除全员禁言: {
		permission: "admin",
		run: () => allMute(false)
	},
	群信息: {
		permission: "admin",
		run: () => info()
	},
	群管帮助: {
		permission: "all",
		run: () => help()
	}
};
async function onButton(event, next) {
	if (!String(event?.name ?? "").includes("interaction")) return typeof next === "function" ? next() : void 0;
	const key = String(event?.MessageText ?? "").trim().replace(/^notAutoConfirmation:/, "").replace(COMMAND_PREFIX, "").replace(/^群管(禁言状态|全员禁言|解除全员禁言)$/, "$1");
	if (key.startsWith("admin:")) {
		if (await checkPermission("admin")) await withActor(event.UserId, () => executeBound(key));
		return true;
	}
	if (key.startsWith("vfy:")) {
		await handleChoice({
			...event,
			MessageText: key
		});
		return true;
	}
	if (key.startsWith("join_ok:")) return decideFromButton(event, key, true);
	if (key.startsWith("join_no:")) return decideFromButton(event, key, false);
	if (!Object.hasOwn(BUTTON_MAP, key)) return typeof next === "function" ? next() : void 0;
	const entry = BUTTON_MAP[key];
	if (!await checkPermission(entry.permission)) return true;
	await withActor(event.UserId, entry.run);
	return true;
}

export { onButton };