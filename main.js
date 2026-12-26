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
  // v52: a hidden tab pauses a live career play (the browser has already stopped drawing it; this way the player comes
  // back to the pause menu instead of being dropped into the middle of the snap) and suspends the audio graph and the
  // booth's speech so the crowd isn't roaring in a background tab; both pick up where they were on return
  document.addEventListener('visibilitychange', () => {
    try {
      if (document.hidden) {
        const M = typeof MATCH !== 'undefined' ? MATCH : null, el = document.getElementById('match');
        if (M && M.S && !M.S.over && M.S.phase === 'live' && !M.paused && M.M && !M.M.simGame && el && !el.classList.contains('hidden') && typeof M.pause === 'function') M.pause();
        if (typeof AUDIO !== 'undefined' && AUDIO.ctx && AUDIO.ctx.state === 'running') { AUDIO._bgSusp = true; AUDIO.ctx.suspend(); }
        if (typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking) { speechSynthesis.pause(); AUDIO._bgSpeech = true; }
      } else {
        if (typeof AUDIO !== 'undefined' && AUDIO._bgSusp && AUDIO.ctx) { AUDIO._bgSusp = false; AUDIO.ctx.resume(); }
        if (typeof AUDIO !== 'undefined' && AUDIO._bgSpeech) { AUDIO._bgSpeech = false; try { speechSynthesis.resume(); } catch (e) { } }
      }
    } catch (e) { console.warn('visibility handling', e); }
  });
  UI.render('<div class="title-screen"><div class="t-logo"><h1>ROAD TO<br>GLORY</h1><div class="t-sub">CONNECTING…</div></div></div>');
  const u = await ACCOUNT.init();
  if (ACCOUNT.err) return ACCOUNT.failScreen();
  const enter = async () => { await ACCOUNT.offerImport(); CAREER.title(); };
  if (u) enter(); else ACCOUNT.screen(enter);
})();
