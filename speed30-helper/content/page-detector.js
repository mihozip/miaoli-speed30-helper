import {SELECTORS, first} from '../adapters/miaoli-speed30/selectors.js';
import {getGrid} from '../adapters/miaoli-speed30/grid.js';
import {opinionField} from '../adapters/miaoli-speed30/editor.js';

export function isEditorPage(pathname = location.pathname) {
  return /^\/SPEED30\/SUPERDESK\/SUPERDESK\/(?:Editor|EIC)(?:\/.*)?$/i.test(String(pathname || ''));
}

export function pageState(root = document) {
  if (first(root, SELECTORS.logout) || /login|signin|openid/i.test(location.pathname)) return 'logged-out';
  if (isEditorPage()) return opinionField(root) || root.querySelector('.ContentEditor,.desktop-title') ? 'document' : first(root, SELECTORS.auth) ? 'authenticated' : 'unknown';
  if (getGrid(root)) return 'list';
  if (opinionField(root)) return 'document';
  if (first(root, SELECTORS.auth)) return 'authenticated';
  return 'unknown';
}
