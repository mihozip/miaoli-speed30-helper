export function checkArchive(doc){const missing=[];if(!doc.subject)missing.push('主旨');if(!doc.number)missing.push('文號');if(!doc.category)missing.push('公文類別');return {ready:missing.length===0,missing};}
export function archiveChecklist(docs){return docs.map(doc=>({id:doc.id,subject:doc.subject,check:checkArchive(doc),handled:false}));}
