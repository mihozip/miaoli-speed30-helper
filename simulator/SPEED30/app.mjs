import { makeDocuments, categories, decisionLevels, consultationUnits } from './data.mjs';

const $ = selector => document.querySelector(selector);
const state = { documents: makeDocuments(), view: 'inbox', page: 1, pageSize: 8, selectedId: null, expired: false };
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const dateValue = value => value ? new Date(`${value}T00:00:00`) : null;
const daysUntil = value => value ? Math.round((dateValue(value) - today()) / 86400000) : null;

function option(select, value, label = value) {
  const node = document.createElement('option'); node.value = value; node.textContent = label; select.append(node);
}
categories.forEach(item => { option($('#categoryFilter'), item); option($('#categoryEditor'), item); });
for (let i = 1; i <= 5; i++) option($('#caseEditor'), `模擬案次-${String(i).padStart(2, '0')}`);
decisionLevels.forEach(item => option($('#levelEditor'), item));

function currentDocument() { return state.documents.find(doc => doc.id === state.selectedId); }
function deadlineLabel(value) {
  const days = daysUntil(value);
  if (days === null) return { text: '無明確期限', className: 'none' };
  if (days < 0) return { text: `逾期 ${-days} 天`, className: 'late' };
  if (days === 0) return { text: '今日到期', className: 'today' };
  if (days <= 3) return { text: `${days} 天內到期`, className: 'soon' };
  return { text: '期限內', className: 'normal' };
}
function appendCell(row, value) { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); return cell; }
function filteredDocuments() {
  const query = $('#search').value.trim().toLocaleLowerCase('zh-TW');
  const status = state.view === 'archive' ? '待歸檔' : $('#statusFilter').value;
  const category = $('#categoryFilter').value;
  const result = state.documents.filter(doc =>
    (!query || `${doc.subject} ${doc.number}`.toLocaleLowerCase('zh-TW').includes(query)) &&
    (!status || doc.status === status) && (!category || doc.category === category));
  const sortBy = $('#sortBy').value;
  result.sort((a, b) => {
    if (sortBy === 'received-desc') return b.received.localeCompare(a.received) || a.id.localeCompare(b.id);
    const aDate = a.deadline || '9999-12-31';
    const bDate = b.deadline || '9999-12-31';
    return (sortBy === 'deadline-desc' ? bDate.localeCompare(aDate) : aDate.localeCompare(bDate)) || a.id.localeCompare(b.id);
  });
  return result;
}
function renderCounts() {
  $('#counts').replaceChildren();
  for (const [label, value] of [['全部', state.documents.length], ['待會辦', state.documents.filter(d => d.status === '待會辦').length], ['待決行', state.documents.filter(d => d.status === '待決行').length], ['待歸檔', state.documents.filter(d => d.status === '待歸檔').length]]) {
    const card = document.createElement('div'); card.className = 'count-card';
    const num = document.createElement('strong'); num.textContent = value;
    const text = document.createElement('span'); text.textContent = label;
    card.append(num, text); $('#counts').append(card);
  }
}
function renderGrid() {
  const docs = filteredDocuments();
  const pages = Math.max(1, Math.ceil(docs.length / state.pageSize));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * state.pageSize;
  $('#gridBody').replaceChildren();
  docs.slice(start, start + state.pageSize).forEach(doc => {
    const row = document.createElement('tr'); row.dataset.id = doc.id;
    appendCell(row, doc.number); appendCell(row, doc.agency); appendCell(row, doc.subject);
    appendCell(row, doc.category);
    const deadlineCell = appendCell(row, doc.deadline || '—');
    const indicator = document.createElement('span'); const deadline = deadlineLabel(doc.deadline);
    indicator.className = `deadline ${deadline.className}`; indicator.textContent = deadline.text; deadlineCell.append(' ', indicator);
    const statusCell = appendCell(row, ''); const badge = document.createElement('span'); badge.className = 'tag'; badge.textContent = doc.status; statusCell.append(badge);
    const actionCell = appendCell(row, ''); const open = document.createElement('button'); open.type = 'button'; open.className = 'link-button'; open.textContent = '開啟'; open.setAttribute('aria-label', `開啟 ${doc.number} ${doc.subject}`); open.addEventListener('click', () => showDetail(doc.id)); actionCell.append(open);
    $('#gridBody').append(row);
  });
  if (!docs.length) {
    const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 7; cell.className = 'empty'; cell.textContent = '沒有符合條件的公文。'; row.append(cell); $('#gridBody').append(row);
  }
  $('#resultCount').textContent = `共 ${docs.length} 筆`;
  $('#pageInfo').textContent = `第 ${state.page} / ${pages} 頁`;
  $('#prevPage').disabled = state.page === 1;
  $('#nextPage').disabled = state.page === pages;
  renderCounts();
}
function showList(view = state.view) {
  state.view = view; state.selectedId = null; state.page = 1;
  $('#detailView').hidden = true; $('#inboxView').hidden = false;
  $('#inboxTitle').textContent = view === 'archive' ? '待歸檔公文' : '待辦公文';
  $('#gridTitle').textContent = view === 'archive' ? '待歸檔清單' : '公文清單';
  $('#statusFilter').disabled = view === 'archive';
  document.querySelectorAll('[data-view]').forEach(button => {
    const selected = button.dataset.view === view;
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  renderGrid();
}
function field(list, label, value) {
  const dt = document.createElement('dt'); dt.textContent = label;
  const dd = document.createElement('dd'); dd.textContent = value || '—'; list.append(dt, dd);
}
function renderDetailFields(doc) {
  const fields = $('#detailFields'); fields.replaceChildren();
  [['公文文號', doc.number], ['來文機關', doc.agency], ['收文日期', doc.received], ['辦理期限', doc.deadline || '無明確期限'], ['公文類別', doc.category], ['案次', doc.caseNumber], ['決行層級', doc.decisionLevel], ['會辦處室', doc.consultation.join('、') || '尚未設定']].forEach(([label, value]) => field(fields, label, value));
}
function showDetail(id) {
  const doc = state.documents.find(item => item.id === id);
  if (!doc || state.expired) return;
  state.selectedId = id;
  $('#inboxView').hidden = true; $('#detailView').hidden = false;
  $('#detailTitle').textContent = doc.subject;
  $('#detailSubtitle').textContent = `${doc.number} · ${doc.agency}`;
  $('#detailStatus').textContent = doc.status;
  renderDetailFields(doc);
  $('#detailSummary').textContent = doc.summary;
  $('#noteEditor').value = doc.note;
  $('#categoryEditor').value = doc.category; $('#caseEditor').value = doc.caseNumber; $('#levelEditor').value = doc.decisionLevel;
  ['noteStatus', 'classificationStatus', 'consultationStatus', 'archiveFeedback'].forEach(key => { $(`#${key}`).textContent = ''; });
  const choices = $('#consultationChoices'); choices.replaceChildren();
  consultationUnits.forEach(unit => {
    const label = document.createElement('label'); label.className = 'check';
    const input = document.createElement('input'); input.type = 'checkbox'; input.value = unit; input.checked = doc.consultation.includes(unit);
    label.append(input, document.createTextNode(unit)); choices.append(label);
  });
  const list = $('#attachmentList'); list.replaceChildren();
  if (!doc.attachments.length) { const item = document.createElement('li'); item.textContent = '無附件'; list.append(item); }
  doc.attachments.forEach(attachment => {
    const item = document.createElement('li'); const label = document.createElement('span'); label.textContent = `${attachment.name}（${attachment.size}）`;
    const download = document.createElement('button'); download.type = 'button'; download.className = 'link-button'; download.textContent = '下載示範檔';
    download.addEventListener('click', () => downloadAttachment(doc, attachment)); item.append(label, download); list.append(item);
  });
  ['checkedNumber', 'checkedAttachment', 'checkedClassification'].forEach(key => { $(`#${key}`).checked = false; });
  $('#archiveChecklist').hidden = doc.status !== '待歸檔';
  $('#backToList').focus();
}
function downloadAttachment(doc, attachment) {
  const content = `離線模擬附件\n公文：${doc.number}\n主旨：${doc.subject}\n檔名：${attachment.name}\n本檔為虛構測試資料。\n`;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = attachment.name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function setExpired(expired) {
  state.expired = expired;
  if (expired) { state.documents = makeDocuments(); showList('inbox'); }
  if (expired) {
    $('#app').removeAttribute('data-speed-funcid');
    $('#ToDoGrid').removeAttribute('id');
  } else {
    $('#app').setAttribute('data-speed-funcid', 'ToDoCaseHandling');
    document.querySelector('.k-grid').id = 'ToDoGrid';
  }
  $('#sessionScreen').hidden = !expired;
  $('#app').inert = expired;
  $('#expireSession').disabled = expired;
  if (expired) $('#restoreSession').focus(); else $('#expireSession').focus();
}

document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => showList(button.dataset.view)));
$('#backToList').addEventListener('click', () => { showList(state.view); $('#search').focus(); });
['search', 'statusFilter', 'categoryFilter', 'sortBy'].forEach(key => $(`#${key}`).addEventListener(key === 'search' ? 'input' : 'change', () => { state.page = 1; renderGrid(); }));
$('#resetFilters').addEventListener('click', () => { $('#search').value = ''; $('#statusFilter').value = ''; $('#categoryFilter').value = ''; $('#sortBy').value = 'deadline-asc'; state.page = 1; renderGrid(); });
$('#prevPage').addEventListener('click', () => { state.page--; renderGrid(); });
$('#nextPage').addEventListener('click', () => { state.page++; renderGrid(); });
$('#saveNote').addEventListener('click', () => { const doc = currentDocument(); if (!doc) return; doc.note = $('#noteEditor').value; $('#noteStatus').textContent = '模擬便簽已儲存。'; });
$('#saveClassification').addEventListener('click', () => {
  const doc = currentDocument(); if (!doc) return;
  doc.category = $('#categoryEditor').value; doc.caseNumber = $('#caseEditor').value; doc.decisionLevel = $('#levelEditor').value;
  renderDetailFields(doc); $('#classificationStatus').textContent = '模擬分類、案次及決行層級已儲存。';
});
$('#saveConsultation').addEventListener('click', () => {
  const doc = currentDocument(); if (!doc) return;
  doc.consultation = Array.from($('#consultationChoices').querySelectorAll('input:checked'), input => input.value);
  renderDetailFields(doc); $('#consultationStatus').textContent = '模擬會辦處室已儲存，未傳送。';
});
$('#checkArchive').addEventListener('click', () => {
  const checks = ['checkedNumber', 'checkedAttachment', 'checkedClassification'];
  const checked = checks.filter(key => $(`#${key}`).checked).length;
  $('#archiveFeedback').textContent = checked === checks.length ? '核對項目已完成。請於正式系統自行確認後續作業。' : `尚有 ${checks.length - checked} 項未核對。`;
});
$('#expireSession').addEventListener('click', () => setExpired(true));
$('#restoreSession').addEventListener('click', () => setExpired(false));
renderGrid();
