// 苗栗正式站 DOM 尚待實機核對。所有候選 selector 集中於此。
export const SELECTORS={
  auth:['[data-speed-funcid="ToDoCaseHandling"]','[data-speed-badge*="ToDoCount"]','#ToDoGrid'],
  grid:['#ToDoGrid','.k-grid[data-role="grid"]','.k-grid','table[data-speed30-todo]'],
  subject:['[data-field="Subject"]','[name="Subject"]','#Subject','.document-subject','#detailTitle'],
  opinion:['textarea[name="Opinion"]','#Opinion','[contenteditable="true"][data-field="Opinion"]','#noteEditor'],
  agency:['[data-field="Sender"]','[name="Sender"]','#Sender'],
  attachments:['.attachment-list a','[data-attachment-name]'],
  logout:['form[action*="Login"]','#loginForm','.login-page','#sessionScreen:not([hidden])']
};
export const first=(root,selectors)=>selectors.map(s=>root.querySelector(s)).find(Boolean)||null;
