import {ROLES, loadTemplates, saveTemplates, importTemplates, exportTemplates} from '../modules/templates/templates.js';
import {assertLocalEndpoint} from '../modules/ai/provider.js';
import {SCHOOLWEB_PERMISSION_PATTERN} from '../modules/announcement/schoolweb.js';
import {getSettings, setSettings, getLocalAiToken, setLocalAiToken} from '../shared/storage.js';

const el = id => document.getElementById(id);
let items = [], active = '';

function render() {
  const list = el('templateList');
  list.replaceChildren(...items.map(t => new Option(`${t.favorite ? '★ ' : ''}${t.name}（使用 ${t.useCount || 0} 次）`, t.id)));
  if (active) list.value = active;
}

function show() {
  const t = items.find(x => x.id === active); if (!t) return;
  for (const id of ['name', 'department', 'content', 'classification', 'caseNumber', 'approvalLevel', 'order']) el(id).value = t[id] ?? '';
  el('keywords').value = (t.keywords || []).join(',');
  el('countersign').value = (t.countersign || []).join(',');
  el('favorite').checked = !!t.favorite;
}

async function requestLocalPermission(endpoint) {
  if (!chrome.permissions?.request) return true;
  const parsed = assertLocalEndpoint(endpoint);
  const pattern = parsed.hostname === 'localhost' ? 'http://localhost/*' : 'http://127.0.0.1/*';
  try {
    return await chrome.permissions.request({ origins: [pattern] });
  } catch {
    return true;
  }
}

async function requestSchoolWebPermission() {
  if (!chrome.permissions?.request) return true;
  try {
    return await chrome.permissions.request({ origins: [SCHOOLWEB_PERMISSION_PATTERN] });
  } catch {
    return false;
  }
}

async function init() {
  const [s, token] = await Promise.all([getSettings(), getLocalAiToken()]);
  el('role').replaceChildren(...ROLES.map(r => new Option(r, r)));
  el('role').value = s.role;
  if (el('schoolWebEnabled')) el('schoolWebEnabled').checked = !!s.schoolWebEnabled;
  el('aiEnabled').checked = !!s.aiEnabled;
  if (el('aiDetails')) el('aiDetails').open = !!s.aiEnabled;
  el('aiProtocol').value = s.aiProtocol || 'ollama';
  el('aiEndpoint').value = s.aiEndpoint || 'http://127.0.0.1:11434';
  el('aiModel').value = s.aiModel || 'gemma3:4b';
  el('aiToken').value = token || '';
  items = await loadTemplates();
  active = items[0]?.id || '';
  render();
  show();
}

el('saveSettings').onclick = async () => {
  let schoolWebEnabled = !!el('schoolWebEnabled')?.checked;
  const aiEnabled = el('aiEnabled').checked;
  const aiProtocol = el('aiProtocol').value;
  const aiEndpoint = el('aiEndpoint').value.trim() || 'http://127.0.0.1:11434';
  const aiModel = el('aiModel').value.trim() || 'gemma3:4b';
  try {
    assertLocalEndpoint(aiEndpoint);
    if (schoolWebEnabled) {
      const swGranted = await requestSchoolWebPermission();
      if (!swGranted) {
        schoolWebEnabled = false;
        if (el('schoolWebEnabled')) el('schoolWebEnabled').checked = false;
      }
    }
    if (aiEnabled) {
      const granted = await requestLocalPermission(aiEndpoint);
      if (!granted) {
        el('aiStatus').textContent = '未授權本機端點連線權限，本機 AI 維持關閉。';
        el('aiEnabled').checked = false;
        await setSettings({ role: el('role').value, schoolWebEnabled, aiEnabled: false, aiProtocol, aiEndpoint, aiModel });
        await chrome.runtime.sendMessage({ type: 'SYNC_SCHOOLWEB_BRIDGE', enabled: schoolWebEnabled }).catch(() => {});
        return;
      }
    }
    await setSettings({ role: el('role').value, schoolWebEnabled, aiEnabled, aiProtocol, aiEndpoint, aiModel });
    await chrome.runtime.sendMessage({ type: 'SYNC_SCHOOLWEB_BRIDGE', enabled: schoolWebEnabled }).catch(() => {});
    await setLocalAiToken(el('aiToken').value);
    el('aiStatus').textContent = aiEnabled ? `設定已儲存（已啟用本機 AI：${aiEndpoint}）。` : '設定已儲存（AI 維持關閉）。';
    el('message').textContent = '設定已儲存。';
  } catch (e) {
    el('aiStatus').textContent = `儲存失敗：${e.message || e}`;
    el('message').textContent = String(e.message || e);
  }
};

el('testAi').onclick = async () => {
  const endpoint = el('aiEndpoint').value.trim();
  const protocol = el('aiProtocol').value;
  const model = el('aiModel').value.trim();
  const token = el('aiToken').value.trim();
  try {
    assertLocalEndpoint(endpoint);
    await requestLocalPermission(endpoint);
    el('aiStatus').textContent = '測試本機模型連線中…';
    const res = await chrome.runtime.sendMessage({ type: 'AI_TEST_LOCAL', endpoint, protocol, model, token });
    if (!res?.ok) throw Error(res?.error || '本機連線失敗');
    const list = res.result?.models?.length ? `可用模型：${res.result.models.slice(0, 6).join('、')}` : '端點回應正常';
    el('aiStatus').textContent = `本機連線成功（${res.result.protocol}）｜${list}`;
  } catch (e) {
    el('aiStatus').textContent = `連線失敗：${e.message || e}`;
  }
};

el('templateList').onchange = () => { active = el('templateList').value; show(); };
el('new').onclick = () => {
  active = crypto.randomUUID();
  for (const id of ['name', 'department', 'keywords', 'content', 'classification', 'caseNumber', 'approvalLevel', 'countersign', 'order']) el(id).value = '';
  el('favorite').checked = false;
  el('name').focus();
};
el('saveTemplate').onclick = async () => {
  const t = {
    id: active, name: el('name').value, department: el('department').value,
    keywords: el('keywords').value.split(',').map(x => x.trim()).filter(Boolean),
    content: el('content').value, classification: el('classification').value,
    caseNumber: el('caseNumber').value, approvalLevel: el('approvalLevel').value,
    countersign: el('countersign').value.split(',').map(x => x.trim()).filter(Boolean),
    favorite: el('favorite').checked, order: +el('order').value || 0,
    useCount: items.find(x => x.id === active)?.useCount || 0, roles: ROLES
  };
  try {
    items = [...items.filter(x => x.id !== active), t];
    items = await saveTemplates(items);
    render();
    el('message').textContent = '範本已儲存。';
  } catch (e) { el('message').textContent = String(e); }
};
el('delete').onclick = async () => {
  if (!confirm('確定刪除此範本？')) return;
  items = await saveTemplates(items.filter(x => x.id !== active));
  active = items[0]?.id || '';
  render();
  show();
};
el('export').onclick = () => {
  const blob = new Blob([exportTemplates(items)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'speed30-templates.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
el('import').onchange = async () => {
  const file = el('import').files?.[0]; if (!file) return;
  try {
    const incoming = importTemplates(await file.text());
    if (!confirm(`確認匯入 ${incoming.length} 筆範本並取代目前範本？`)) return;
    items = await saveTemplates(incoming);
    active = items[0]?.id || '';
    render();
    show();
    el('message').textContent = '匯入完成。';
  } catch (e) { el('message').textContent = String(e); }
};
init();
