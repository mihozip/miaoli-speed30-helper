(() => {
  if (globalThis.__speed30SchoolWebBooted) return;
  globalThis.__speed30SchoolWebBooted = true;
  import(chrome.runtime.getURL('adapters/miaoli-schoolweb/content.js')).catch(() => {});
})();
