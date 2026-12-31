export async function readLocalPDF(file,pdfjs=globalThis.pdfjsLib){
  if(!file||!/^application\/pdf$/.test(file.type)&&!String(file.name||'').toLowerCase().endsWith('.pdf'))throw Error('請選擇 PDF 檔');
  if(file.size>30*1024*1024)throw Error('PDF 超過 30 MB');
  if(!pdfjs?.getDocument)throw Error('PDF 解析元件未載入');
  pdfjs.GlobalWorkerOptions.workerSrc=chrome.runtime.getURL('assets/vendor/pdf.worker.min.js');
  const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true}).promise;
  const pages=[];
  for(let n=1;n<=Math.min(doc.numPages,30);n++){
    const page=await doc.getPage(n),content=await page.getTextContent();
    pages.push(content.items.map(x=>x.str||'').join(' '));
  }
  await doc.destroy?.();return pages.join('\n');
}
export function extractFields(raw){
  const s=String(raw||'').replace(/\s+/g,' ');
  const find=re=>s.match(re)?.[1]?.trim()||'';
  return {subject:find(/主旨[：:]\s*(.+?)(?=說明[：:]|正本[：:]|副本[：:]|$)/),agency:find(/(?:來文機關|發文機關)[：:]\s*([^\s，。；;]+)/),number:find(/(?:發文字號|字號)[：:]\s*([^\s，。；;]+)/),issuedDate:find(/(?:發文日期|日期)[：:]\s*(\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?)/),deadline:find(/(?:辦理期限|限辦日期|報名期限)[：:]\s*(\d{2,4}[年/.\-]\d{1,2}[月/.\-]\d{1,2}日?)/),eventDate:find(/(?:活動日期|活動時間|辦理時間)[：:]\s*([^，。；;]{4,50})/),eventPlace:find(/(?:活動地點|辦理地點|地點)[：:]\s*([^，。；;]{2,80})/)};
}
