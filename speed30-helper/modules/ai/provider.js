// AI 擴充介面：預設完全關閉；依 AGENTS.md 資安規範僅允許本機模型端點（localhost / 127.0.0.1 / [::1]），禁止將真實公文送至外部雲端 AI。

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const REQUEST_TIMEOUT_MS = 120000;
const TASK_MAX_TOKENS = {
  opinion: 220,
  approval: 160,
  line: 220,
  countersign: 300,
  summary: 360,
  announcement: 380
};

export const AI_TASKS = {
  opinion: {
    label: '擬辦意見建議',
    instruction: '你是「受文學校端」的承辦人，要寫給本校校長／主管核示的內部擬辦意見。請提出 2 至 3 則可直接填入公文系統的擬辦草稿（編號 1. 2. 3.，每則一至二句、句尾加句號，使用純文字，不要加 Markdown 星號或開場標題）。常用語氣範例：「擬依來文說明配合辦理，並於期限前完成填報後陳核。」「擬公告周知本校教職員工，文存查。」嚴禁使用「貴校」「本府」「請貴校」等來文機關口吻，也不可捏造未提供的日期、文號或法條。'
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
  },
  approval: {
    label: '主管核稿／批示（如擬或補充）',
    instruction: '你是「受文學校端」的主任或校長，前手承辦組長已經擬辦過本案。請勿重寫整段承辦擬辦！請提供 2 至 3 則簡短實用的核稿／批示草稿（編號 1. 2. 3.，使用純文字，不要加 Markdown 星號）：第 1 則給最精簡的同意批示（主任用「如擬，陳請核示。」或「如擬。」；校長用「如擬。」或「准予辦理。」）；第 2、3 則針對前手擬辦或辦理期限提供一句精要補充或提醒（例如提醒依限回報、留意經費或會辦處室）。嚴禁出現「貴校」「本府」等來文機關口吻。'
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

export function buildPromptPayload({ task = 'opinion', role = '文書人員', subject = '', agency = '', deadline = '', body = '', priorOpinions = [], reviewMode = false } = {}) {
  const roleStr = String(role || '文書人員').trim();
  const isPrincipal = roleStr === '校長';
  const isSupervisor = isPrincipal || roleStr.includes('主任');
  const priorList = (Array.isArray(priorOpinions) ? priorOpinions : []).map(s => String(s || '').trim()).filter(Boolean).slice(0, 5);
  const useReviewPrompt = task === 'approval' || (task === 'opinion' && isSupervisor && (reviewMode || priorList.length > 0));
  const spec = useReviewPrompt ? AI_TASKS.approval : (AI_TASKS[task] || AI_TASKS.opinion);
  const instruction = useReviewPrompt
    ? (isPrincipal
      ? '你是「受文學校端」的校長，前手處室與主任已完成擬辦與核稿。請勿重寫承辦擬辦，直接提供 2 至 3 則簡潔批示草稿（編號 1. 2. 3.，純文字，不要加括號職稱或 Markdown 星號）：第 1 則為精簡決行批示（例如「如擬。」或「准予辦理。」）；第 2、3 則針對期限、安全或經費給一句簡短叮囑。嚴禁出現「貴校」「本府」。'
      : `你是「受文學校端」的${roleStr}，前手承辦組長已經擬辦過本案。請勿重寫承辦擬辦，直接提供 2 至 3 則簡潔核稿草稿（編號 1. 2. 3.，純文字，不要加括號職稱或 Markdown 星號）：第 1 則為精簡同意轉陳（例如「如擬，陳請核示。」或「如擬。」）；第 2、3 則針對組長擬辦或辦理期限提供一句精要補充提醒（如提醒依限回報、留意細節或會辦處室）。嚴禁出現「貴校」「本府」。`)
    : spec.instruction;
  const raw = [
    `承辦／審核職務：${roleStr.slice(0, 30)}`,
    useReviewPrompt ? '處理階段：主管核稿／批示（前手承辦人已擬辦，以「如擬」或精要補充為主）' : '',
    priorList.length ? `前手／組長已擬辦意見：${priorList.join('；').slice(0, 400)}` : '',
    subject ? `公文主旨：${String(subject).slice(0, 400)}` : '',
    agency ? `來文機關：${String(agency).slice(0, 120)}` : '',
    deadline ? `辦理期限：${String(deadline).slice(0, 60)}` : '',
    body ? `說明摘錄：${String(body).slice(0, 900)}` : ''
  ].filter(Boolean).join('\n');
  const { redacted, hits } = redactWithReport(raw);
  return {
    task: useReviewPrompt && task === 'opinion' ? 'approval' : task,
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
        taskLabel: payload.taskLabel,
        label: `AI 建議草稿（本機 ${this.model}，請人工核對）`,
        content,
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
