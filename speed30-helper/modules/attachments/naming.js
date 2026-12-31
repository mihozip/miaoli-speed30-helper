import {safeFilename,uniqueNames,parseDate} from '../../shared/utils.js';
export function attachmentNames(files,meta={},format='flat'){
  const parsed=parseDate(meta.date),date=parsed?`${parsed.getFullYear()-1911}${String(parsed.getMonth()+1).padStart(2,'0')}${String(parsed.getDate()).padStart(2,'0')}`:'未定日期',agency=safeFilename(meta.agency||'未明機關',40),number=safeFilename(meta.number||'未明文號',40),subject=safeFilename(meta.subject||'未明主旨',60);
  return uniqueNames(files.map(file=>{
    const raw=String(file.name||file),dot=raw.lastIndexOf('.'),ext=dot>0?safeFilename(raw.slice(dot),12):'',name=safeFilename(dot>0?raw.slice(0,dot):raw,60)+ext;
    if(format==='folder')return `${safeFilename(meta.year||String(parsed?.getFullYear()||'未定年度'))}/${safeFilename(meta.month||String(parsed?.getMonth()+1||'未定月份').padStart(2,'0'))}/${subject}/${name}`;
    const prefix=`${date}_${agency}_${number}_`;return prefix+name.slice(0,Math.max(1,180-prefix.length));
  }));
}
