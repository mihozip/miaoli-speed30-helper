export function escapeHTML(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function safeParagraphs(value){return String(value||'').split(/\r?\n/).filter(Boolean).map(s=>`<p>${escapeHTML(s)}</p>`).join('\n');}
export function accessibleAnnouncement({title,body,links=[]}){
  const safeLinks=links.filter(x=>{try{const u=new URL(x.url);return ['https:','http:'].includes(u.protocol);}catch{return false;}});
  return `<article><h1>${escapeHTML(title)}</h1>${safeParagraphs(body)}${safeLinks.length?`<h2>相關連結</h2><ul>${safeLinks.map(x=>`<li><a href="${escapeHTML(x.url)}">${escapeHTML(x.label||x.url)}</a></li>`).join('')}</ul>`:''}</article>`;
}
