import {getTemplates,setTemplates} from '../../shared/storage.js';
export const ROLES=['校長','教務主任','學務主任','總務主任','輔導主任','人事主任','會計主任','資訊組長','教學組長','註冊組長','生教組長','體育組長','事務組長','文書人員'];
const names=['擬閱後存查','擬依來文說明配合辦理','擬公告周知全校教職員工','擬公告於本校網站','擬會請相關處室協助辦理','本校目前尚無相關需求，擬存查','擬依限填報後存查','擬轉知相關人員自由報名參加','擬納入後續業務辦理參考','擬依規定辦理，陳請核示'];
export const DEFAULT_TEMPLATES=names.map((name,i)=>({id:`default-${i+1}`,name,department:'',keywords:[],content:name+'。',classification:'',caseNumber:'',approvalLevel:'',countersign:[],favorite:i<5,order:i,useCount:0,roles:[...ROLES]}));
const roleTopics={校長:'校務決策',教務主任:'課程與教學',學務主任:'學生事務',總務主任:'校園設施與採購',輔導主任:'學生輔導',人事主任:'人事業務',會計主任:'預算與會計',資訊組長:'資訊設備與系統',教學組長:'教學活動',註冊組長:'學籍與註冊',生教組長:'生活教育',體育組長:'體育活動',事務組長:'庶務與場地',文書人員:'收發文與檔案管理'};
DEFAULT_TEMPLATES.push(...ROLES.map((role,i)=>({id:`role-${i+1}`,name:`${role}業務研處`,department:role,keywords:[roleTopics[role]],content:`擬請${role}就${roleTopics[role]}相關事項研處，陳請核示。`,classification:'',caseNumber:'',approvalLevel:'',countersign:[],favorite:false,order:100+i,useCount:0,roles:[role]})));
export function validateTemplate(t){
  if(!t||typeof t!=='object'||!String(t.name||'').trim()||!String(t.content||'').trim())throw Error('範本名稱及內容不可空白');
  return {id:String(t.id||crypto.randomUUID()),name:String(t.name).slice(0,80),department:String(t.department||'').slice(0,80),keywords:Array.isArray(t.keywords)?t.keywords.map(String).slice(0,30):[],content:String(t.content).slice(0,4000),classification:String(t.classification||'').slice(0,80),caseNumber:String(t.caseNumber||'').slice(0,80),approvalLevel:String(t.approvalLevel||'').slice(0,80),countersign:Array.isArray(t.countersign)?t.countersign.map(String).slice(0,20):[],favorite:!!t.favorite,order:Number.isFinite(+t.order)?+t.order:0,useCount:Number.isSafeInteger(+t.useCount)?+t.useCount:0,roles:Array.isArray(t.roles)?t.roles.filter(r=>ROLES.includes(r)):[]};
}
export function importTemplates(json){const raw=JSON.parse(json);if(!Array.isArray(raw)||raw.length>200)throw Error('範本格式或數量不正確');return raw.map(validateTemplate);}
export function exportTemplates(items){return JSON.stringify(items.map(validateTemplate),null,2);}
export function recommendTemplates(subject,items,role='文書人員'){
  const s=String(subject||'').toLowerCase();
  return items.filter(t=>!t.roles?.length||t.roles.includes(role)).map(t=>({...t,score:(t.keywords||[]).filter(k=>k&&s.includes(k.toLowerCase())).length*10+(t.favorite?1:0)})).sort((a,b)=>b.score-a.score||a.order-b.order);
}
export async function loadTemplates(){return (await getTemplates())||DEFAULT_TEMPLATES;}
export async function saveTemplates(items){const valid=items.map(validateTemplate);await setTemplates(valid);return valid;}
