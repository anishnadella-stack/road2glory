'use strict';
(async function main() {
  IN.init();
  await SAVE.init();
  addEventListener('beforeunload', () => { if (SAVE._pending) SAVE.write('auto', SAVE._pending); });
  CAREER.title();
})();
