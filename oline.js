'use strict';
// =====================================================================
//  OFFENSIVE LINE career position (LT / LG / C / RG / RT)
//  Registers OL with every position table the career uses, plus its stats, grades and drills.
//  Live play is in engine.js (userLineman / updateBlocks): you block a real assignment each snap.
// =====================================================================
POSITIONS.OL = { name: 'Offensive Lineman', role: 'OL', key: ['PBK', 'RBK', 'STR', 'AWR', 'AGI', 'ACC', 'STA', 'SPD'], w: { PBK: 0.3, RBK: 0.27, STR: 0.18, AWR: 0.12, AGI: 0.05, ACC: 0.04, STA: 0.02, SPD: 0.02 }, ht: "6'5\"", wt: 310 };
ARCHETYPES.OL = [
  { id: 'passpro', name: 'Pass Protector', d: 'Quick feet and long arms. Keeps the pocket clean.', b: { PBK: 5, AGI: 3, AWR: 2, RBK: -2 }, ab: { name: 'Anchor', d: 'Rushers shed your block less often in pass pro', fx: 'anchor' } },
  { id: 'grader', name: 'Road Grader', d: 'Mauler in the run game. Moves people off the ball.', b: { RBK: 5, STR: 5, PBK: -2, AGI: -2 }, ab: { name: 'Mauler', d: 'More pancakes on run plays', fx: 'mauler' } },
  { id: 'athletic', name: 'Agile', d: 'Gets to the second level and pulls on power and counter.', b: { AGI: 5, ACC: 4, SPD: 3, STR: -3 }, ab: { name: 'Pull Specialist', d: 'Faster to the second level', fx: 'pull' } },
];
OFF_POS.push('OL');
USER_SLOT.OL = 'LT';
POS_AWARDS.OL = 'Outland Trophy';
DECLINE.OL = 32;
NFLM.TOP_SHARE.OL = 0.095;
ROSTERS.POS_GROUP.OL = null;
DEPTH.ROLE.OL = [5, 7];
ARCADE.REPS.OL = { title: 'PASS SET · MIRROR THE RUSHER', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'], n: 14, win: 0.9, label: 'SET', sub: 'Mirror the rusher: match each key as it lights up. Space = punch.' };
BATTLE.COMP.OL = { title: 'ONE-ON-ONES · WIN 7 OF 9', type: 'sequence', keys: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'], n: 9, win: 0.78, goal: 7, unit: 'reps', line: 'Pass-pro one-on-ones against the starting ends. Nine reps. Give up more than two and you\'re a backup.' };
const OLINE = {
  SLOTS: ['LT', 'LG', 'C', 'RG', 'RT'],
  NAMES: { LT: 'Left Tackle', LG: 'Left Guard', C: 'Center', RG: 'Right Guard', RT: 'Right Tackle' },
  // a real player's database position → his spot on the line
  assign(C, dbPos) { C.player.olSlot = { OT: 'LT', LT: 'LT', RT: 'RT', OG: 'LG', LG: 'LG', RG: 'RG', C: 'C', OL: 'LG' }[dbPos] || 'LT'; },
};
(function () {
  const fake = CAREER.fakeStats, line = CAREER.statLine, grade = CAREER.statGrade;
  CAREER.fakeStats = function (pos, g) {
    if (pos !== 'OL') return fake.call(this, pos, g);
    const n = (g - 55) / 10, r = (a, b) => Math.max(0, Math.round(a + U.gauss() * b));
    return { snaps: r(62, 6), pancakes: r(1.4 + n * 0.8, 1), keyBlocks: r(5 + n * 1.5, 2), sacksAllowed: U.chance(Math.max(0.02, 0.16 - n * 0.06)) ? 1 : 0, pressAllowed: r(Math.max(0, 1.3 - n * 0.4), 0.8) };
  };
  CAREER.statLine = function (pos, s) {
    if (pos !== 'OL') return line.call(this, pos, s); if (!s) return '';
    const n = (k) => s[k] || 0; return `${n('snaps')} snaps · ${n('pancakes')} pancakes · ${n('keyBlocks')} key blocks · ${n('sacksAllowed')} sacks allowed · ${n('pressAllowed')} pressures`;
  };
  CAREER.statGrade = function (pos, s) {
    if (pos !== 'OL') return grade.call(this, pos, s);
    const n = (k) => s[k] || 0, snaps = Math.max(1, n('snaps'));
    return U.clamp(Math.round(58 + (n('pancakes') * 6 + n('keyBlocks') * 1.6 - n('sacksAllowed') * 14 - n('pressAllowed') * 4) * 60 / snaps), 0, 100);
  };
})();
