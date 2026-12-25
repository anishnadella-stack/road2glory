'use strict';
(async function main() {
  IN.init();
  if (typeof TOUCH !== 'undefined') TOUCH.init();   // v38: on-screen controls on touchscreens
  if (typeof PERFHUD !== 'undefined') PERFHUD.init();   // developer overlay: ?perf=1 or the ` key
  // preload the player model at boot so no screen ever has to wait for it (or show stand-ins)
  if (typeof PM !== 'undefined' && typeof P3D !== 'undefined' && P3D.mode() !== '2d') PM.load();
  await SAVE.init();
  const flush = () => { if (SAVE.pendingAny()) SAVE.flush(); if (typeof FRSAVE !== 'undefined' && FRSAVE.pendingAny()) FRSAVE.flush(); };
  addEventListener('beforeunload', flush); addEventListener('pagehide', flush);   // iOS Safari never fires beforeunload
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  UI.render('<div class="title-screen"><div class="t-logo"><h1>ROAD TO<br>GLORY</h1><div class="t-sub">CONNECTING…</div></div></div>');
  const u = await ACCOUNT.init();
  if (ACCOUNT.err) return ACCOUNT.failScreen();
  const enter = async () => { await ACCOUNT.offerImport(); CAREER.title(); };
  if (u) enter(); else ACCOUNT.screen(enter);
})();
