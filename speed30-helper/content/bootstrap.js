(()=>{
  if(globalThis.__speed30HelperLoaded)return;globalThis.__speed30HelperLoaded=true;
  import(chrome.runtime.getURL('content/runtime.js')).catch(()=>{globalThis.__speed30HelperLoaded=false;});
})();
