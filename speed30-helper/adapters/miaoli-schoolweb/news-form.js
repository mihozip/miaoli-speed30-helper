export function isSchoolWebNewsPage(doc = document, loc = location) {
  const form = doc.querySelector('form#form1[name="form1"], form#form1');
  if (!form) return false;
  const titleInput = form.querySelector('input[name="News_Title"]');
  const contentInput = form.querySelector('textarea#News_Content, textarea[name="News_Content"]');
  if (!titleInput || !contentInput) return false;
  const path = String(loc?.pathname || '');
  const action = String(form.getAttribute('action') || '');
  return /\/Manage\/NewsData\/AD_Data\.php/i.test(path) || /\/Manage\/NewsData\/AD_Data\.php/i.test(action);
}

export function findNewsFormFields(doc = document) {
  const form = doc.querySelector('form#form1[name="form1"], form#form1');
  if (!form) return null;
  return {
    form,
    categorySelect: form.querySelector('select#NewsCateID, select[name="NewsCateID"]'),
    rangeSelect: form.querySelector('select#News_Range, select[name="News_Range"]'),
    titleInput: form.querySelector('input[name="News_Title"]'),
    contentTextarea: form.querySelector('textarea#News_Content, textarea[name="News_Content"]'),
    offDateInput: form.querySelector('input#News_OffDate, input[name="News_OffDate"]'),
    topDateInput: form.querySelector('input#News_TopDate, input[name="News_TopDate"]'),
    urlBlock: form.querySelector('#UrlBlock'),
    addUrlButton: form.querySelector('input#AddNew, input[name="AddNew"]'),
    jobSelect: form.querySelector('select#JobName, select[name="JobName"]')
  };
}

function setFieldValue(el, value, { blur = false } = {}) {
  if (!el) return false;
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (blur) el.dispatchEvent(new Event('blur', { bubbles: true }));
  return true;
}

function readLinkRows(urlBlock) {
  if (!urlBlock) return [];
  const titles = [...urlBlock.querySelectorAll('input[name="WebUrl_Title[]"]')];
  const links = [...urlBlock.querySelectorAll('input[name="WebUrl_Link[]"]')];
  const count = Math.min(titles.length, links.length);
  return Array.from({ length: count }, (_, i) => ({
    titleEl: titles[i],
    linkEl: links[i],
    title: titles[i].value,
    url: links[i].value
  }));
}

export function snapshotNewsForm(doc = document) {
  const f = findNewsFormFields(doc);
  if (!f) return null;
  return {
    title: f.titleInput?.value || '',
    content: f.contentTextarea?.value || '',
    range: f.rangeSelect?.value || '',
    offDate: f.offDateInput?.value || '',
    topDate: f.topDateInput?.value || '',
    jobName: f.jobSelect?.value || '',
    links: readLinkRows(f.urlBlock).map(r => ({ title: r.title, url: r.url }))
  };
}

export function fillNewsDraft(draft, { doc = document, overwrite = false } = {}) {
  const f = findNewsFormFields(doc);
  if (!f || !f.titleInput || !f.contentTextarea) {
    return { ok: false, reason: '找不到苗栗校網「新增消息」表單欄位。' };
  }

  const previous = snapshotNewsForm(doc);
  const hasExisting = Boolean(previous.title.trim() || previous.content.trim());
  if (hasExisting && !overwrite) {
    return { ok: false, needsConfirm: true, previous, reason: '表單已有既有標題或內容，請確認是否覆蓋填入。' };
  }

  const filledFields = [];

  if (draft?.title) {
    setFieldValue(f.titleInput, String(draft.title));
    filledFields.push('標題');
  }
  if (draft?.content != null) {
    setFieldValue(f.contentTextarea, String(draft.content));
    filledFields.push('內容');
  }
  if (f.rangeSelect && (draft?.range === '內' || draft?.range === '外')) {
    if ([...f.rangeSelect.options].some(opt => opt.value === draft.range)) {
      setFieldValue(f.rangeSelect, draft.range);
      filledFields.push(`發布範圍（${draft.range === '內' ? '內部' : '外部'}）`);
    }
  }
  if (f.offDateInput && typeof draft?.offDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(draft.offDate)) {
    setFieldValue(f.offDateInput, draft.offDate, { blur: true });
    filledFields.push('下架日期');
  }
  if (f.topDateInput && typeof draft?.topDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(draft.topDate)) {
    setFieldValue(f.topDateInput, draft.topDate, { blur: true });
    filledFields.push('置頂期限');
  }

  const validLinks = (Array.isArray(draft?.links) ? draft.links : [])
    .filter(item => item && /^https?:\/\//i.test(String(item.url || '').trim()))
    .slice(0, 10);

  if (validLinks.length && f.urlBlock) {
    let rows = readLinkRows(f.urlBlock);
    let guard = 0;
    while (rows.length < validLinks.length && f.addUrlButton && guard < 10) {
      f.addUrlButton.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      const nextRows = readLinkRows(f.urlBlock);
      if (nextRows.length <= rows.length) break;
      rows = nextRows;
      guard++;
    }
    const usable = Math.min(rows.length, validLinks.length);
    for (let i = 0; i < usable; i++) {
      setFieldValue(rows[i].titleEl, String(validLinks[i].title || `相關連結 ${i + 1}`));
      setFieldValue(rows[i].linkEl, String(validLinks[i].url));
    }
    if (usable > 0) filledFields.push(`相關連結（${usable} 筆）`);
  }

  let jobMatched = false;
  if (f.jobSelect && draft?.jobName) {
    const targetJob = String(draft.jobName).trim();
    const match = [...f.jobSelect.options].find(opt => opt.value.trim() === targetJob || opt.textContent.trim() === targetJob);
    if (match) {
      setFieldValue(f.jobSelect, match.value);
      jobMatched = true;
      filledFields.push(`新增者職稱（${targetJob}）`);
    }
  }

  const categoryLoaded = f.categorySelect ? f.categorySelect.options.length > 1 : false;
  const categoryNeedsPick = f.categorySelect ? !f.categorySelect.value : true;

  return {
    ok: true,
    previous,
    filledFields,
    jobMatched,
    categoryLoaded,
    categoryNeedsPick
  };
}

export function restoreNewsForm(previous, doc = document) {
  const f = findNewsFormFields(doc);
  if (!f || !previous) return false;
  if (f.titleInput) setFieldValue(f.titleInput, previous.title || '');
  if (f.contentTextarea) setFieldValue(f.contentTextarea, previous.content || '');
  if (f.rangeSelect && previous.range) setFieldValue(f.rangeSelect, previous.range);
  if (f.offDateInput) setFieldValue(f.offDateInput, previous.offDate || '', { blur: true });
  if (f.topDateInput) setFieldValue(f.topDateInput, previous.topDate || '', { blur: true });
  if (f.jobSelect && previous.jobName != null) setFieldValue(f.jobSelect, previous.jobName);
  const rows = readLinkRows(f.urlBlock);
  rows.forEach((row, i) => {
    const prev = previous.links?.[i];
    setFieldValue(row.titleEl, prev?.title || '');
    setFieldValue(row.linkEl, prev?.url || '');
  });
  return true;
}
