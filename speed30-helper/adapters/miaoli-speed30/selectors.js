// 苗栗正式站 DOM 尚待實機核對。所有候選 selector 與安全框架走訪集中於此。
export const SELECTORS = {
  auth: [
    '#HomeIndex',
    '#WaitForSendToArchiveDetail',
    '#ToDoCaseHandling',
    '[data-speed-funcid="ToDoCaseHandling"]',
    '[data-speed-badge*="ToDoCount"]',
    '#ToDoGrid',
    '.ContentEditor',
    '.desktop-title'
  ],
  grid: [
    '#ToDoGrid',
    '.k-grid[data-role="grid"]',
    '.k-grid',
    'table[data-speed30-todo]'
  ],
  subject: [
    '[data-field="Subject"]:not(th)',
    '[name="Subject"]',
    '#Subject',
    '.document-subject',
    '#detailTitle'
  ],
  agency: [
    '[data-field="Sender"]:not(th)',
    '[name="Sender"]',
    '#Sender',
    '[data-field="SourceDepartment"]:not(th)',
    '[name="SourceDepartment"]'
  ],
  number: [
    '[data-field="DocNumber"]:not(th)',
    '[name="DocNumber"]',
    '#DocNumber'
  ],
  contentEditor: ['.ContentEditor'],
  // 候選 selector：創簽稿「公文本文」編輯區（與右欄簽核意見欄嚴格分流；苗栗正式站仍待實機核對 [!]）
  documentBody: {
    jdoc: ['textarea#input_elem', '#input_elem'],
    contentEditor: ['.ContentEditor[contenteditable="true"]', '.ContentEditor [contenteditable="true"]'],
    generic: [
      'textarea[name="Content"]',
      'textarea[data-field="Content"]',
      'textarea[data-field="Body"]',
      '[contenteditable="true"][data-field="Content"]',
      '[contenteditable="true"][data-field="Body"]',
      '#Body[contenteditable="true"]',
      'textarea#Body'
    ]
  },
  desktopTitle: ['.desktop-title'],
  opinion: [
    '#flow-opinion-input[contenteditable="true"]',
    '.comment-content .active textarea',
    '.comment-text-input textarea',
    '.comment-text-input[contenteditable="true"]',
    'textarea#txtMemo',
    'textarea[name="Opinion"]',
    '#Opinion',
    '[contenteditable="true"][data-field="Opinion"]',
    '#noteEditor',
    '#unit-opinion-input[contenteditable="true"]'
  ],
  opinionGroups: {
    flow: ['#flow-opinion-input[contenteditable="true"]'],
    docnetMemo: ['textarea#txtMemo', '#txtMemo'],
    comment: ['.comment-content .active textarea', '.comment-text-input textarea', '.comment-text-input[contenteditable="true"]'],
    docnetJdoc: ['textarea#input_elem', '#input_elem'],
    generic: ['textarea[name="Opinion"]', '#Opinion', '[contenteditable="true"][data-field="Opinion"]', '#noteEditor'],
    unit: ['#unit-opinion-input[contenteditable="true"]']
  },
  attachments: [
    '.attachment-list a',
    '[data-attachment-name]',
    'td[name="附件檔案"] a',
    'a[href*="/SPEED30/ODManagerFileIO/Download/"]',
    'a[href*="fileName="]'
  ],
  attachmentListItems: '.doc-item-info .doc-sub-list > li.doc-sub-list-item, .doc-sub-list.dropdown-menu > li.doc-sub-list-item',
  countersign: {
    form: ['#aspnetForm', 'form[action*="Countersign" i]', '#countersignPanel', '[data-speed-panel="countersign"]'],
    deptSelect: ['#ctl00_SubPlace_cdrpDept_drpCodeName', 'select[id*="cdrpDept" i]', 'select[name*="CountersignDept" i]'],
    leftList: ['#ctl00_SubPlace_dlReadUsr_LeftListBox', 'select[id*="LeftListBox" i]'],
    rightList: ['#ctl00_SubPlace_dlReadUsr_RightListBox', 'select[id*="RightListBox" i]', '#countersignUnits'],
    serial: ['#ctl00_SubPlace_rdoFlow', 'input[type="radio"][id*="rdoFlow" i]'],
    parallel: ['#ctl00_SubPlace_rdoSub', 'input[type="radio"][id*="rdoSub" i]']
  },
  // 候選 selector：苗栗正式站「送歸檔」按鈕與確認視窗 DOM 結構尚未實機驗證 [!]；
  // 已明確排除「決行歸檔註記」（DecisionArchiveNotes / form#NoteDecisionAndSendArchiveInfo），不得與送歸檔混用。
  archiveDialog: {
    sendTrigger: [
      'a[data-speed-id*="SendToArchive" i]',
      'button[data-speed-id*="SendToArchive" i]',
      'a[data-speed-action*="SendToArchive" i]',
      'button[data-speed-action*="SendToArchive" i]',
      'a[data-speed-id="SendArchive"]',
      'button[data-speed-id="SendArchive"]',
      'a[data-speed-action="SendArchive"]',
      'button[data-speed-action="SendArchive"]'
    ],
    form: [
      'form[id*="SendToArchive" i]',
      'form[action*="SendToArchive" i]',
      '[data-speed-dialog="send-to-archive"]'
    ],
    docNumber: [
      '#DocNumber',
      'input[name="DocNumber"]'
    ],
    classification: [
      '#ClassificationNumberIdentity',
      '#ClassificationNumberIdentityList',
      'input[name="ClassificationNumber"]'
    ],
    folder: [
      '#FolderNumber',
      'input[name="FolderNumber"]'
    ],
    retention: [
      '#RetentionPeriod',
      'input[name="RetentionPeriod"]'
    ],
    validationError: [
      '.field-validation-error',
      '.validation-summary-errors',
      '[data-archive-error]'
    ],
    submitButton: [
      'a[data-speed-control="SendToArchive"]',
      'button[data-speed-control="SendToArchive"]',
      'a[data-speed-id*="ConfirmSendToArchive" i]',
      'button[data-speed-id*="ConfirmSendToArchive" i]',
      'a[data-speed-control="Save"]',
      'button[data-speed-control="Save"]'
    ],
    requiredFlags: {
      classification: 'input[data-speed-id="RequiredClassificationNumber"]',
      folder: 'input[data-speed-id="RequiredFolderNumber"]'
    },
    loadingMasks: '#blockUI, .k-loading-mask'
  },
  masks: [
    'dialog[open]',
    '[role="dialog"]',
    '[role="alertdialog"]',
    '[aria-modal="true"]',
    '[aria-busy="true"]',
    '.k-overlay',
    '.k-loading-mask',
    '.modal-backdrop',
    '.ui-widget-overlay',
    '.blockOverlay',
    '.loading-mask',
    '.modal.show',
    'input[type="password"]'
  ].join(','),
  logout: [
    'form[action*="Login"]',
    '#loginForm',
    '.login-page',
    '#sessionScreen:not([hidden])'
  ]
};

