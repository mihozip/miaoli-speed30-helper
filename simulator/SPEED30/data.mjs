// 所有機關、文號及主旨皆為離線測試而虛構，不含正式公文資料。
export const categories = ['一般行政', '教學活動', '學生事務', '校園安全', '總務採購', '人事業務'];
export const decisionLevels = ['校長', '主任', '組長'];
export const consultationUnits = ['教務處', '學務處', '總務處', '輔導室', '人事室', '會計室'];
const subjects = [
  '星空閱讀週虛構活動規劃', '校園植栽觀察紀錄示範', '圖書角布置意見徵集',
  '午間故事活動示範通知', '虛構運動會場地配置', '教室節能宣導素材測試',
  '學生作品展示流程演練', '模擬校外教學行前提醒', '數位學習設備盤點練習',
  '校園雨水花園提案示例', '藝文走廊展覽安排測試', '閱讀志工研習模擬通知',
  '健康飲水宣導資料測試', '虛構資訊安全演練', '午餐菜單意見調查示範',
  '校園無障礙路線檢視練習', '教師共備活動模擬邀請', '圖書借閱流程改善範例',
  '虛構文具採購需求盤點', '社團成果分享會示例', '校園防災地圖測試討論',
  '輔導資源介紹示範', '虛構檔案整理作業提醒', '學期行事曆核對練習'
];
const agencies = ['虛構星河教育中心', '虛構青杉學習協會', '虛構晨光行政室', '虛構雲朵活動處'];
const statuses = ['待辦', '待會辦', '待決行', '待歸檔'];

export function localISO(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function makeDocuments(today = new Date()) {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return subjects.map((subject, index) => {
    const received = new Date(base);
    received.setDate(base.getDate() - (index % 8) - 1);
    const deadline = new Date(base);
    deadline.setDate(base.getDate() + [-3, 0, 2, 6, 12, 20][index % 6]);
    const status = statuses[index % statuses.length];
    const id = `SIM-${String(index + 1).padStart(4, '0')}`;
    return {
      id,
      number: `虛測字第${String(index + 1).padStart(5, '0')}號`,
      agency: agencies[index % agencies.length],
      subject,
      received: localISO(received),
      deadline: index === 23 ? '' : localISO(deadline),
      status,
      category: categories[index % categories.length],
      caseNumber: `模擬案次-${String((index % 5) + 1).padStart(2, '0')}`,
      decisionLevel: decisionLevels[index % decisionLevels.length],
      consultation: status === '待會辦' ? [consultationUnits[index % consultationUnits.length]] : [],
      note: '',
      attachments: index % 3 === 0 ? [] : [
        { name: `${id}-示範說明.txt`, size: '1 KB', type: '文字檔' },
        ...(index % 4 === 0 ? [{ name: `${id}-活動清單.txt`, size: '1 KB', type: '文字檔' }] : [])
      ],
      summary: `這是一筆完全虛構的「${subject}」公文，用於離線介面與流程測試。請勿作為正式行政資料。`
    };
  });
}
