
(()=>{
  let sent=false, tries=0;
  function auth(){
    const html=document.documentElement?.innerHTML||"";
    return !!(
      document.querySelector('[data-speed-funcid="ToDoCaseHandling"]') ||
      document.querySelector('[data-speed-badge*="ToDoCount"]') ||
      document.querySelector("#ToDoGrid") ||
      /CaseHandlingWaitForAccept|ToDoCaseHandling|data-speed-funcid/i.test(html)
    );
  }
  function check(){
    if(sent) return true;
    tries++;
    if(auth()){
      sent=true;
      chrome.runtime.sendMessage({type:"SPEED30_AUTH_VISIT",path:location.pathname}).catch(()=>{});
      return true;
    }
    return false;
  }
  if(check()) return;
  const t=setInterval(()=>{ if(check()||tries>=10) clearInterval(t); },1500);
})();
