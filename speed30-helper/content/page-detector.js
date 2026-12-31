import {SELECTORS,first} from '../adapters/miaoli-speed30/selectors.js';
import {getGrid} from '../adapters/miaoli-speed30/grid.js';
import {opinionField} from '../adapters/miaoli-speed30/editor.js';
export function pageState(root=document){
  if(first(root,SELECTORS.logout)||/login|signin|openid/i.test(location.href))return 'logged-out';
  if(getGrid(root))return 'list';
  if(opinionField(root))return 'document';
  if(first(root,SELECTORS.auth))return 'authenticated';
  return 'unknown';
}
