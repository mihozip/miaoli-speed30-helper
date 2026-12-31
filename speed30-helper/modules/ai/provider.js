export class DisabledProvider{async suggest(){throw Error('AI 功能預設關閉');}}
export class LocalProvider{constructor(endpoint){const u=new URL(endpoint);if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('僅允許本機模型端點');this.endpoint=u.href;}async suggest(text){throw Error('本機模型介接尚待使用者設定及明確授權');}}
export function redact(text){return String(text||'').replace(/\b[A-Z][12]\d{8}\b/g,'[身分證字號]').replace(/09\d{8}/g,'[電話]').replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[電子郵件]');}
