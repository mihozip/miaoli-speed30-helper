// AI 擴充介面：預設完全關閉；依 AGENTS.md 資安規範僅允許本機模型端點（localhost / 127.0.0.1 / [::1]），禁止將真實公文送至外部雲端 AI。

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const REQUEST_TIMEOUT_MS = 120000;
const TASK_MAX_TOKENS = {
  auto: 300,
  opinion: 240,
  approval: 300,
  line: 220,
  countersign: 300,
  summary: 360,
  announcement: 380
};

export const AI_TASKS = {
  auto: {
    label: '智慧判斷（自動切換自行擬稿／核稿把關）',
    instruction: ''
  },
  opinion: {
    label: '擬辦意見建議（自行擬稿）',
    instruction: '你是「受文學校端」的承辦人，要寫給本校校長／主管核示的內部擬辦意見。請提出 2 至 3 則可直接填入公文系統的擬辦草稿（編號 1. 2. 3.，每則一至二句、句尾加句號，使用純文字，不要加 Markdown 星號或開場標題）。常用語氣範例：「擬依來文說明配合辦理，並於期限前完成填報後陳核。」「擬公告周知本校教職員工，文存查。」嚴禁使用「貴校」「本府」「請貴校」等來文機關口吻，也不可捏造未提供的日期、文號或法條。'
  },
  approval: {
    label: '主管核稿／批示（審查組長擬稿後判斷如擬或補充）',
    instruction: ''
  },
  summary: {
    label: '公文摘要與待辦分析',
    instruction: '請以「受文學校端」立場整理這份來文的重點摘要、本校待辦事項清單與重要期限提醒（使用純文字條列，不要使用 Markdown 粗體符號），僅依提供內容整理，未提供項目請註明「原函未載明」。'
  },
  countersign: {
    label: '建議會辦處室',
    instruction: '請以「受文學校端」立場，依臺灣國中小常見處室（教務處、學務處、總務處、輔導室、人事室、會計室）列出建議會辦處室與簡要理由（使用純文字條列），僅供承辦人參考。'
  },
  announcement: {
    label: '轉校網公告草稿',
    instruction: '請以「本校」立場改寫為適合學校網站最新消息的繁體中文純文字草稿（含公告標題、適用對象、重點說明與辦理期限，不要使用 Markdown 符號或 HTML 標籤，不要使用「貴校」「本府」等來文機關口吻）。'
  },
  line: {
    label: '轉 LINE 通知草稿',
    instruction: '請以「本校承辦處室」口吻整理為適合校內教職員 LINE 群組轉知的簡短重點通知草稿（純文字、控制在 180 字內、不要用「貴校」）。'
  }
};

export function assertLocalEndpoint(endpoint) {
  let url;
  try {
    url = new URL(String(endpoint || '').trim());
  } catch {
    throw Error('本機模型端點網址格式不正確');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw Error('本機模型端點僅支援 HTTP 或 HTTPS 協定');
  }
  if (!LOCAL_HOSTS.has(url.hostname.toLowerCase())) {
    throw Error('依專案資安規範僅允許本機模型端點（localhost / 127.0.0.1 / [::1]），禁止將公文傳送至外部 AI 服務');
  }
  if (url.username || url.password) {
    throw Error('端點網址不可包含帳號或密碼');
  }
  return url;
}

