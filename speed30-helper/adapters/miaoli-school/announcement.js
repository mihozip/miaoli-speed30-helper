// 苗栗校網後台欄位尚未取得授權環境證據。僅宣告介接邊界，不自動發布。
export function schoolAnnouncementAdapter(){return {supported:false,reason:'苗栗校網後台欄位待實機驗證',publish(){throw Error('不支援自動發布公告');}};}
