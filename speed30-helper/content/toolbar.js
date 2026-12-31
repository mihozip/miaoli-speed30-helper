// v1.1.0 起已由 content/inline-ui.js 與 content/settings-modal.js 整併為單一內嵌工具條與同頁整合視窗，不再掛載重複的側邊浮動抽屜。
import {syncInlineUI, unmountInlineUI} from './inline-ui.js';
import {openWorkspaceModal, closeSettingsModal} from './settings-modal.js';

export function mountToolbar() {
  return syncInlineUI();
}
export function refreshToolbarStatus() {
  return syncInlineUI();
}
export function unmountToolbar() {
  unmountInlineUI();
  closeSettingsModal();
}
export {openWorkspaceModal};
