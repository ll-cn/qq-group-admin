import { resetActions } from '@src/response/cards/actions';
import { clearCardCache } from '@src/response/cards/send';
import { clearConfigCache, getConfig } from '@src/app/config';
import { expose } from '@src/expose';
import { resetGuard } from '@src/features/auto-guard/guard';
import { resetCleanup } from '@src/features/cleanup/commands';
import { clearPending } from '@src/features/verification/session';
import { clearMemberCache } from '@src/infrastructure/platform/members';
import { disposeNickname } from '@src/infrastructure/storage/nickname';
import { disposeRoles } from '@src/infrastructure/storage/roles';
import { disposeSpeak } from '@src/infrastructure/storage/speak';
import { resetRequests } from '@src/features/join-request/decision';
import { logInfo } from '@src/shared/util';
import { PLUGIN_NAME, VERSION } from '@src/shared/version';
export const lifecycle = {
  onReady() {
    const config = getConfig();
    const actions = Object.keys(('actions' in expose ? expose.actions : undefined) ?? expose?.getConfigs?.()[0]?.actions ?? {}).length;
    logInfo(
      `${PLUGIN_NAME} v${VERSION} 已加载｜自动群管默认${config.auto.enabled ? '开' : '关'}｜expose 协议 qq-group-admin 共 ${actions} 个动作（写接口${config.expose.writes ? '开' : '关'}）`
    );
  },
  onDispose() {
    clearPending();
    clearCardCache();
    resetActions();
    resetGuard();
    resetCleanup();
    resetRequests();
    clearMemberCache('');
    disposeNickname();
    disposeRoles();
    disposeSpeak();
    clearConfigCache();
  }
};
