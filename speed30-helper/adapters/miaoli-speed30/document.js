import {SELECTORS,first} from './selectors.js';
import {text} from '../../shared/utils.js';
export function currentDocument(root=document){
  return {subject:text(first(root,SELECTORS.subject)?.value||first(root,SELECTORS.subject)?.textContent),agency:text(first(root,SELECTORS.agency)?.value||first(root,SELECTORS.agency)?.textContent)};
}
export function attachmentNames(root=document){return [...root.querySelectorAll(SELECTORS.attachments.join(','))].map(x=>text(x.getAttribute('data-attachment-name')||x.textContent)).filter(Boolean);}