export const first = (root, selectors) => selectors.map(s => root?.querySelector?.(s)).find(Boolean) || null;

export function isVisible(el, { ignoreAriaHidden = false } = {}) {
  if (!el?.isConnected) return false;
  if (el.closest?.('[hidden],[inert]')) return false;
  if (!ignoreAriaHidden && el.closest?.('[aria-hidden="true"]')) return false;
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
  const view = el.ownerDocument?.defaultView || globalThis;
  if (typeof view?.getComputedStyle !== 'function') return true;
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const css = view.getComputedStyle(node);
    if (!css) continue;
    if (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse' || css.opacity === '0' || css.contentVisibility === 'hidden') {
      return false;
    }
  }
  return true;
}

const ALLOWED_FRAME_PATH = /^\/(?:SPEED30|simulator\/SPEED30|file_system|docnet)\//i;
const LOGIN_PATH = /login|signin|openid/i;

export function isAllowedSameOriginFrame(childDoc, parentDoc) {
  if (!childDoc?.documentElement) return false;
  try {
    const childHref = String(childDoc.location?.href || '');
    if (childHref === 'about:blank' || childHref === 'about:srcdoc') return true;
    const parentOrigin = parentDoc?.location?.origin;
    const childOrigin = childDoc.location?.origin;
    if (parentOrigin && childOrigin && parentOrigin !== childOrigin) return false;
    const pathname = String(childDoc.location?.pathname || '');
    if (LOGIN_PATH.test(pathname)) return false;
    if (!pathname || pathname === '/') return true;
    return ALLOWED_FRAME_PATH.test(pathname);
  } catch {
    return false;
  }
}

export function walkSameOriginDocs(root = document, { visibleOnly = true, maxDepth = 5 } = {}) {
  const results = [];
  const seen = new Set();

  function visit(doc, depth, shown) {
    if (!doc || seen.has(doc) || depth > maxDepth) return;
    seen.add(doc);
    let path = '';
    try { path = String(doc.location?.pathname || ''); } catch { path = ''; }
    results.push({ doc, win: doc.defaultView || null, depth, path, visible: shown });
    let frames = [];
    try { frames = [...doc.querySelectorAll('iframe,frame')]; } catch { frames = []; }
    for (const frame of frames) {
      const frameVisible = shown && isVisible(frame);
      if (visibleOnly && !frameVisible) continue;
      let childDoc = null;
      try { childDoc = frame.contentDocument; } catch { childDoc = null; }
      if (!childDoc || !isAllowedSameOriginFrame(childDoc, doc)) continue;
      visit(childDoc, depth + 1, frameVisible);
    }
  }

  visit(root, 0, true);
  return results;
}