export function redactWithReport(rawText) {
  const hits = [];
  let text = String(rawText || '');
  const replaceCount = (regex, token, label) => {
    let count = 0;
    text = text.replace(regex, () => { count++; return token; });
    if (count > 0) hits.push({ label, count });
  };
  replaceCount(/\b[A-Z][12]\d{8}\b/g, '[身分證字號]', '身分證字號');
  replaceCount(/\b09\d{2}[-\s]?\d{3}[-\s]?\d{3}\b/g, '[手機號碼]', '手機號碼');
  replaceCount(/\b0\d{1,2}[-\s]?\d{6,8}(?:#\d{1,5})?\b/g, '[市話]', '市話號碼');
  replaceCount(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[電子郵件]', '電子郵件');
  replaceCount(/\b\d{10}\b/g, '[文號]', '10碼文號');
  replaceCount(/((?:承辦人|聯絡人|連絡人|姓名)[：:]\s*)[\u4e00-\u9fff]{2,4}/g, '$1[姓名]', '聯絡人姓名');
  return { redacted: text, hits };
}

export function redact(text) {
  return redactWithReport(text).redacted;
}

export function resolveAiMode({ task = 'auto', role = '文書人員', priorOpinions = [] } = {}) {
  const roleStr = String(role || '文書人員').trim();
  const isPrincipal = roleStr === '校長';
  const isSupervisor = isPrincipal || roleStr.includes('主任');
  const priorList = (Array.isArray(priorOpinions) ? priorOpinions : [])
    .map(s => String(s || '').trim())
    .filter(Boolean)
    .slice(0, 5);

  if (task === 'auto') {
    if (isSupervisor && priorList.length > 0) {
      return { effectiveTask: 'approval', mode: 'review', modeLabel: '主管核稿把關（已取得前手擬稿，將先審查再判斷如擬或補充）', priorList, isSupervisor, isPrincipal };
    }
    return {
      effectiveTask: 'opinion',
      mode: 'draft',
      modeLabel: isSupervisor
        ? '自行擬稿（目前無前手組長擬稿，將直接產出擬辦草稿）'
        : '自行擬稿（依承辦職務產出擬辦草稿）',
      priorList,
      isSupervisor,
      isPrincipal
    };
  }
  if (task === 'approval') {
    return {
      effectiveTask: 'approval',
      mode: 'review',
      modeLabel: priorList.length > 0
        ? '主管核稿把關（已取得前手擬稿，將先審查再判斷如擬或補充）'
        : '主管核稿／批示（尚未提供前手擬稿，建議先貼上組長擬辦文字以利精準審查）',
      priorList,
      isSupervisor,
      isPrincipal
    };
  }
  return {
    effectiveTask: AI_TASKS[task] ? task : 'opinion',
    mode: 'other',
    modeLabel: (AI_TASKS[task] || AI_TASKS.opinion).label,
    priorList,
    isSupervisor,
    isPrincipal
  };
}

export function extractDraftOptions(aiText) {
  const lines = String(aiText || '').replace(/\r\n/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
  const options = [];
  let inDraftSection = !lines.some(l => /^【建議批示|【批示草稿|【建議擬辦/.test(l));
  for (const line of lines) {
    if (/^【核稿判斷|【審查判斷/.test(line)) {
      inDraftSection = false;
      continue;
    }
    if (/^【建議批示|【批示草稿|【建議擬辦/.test(line)) {
      inDraftSection = true;
      continue;
    }
    if (!inDraftSection) continue;
    const m = line.match(/^(?:[1-3][\.\)、]|[-•])\s*(.+)$/);
    if (!m) continue;
    const cleaned = m[1].replace(/^[（(](?:主任|校長|補充|如擬|修正|批示)[）)]\s*/g, '').trim();
    if (cleaned.length >= 2 && !options.includes(cleaned)) {
      options.push(cleaned);
      if (options.length >= 3) break;
    }
  }
  return options;
}

export function buildPromptPayload({ task = 'auto', role = '文書人員', subject = '', agency = '', deadline = '', body = '', priorOpinions = [] } = {}) {
  const roleStr = String(role || '文書人員').trim();
  const resolved = resolveAiMode({ task, role: roleStr, priorOpinions });
  const spec = AI_TASKS[resolved.effectiveTask] || AI_TASKS.opinion;
  let instruction = spec.instruction;

  if (resolved.effectiveTask === 'approval') {
    const signExample = resolved.isPrincipal
      ? '「如擬。」或「准予辦理。」'
      : '「如擬，陳請核示。」或「如擬。」';
    instruction = resolved.priorList.length > 0
      ? `你是「受文學校端」的${roleStr}，正在核閱前手承辦組長的擬辦內容。請務實比對「來文主要要求（填報、派員、公告、會辦、存查）」與「前手組長擬辦」是否吻合，再依下列精簡格式輸出純文字（嚴禁 Markdown 星號或括號職稱、嚴禁使用「貴校」「本府」）：
【核稿判斷】一句話說明判斷結果：只要前手組長擬辦已涵蓋來文主要動作且方向正確（含提前完成之合理期程），應優先寫「建議可直接如擬（簡述理由）」，切勿過度吹毛求疵；僅在有明顯遺漏或錯誤時（例如來文要求限期填報或派員，但組長只寫存查），才寫「建議補充／修正：（指出具體缺漏）」。
【建議批示】提供 2 至 3 則可直接填入公文欄的簡短批示（編號 1. 2. 3.）：若判定可如擬，第 1 則請直接給精簡同意批示（例如${signExample}），第 2、3 則給一句精要提醒；若判定有遺漏，第 1 則請直接給修正或補充指示（切勿盲目寫如擬）。`
      : `你是「受文學校端」的${roleStr}。因目前尚未提供組長擬辦內容，請先提醒核對前手擬辦，再依以下格式輸出純文字（嚴禁 Markdown 星號、嚴禁「貴校」「本府」）：
【核稿判斷】尚未讀取到前手組長擬辦文字，請先核對原畫面簽辦內容後再決定如擬或補充。
【建議批示】提供 2 至 3 則簡短主管批示參考（編號 1. 2. 3.，例如${signExample}及依限辦理提醒）。`;
  }

  const raw = [
    `承辦／審核職務：${roleStr.slice(0, 30)}`,
    `自動判定模式：${resolved.modeLabel}`,
    resolved.priorList.length ? `前手／組長已擬辦意見：${resolved.priorList.join('；').slice(0, 400)}` : '',
    subject ? `公文主旨：${String(subject).slice(0, 400)}` : '',
    agency ? `來文機關：${String(agency).slice(0, 120)}` : '',
    deadline ? `辦理期限：${String(deadline).slice(0, 60)}` : '',
    body ? `說明摘錄：${String(body).slice(0, 900)}` : ''
  ].filter(Boolean).join('\n');
  const { redacted, hits } = redactWithReport(raw);
  return {
    task: resolved.effectiveTask,
    requestedTask: task,
    mode: resolved.mode,
    modeLabel: resolved.modeLabel,
    taskLabel: spec.label,
    system: '你是臺灣國民中小學（受文學校端）的資深行政文書助手。請一律使用繁體中文與臺灣學校行政公文用語（以「本校」「擬請」「擬依限」「如擬」「陳核」「存查」等學校內部立場撰寫），絕對不可扮演來文機關，也絕不可出現「貴校」「本府」「請貴校」等來文機關用語；一律輸出乾淨純文字，不要使用 Markdown 粗體星號（**）或標題符號（#），只產出供人工核對之建議草稿。',
    user: `${instruction}\n\n以下為已去識別化之來文與簽辦摘要：\n${redacted}`,
    redactedPreview: redacted,
    redactedHits: hits
  };
}

export class DisabledProvider {
  async testConnection() {
    throw Error('AI 功能預設關閉');
  }
  async suggest() {
    throw Error('AI 功能預設關閉');
  }
}

export class LocalProvider {
  constructor(endpoint, { protocol = 'ollama', model = 'gemma3:4b', token = '' } = {}) {
    const parsed = assertLocalEndpoint(endpoint);
    this.baseUrl = parsed.href.replace(/\/+$/, '');
    this.protocol = protocol === 'openai-local' ? 'openai-local' : 'ollama';
    this.model = String(model || '').trim() || 'gemma3:4b';
    this.token = String(token || '').trim();
  }

  headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this.token) h.Authorization = `Bearer ${this.token}`;
    return h;
  }

  async testConnection(fetchImpl = globalThis.fetch) {
    if (typeof fetchImpl !== 'function') throw Error('找不到 fetch 介面');
    const path = this.protocol === 'openai-local'
      ? (this.baseUrl.endsWith('/v1') ? '/models' : '/v1/models')
      : '/api/tags';
    const url = `${this.baseUrl}${path}`;
    assertLocalEndpoint(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetchImpl(url, { method: 'GET', headers: this.headers(), signal: controller.signal });
      if (!res.ok) throw Error(`本機模型服務回應 HTTP ${res.status}`);
      const json = await res.json();
      const models = this.protocol === 'openai-local'
        ? (json?.data || []).map(m => m.id).filter(Boolean)
        : (json?.models || []).map(m => m.name).filter(Boolean);
      return { ok: true, protocol: this.protocol, endpoint: this.baseUrl, models: models.slice(0, 20) };
    } finally {
      clearTimeout(timer);
    }
  }

  async suggest(input, fetchImpl = globalThis.fetch) {
    if (typeof fetchImpl !== 'function') throw Error('找不到 fetch 介面');
    const payload = typeof input === 'string'
      ? buildPromptPayload({ task: 'opinion', subject: input })
      : buildPromptPayload(input);
    if (!payload.redactedPreview.trim()) throw Error('缺少可分析的公文摘要內容');

    const isOpenAi = this.protocol === 'openai-local';
    const path = isOpenAi
      ? (this.baseUrl.endsWith('/v1') ? '/chat/completions' : '/v1/chat/completions')
      : '/api/chat';
    const url = `${this.baseUrl}${path}`;
    assertLocalEndpoint(url);

    const maxTokens = TASK_MAX_TOKENS[payload.task] || 260;
    const requestBody = isOpenAi
      ? {
        model: this.model,
        temperature: 0.25,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: payload.system },
          { role: 'user', content: payload.user }
        ]
      }
      : {
        model: this.model,
        stream: false,
        keep_alive: '15m',
        options: {
          temperature: 0.25,
          num_ctx: 2048,
          num_predict: maxTokens
        },
        messages: [
          { role: 'system', content: payload.system },
          { role: 'user', content: payload.user }
        ]
      };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });
      if (!res.ok) throw Error(`本機模型呼叫失敗（HTTP ${res.status}）`);
      const data = await res.json();
      const rawContent = isOpenAi
        ? String(data?.choices?.[0]?.message?.content || '').trim()
        : String(data?.message?.content || data?.response || '').trim();
      const content = rawContent.replace(/\*\*(.*?)\*\*/g, '$1').replace(/^#+\s*/gm, '').trim();
      if (!content) throw Error('本機模型未回傳有效文字內容');
      return {
        ok: true,
        isDraft: true,
        provider: this.protocol,
        model: this.model,
        task: payload.task,
        mode: payload.mode,
        modeLabel: payload.modeLabel,
        taskLabel: payload.taskLabel,
        label: `AI 建議草稿（${payload.mode === 'review' ? '核稿把關' : payload.taskLabel}｜本機 ${this.model}）`,
        content,
        options: extractDraftOptions(content),
        redactedHits: payload.redactedHits
      };
    } catch (err) {
      if (err?.name === 'AbortError' || /aborted/i.test(String(err?.message || err || ''))) {
        throw Error(`本機模型回應超過 ${Math.round(REQUEST_TIMEOUT_MS / 1000)} 秒已中止；純 CPU 電腦初次載入模型較慢，請再試一次或改用較輕量模型。`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createProvider(settings = {}, token = '') {
  if (!settings?.aiEnabled) return new DisabledProvider();
  return new LocalProvider(settings.aiEndpoint || 'http://127.0.0.1:11434', {
    protocol: settings.aiProtocol || 'ollama',
    model: settings.aiModel || 'gemma3:4b',
    token
  });
}
