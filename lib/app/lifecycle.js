import { resetActions } from "../response/cards/actions.js";
import { clearCardCache } from "../response/cards/send.js";
import { clearConfigCache, getConfig } from "./config.js";
import { expose } from "../expose.js";
import { resetGuard } from "../features/auto-guard/guard.js";
import { resetCleanup } from "../features/cleanup/commands.js";
import { clearPending } from "../features/verification/session.js";
import { clearMemberCache } from "../infrastructure/platform/members.js";
import { disposeNickname } from "../infrastructure/storage/nickname.js";
import { disposeRoles } from "../infrastructure/storage/roles.js";
import { disposeSpeak } from "../infrastructure/storage/speak.js";
import { resetRequests } from "../features/join-request/decision.js";
import { logInfo } from "../shared/util.js";
import { PLUGIN_NAME, VERSION } from "../shared/version.js";

// src/app/lifecycle.ts
const lifecycle = {
	onReady() {
		const config = getConfig();
		const actions = Object.keys(("actions" in expose ? expose.actions : void 0) ?? expose?.getConfigs?.()[0]?.actions ?? {}).length;
		logInfo(`${PLUGIN_NAME} v${VERSION} 已加载｜自动群管默认${config.auto.enabled ? "开" : "关"}｜expose 协议 qq-group-admin 共 ${actions} 个动作（写接口${config.expose.writes ? "开" : "关"}）`);
	},
	onDispose() {
		clearPending();
		clearCardCache();
		resetActions();
		resetGuard();
		resetCleanup();
		resetRequests();
		clearMemberCache("");
		disposeNickname();
		disposeRoles();
		disposeSpeak();
		clearConfigCache();
	}
};

export { lifecycle };