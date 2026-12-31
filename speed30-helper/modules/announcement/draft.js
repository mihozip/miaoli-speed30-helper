import {accessibleAnnouncement} from '../accessibility/html.js';
export function createDraft(data){
  const draft={title:String(data.title||data.subject||''),body:String(data.body||''),department:String(data.department||''),eventDate:String(data.eventDate||''),registrationDeadline:String(data.registrationDeadline||''),links:Array.isArray(data.links)?data.links:[],attachments:Array.isArray(data.attachments)?data.attachments:[]};
  return {...draft,html:accessibleAnnouncement({title:draft.title,body:draft.body,links:draft.links})};
}
export function lineText(draft){return [draft.title,draft.body,draft.eventDate&&`活動日期：${draft.eventDate}`,draft.registrationDeadline&&`報名期限：${draft.registrationDeadline}`].filter(Boolean).join('\n');}
