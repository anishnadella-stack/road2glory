'use strict';
// =====================================================================
//  STORY POOL — weighted random decision events (no repeats within a window)
//  lvl: 'hs' | 'col' | 'any'.  Each choice's fx returns a short result line.
// =====================================================================
const FX = {
  life(C, k, v) { C.life[k] = (C.life[k] || 0) + v; },
  sp(C, v) { C.player.sp += v; },
  attr(C, k, v) { C.player.ratings[k] = U.clamp((C.player.ratings[k] || 50) + v, 25, 99); },
  film(C, v) { C.week.filmBoost = (C.week.filmBoost || 0) + v; },
  chem(C, v) { if (C.level === 'nfl' && C.pro) C.pro.chem = U.clamp((C.pro.chem || 50) + v, 0, 100); else if (C.level === 'college' && C.col) C.col.chem = U.clamp((C.col.chem || 50) + v, 0, 100); else C.chem = U.clamp((C.chem || 50) + v, 0, 100); },
  nil(C, v) { if (C.col) { if (v > 0) C.col.nil = (C.col.nil || 0) + v; C.col.cash = (C.col.cash || 0) + (v > 0 ? v * (1 - NIL_TAX) : v); } },
  school(C, abbr, v) { const s = C.recruit && C.recruit.schools[abbr]; if (s) s.interest = U.clamp(s.interest + v, 0, 100); },
  posAttr(C) { const k = POSITIONS[C.player.pos].key; return k[U.randi(0, Math.min(5, k.length - 1))]; },
  money(v) { return '$' + v.toLocaleString(); },
};
const isPos = (C, ...ps) => ps.includes(C.player.pos);
const reachSchool = (C) => { // a school a level or two above you that is watching
  const st = C.player.stars; const list = SCHOOLS.filter((s) => s.p - 1 >= st && s.p - 1 <= st + 2 && !C.recruit.schools[s.abbr].offered);
  return list.length ? U.pick(list) : U.pick(SCHOOLS);
};

const STORY_POOL = [
  // ---------------- HIGH SCHOOL ----------------
  { id: 'hs_camp', lvl: 'hs', t: 'SATELLITE CAMP INVITE', setup: (C) => ({ s: reachSchool(C) }), b: (C, X) => `${X.s.name}'s staff is running a one-day camp at a St. Louis high school this Sunday. Coaches will be timing, measuring and running drills. Coaches at bigger programs offer kids they've seen in person.`,
    c: [{ t: 'Go and compete (−energy)', fx: (C, X) => { FX.school(C, X.s.abbr, 12); FX.life(C, 'energy', -8); return X.s.name + ' interest +12'; } }, { t: 'Rest up for Friday', fx: (C) => { FX.life(C, 'energy', 8); return 'Energy +8'; } }] },
  { id: 'hs_hudl', lvl: 'hs', t: 'HIGHLIGHT TAPE', b: () => 'Your Hudl highlight tape is three weeks old. A cleaner cut with your best senior snaps up front could reach more coaching staffs.',
    c: [{ t: 'Spend Sunday editing it', fx: (C) => { CAREER.bumpAll(3); FX.life(C, 'energy', -4); return 'All schools +3 interest'; } }, { t: 'Let the games speak', fx: (C) => { FX.life(C, 'energy', 4); return 'Energy +4'; } }] },
  { id: 'hs_extra', lvl: 'hs', t: 'STAY AFTER PRACTICE?', b: () => 'Your position coach offers 30 extra minutes on footwork every day this week.',
    c: [{ t: 'Every day (play the drill)', arcade: 'EXTRA REPS', fx: (C, X, sc) => { FX.life(C, 'energy', -4); return sc >= 70 ? 'The coach is impressed.' : 'Work to do.'; } }, { t: 'Two days', fx: (C) => { FX.sp(C, 1); return '+1 SP'; } }, { t: 'Pass — body needs rest', fx: (C) => { FX.life(C, 'energy', 6); return 'Energy +6'; } }] },
  { id: 'hs_party', lvl: 'hs', t: 'FRIDAY NIGHT PARTY', b: () => 'After the game, half the senior class is heading to a party in Chesterfield.',
    c: [{ t: 'Go for a bit', fx: (C) => { if (U.chance(0.25)) { FX.life(C, 'coachTrust', -8); FX.life(C, 'brand', -4); return 'A photo of you got around. Coach Trust −8'; } FX.life(C, 'brand', 3); FX.life(C, 'energy', -5); return 'Fun night. Brand +3'; } }, { t: 'Head home', fx: (C) => { FX.life(C, 'energy', 6); return 'Energy +6'; } }] },
  { id: 'hs_ankle', lvl: 'hs', t: 'TWEAKED ANKLE', b: () => 'You rolled your ankle in Tuesday practice. The trainer says it is mild.',
    c: [{ t: 'Sit out practice, ice it', fx: (C) => { FX.life(C, 'energy', 10); FX.life(C, 'coachTrust', -2); return 'Energy +10'; } }, { t: 'Tape it and push through', fx: (C) => { if (U.chance(0.3)) { FX.attr(C, 'AGI', -2); FX.life(C, 'energy', -10); return 'It flared up. AGI −2'; } FX.sp(C, 2); FX.life(C, 'coachTrust', 4); return 'Toughness noticed. +2 SP, Trust +4'; } }] },
  { id: 'hs_locker', lvl: 'hs', t: 'LOCKER ROOM BEEF', b: () => 'Two seniors are arguing about playing time and the room is splitting.',
    c: [{ t: 'Step in and squash it', fx: (C) => { FX.life(C, 'coachTrust', 6); return 'Leadership. Coach Trust +6'; } }, { t: 'Stay out of it', fx: () => 'Nothing changes.' }, { t: 'Back your friend', fx: (C) => { FX.life(C, 'coachTrust', -4); return 'Coach Trust −4'; } }] },
  { id: 'hs_act', lvl: 'hs', t: 'ACT RETAKE', b: () => 'The next ACT is Saturday. A higher score opens doors at academic schools like Northwestern, Stanford, Vanderbilt and Notre Dame.',
    c: [{ t: 'Study and retake', fx: (C) => { FX.life(C, 'gpa', 0.06); FX.life(C, 'energy', -6); for (const s of SCHOOLS) if (s.ac >= 5) FX.school(C, s.abbr, 5); return 'Academic schools +5 interest'; } }, { t: 'Keep your score', fx: () => 'No change.' }] },
  { id: 'hs_trash', lvl: 'hs', t: 'CALLED OUT ONLINE', b: () => "A rival senior posts that you're overrated and 'all hype.'",
    c: [{ t: 'Clap back', fx: (C) => { FX.life(C, 'brand', 6); FX.life(C, 'coachTrust', -5); return 'Brand +6, Coach Trust −5'; } }, { t: 'Screenshot it for motivation', fx: (C) => { FX.film(C, 3); return '+3 AWR next game'; } }] },
  { id: 'hs_youth', lvl: 'hs', t: 'YOUTH CAMP', b: () => 'CBC is hosting a youth football camp. The coaches want varsity seniors as counselors.',
    c: [{ t: 'Volunteer', fx: (C) => { FX.life(C, 'brand', 4); FX.life(C, 'coachTrust', 4); FX.life(C, 'energy', -5); return 'Brand +4, Trust +4'; } }, { t: 'Not this time', fx: () => 'No change.' }] },
  { id: 'hs_switch', lvl: 'hs', t: 'SPECIAL TEAMS ASK', b: () => 'Coach wants you on the kickoff coverage unit this week.',
    c: [{ t: '"Whatever helps us win."', fx: (C) => { FX.life(C, 'coachTrust', 7); FX.life(C, 'energy', -6); return 'Coach Trust +7'; } }, { t: 'Ask to stay fresh', fx: (C) => { FX.life(C, 'coachTrust', -3); return 'Coach Trust −3'; } }] },
  { id: 'hs_nutrition', lvl: 'hs', t: 'NUTRITION PLAN', b: () => 'The strength coach hands out a meal plan. Fewer drive-thrus, more protein.',
    c: [{ t: 'Commit to it', fx: (C) => { FX.attr(C, 'STR', 1); FX.life(C, 'energy', 6); return 'STR +1, Energy +6'; } }, { t: 'Eh', fx: () => 'No change.' }] },
  { id: 'hs_lunch', lvl: 'hs', t: 'COACH AT LUNCH', setup: (C) => ({ s: CAREER.topSchools(3)[U.randi(0, 2)].s }), b: (C, X) => `An assistant from ${X.s.name} is in the CBC front office today asking teachers about your character and grades.`,
    c: [{ t: 'Go introduce yourself', fx: (C, X) => { const v = C.life.gpa >= 3 ? 8 : 3; FX.school(C, X.s.abbr, v); return X.s.name + ' interest +' + v + (v < 8 ? ' (grades held you back)' : ''); } }, { t: 'Keep your head down', fx: (C, X) => { FX.school(C, X.s.abbr, 2); return X.s.name + ' interest +2'; } }] },
  { id: 'hs_paper', lvl: 'hs', t: 'NEWSPAPER FEATURE', b: () => "The Post-Dispatch wants a feature on your senior season.",
    c: [{ t: 'Do the interview', fx: (C) => { FX.life(C, 'brand', 6); CAREER.bumpAll(1); return 'Brand +6'; } }, { t: 'Redirect it to the team', fx: (C) => { FX.life(C, 'coachTrust', 5); return 'Coach Trust +5'; } }] },
  { id: 'hs_homework', lvl: 'hs', t: 'MISSING ASSIGNMENTS', b: () => 'Your AP Gov teacher emails: three assignments missing.',
    c: [{ t: 'Late nights to catch up', fx: (C) => { FX.life(C, 'gpa', 0.12); FX.life(C, 'energy', -8); return 'GPA +0.12'; } }, { t: 'Take the zeros', fx: (C) => { FX.life(C, 'gpa', -0.15); return 'GPA −0.15'; } }] },
  { id: 'hs_squat', lvl: 'hs', t: 'WEIGHT ROOM RECORD', b: () => 'The school squat record is 20 lb above your max. The team is chanting.',
    c: [{ t: 'Load it up', fx: (C) => { if (U.chance(0.6)) { FX.attr(C, 'STR', 2); FX.life(C, 'brand', 3); return 'NEW RECORD. STR +2'; } FX.life(C, 'energy', -10); return 'Missed it, back is sore. Energy −10'; } }, { t: 'Not worth the risk', fx: () => 'No change.' }] },
  { id: 'hs_ocfilm', lvl: 'hs', t: 'FILM WITH THE COORDINATOR', b: () => 'The coordinator invites you to break down next opponent\'s film with the staff.',
    c: [{ t: 'Absolutely', fx: (C) => { FX.attr(C, 'AWR', 1); FX.film(C, 2); FX.life(C, 'coachTrust', 3); return 'AWR +1, Trust +3'; } }, { t: 'Already watched it', fx: () => 'No change.' }] },
  { id: 'hs_scam', lvl: 'hs', t: 'SKETCHY DM', b: () => 'A "recruiting service" DMs: pay $499 and they guarantee Power Four offers.',
    c: [{ t: 'Report and block it', fx: (C) => { FX.life(C, 'coachTrust', 2); return 'Smart. Coach Trust +2'; } }, { t: 'Ask your parents to pay', fx: (C) => { FX.life(C, 'brand', -2); return 'Nothing happened. Lesson learned.'; } }] },
  { id: 'hs_mizzou', lvl: 'hs', t: 'UNOFFICIAL VISIT: COLUMBIA', b: () => 'Mizzou sends complimentary tickets for Saturday\'s home game at Faurot Field.',
    c: [{ t: 'Make the drive', fx: (C) => { FX.school(C, 'MIZ', 9); FX.life(C, 'energy', -5); return 'Missouri interest +9'; } }, { t: 'Stay home', fx: (C) => { FX.life(C, 'energy', 5); return 'Energy +5'; } }] },
  { id: 'hs_family', lvl: 'hs', t: 'FAMILY DINNER', b: () => 'Your parents think you are running yourself into the ground.',
    c: [{ t: 'Take a real night off', fx: (C) => { FX.life(C, 'energy', 15); return 'Energy +15'; } }, { t: '"Just one more year of grinding."', fx: (C) => { FX.sp(C, 2); FX.life(C, 'energy', -5); return '+2 SP'; } }] },
  { id: 'hs_7v7', lvl: 'hs', cond: (C) => isPos(C, 'QB', 'WR', 'CB', 'LB', 'HB'), t: '7-ON-7 TOURNAMENT', b: () => 'A regional 7-on-7 event on Sunday — plenty of college coaches in the stands.',
    c: [{ t: 'Play', fx: (C) => { FX.sp(C, 2); FX.life(C, 'brand', 4); FX.life(C, 'energy', -8); CAREER.bumpAll(2); return '+2 SP, Brand +4, all schools +2'; } }, { t: 'Skip', fx: (C) => { FX.life(C, 'energy', 6); return 'Energy +6'; } }] },
  { id: 'hs_trench', lvl: 'hs', cond: (C) => isPos(C, 'DE'), t: 'BIG MEN DINNER', b: () => 'The O-line and D-line do a team dinner every Thursday. You have never gone.',
    c: [{ t: 'Show up', fx: (C) => { FX.life(C, 'coachTrust', 4); FX.attr(C, 'PMV', 1); return 'Trust +4, PMV +1 (you learned their tells)'; } }, { t: 'Skip', fx: () => 'No change.' }] },
  { id: 'hs_kcamp', lvl: 'hs', cond: (C) => isPos(C, 'K'), t: 'KICKING CAMP RANKINGS', b: () => 'A national kicking camp ranks kickers by charted distance and accuracy.',
    c: [{ t: 'Attend', fx: (C) => { FX.attr(C, U.chance(0.5) ? 'KPW' : 'KAC', 2); CAREER.bumpAll(3); return 'Kicking +2, all schools +3'; } }, { t: 'Skip', fx: () => 'No change.' }] },
  { id: 'hs_homecoming', lvl: 'hs', once: true, t: 'HOMECOMING', b: () => 'You were nominated for homecoming court.',
    c: [{ t: 'Accept', fx: (C) => { FX.life(C, 'brand', 4); FX.life(C, 'energy', -3); return 'Brand +4'; } }, { t: 'Decline', fx: () => 'No change.' }] },
  { id: 'hs_analyst', lvl: 'hs', cond: (C) => C.tape > 60, t: 'RECRUITING ANALYST CALL', b: () => 'A national recruiting analyst wants a phone interview for a "risers" piece.',
    c: [{ t: 'Do it', fx: (C) => { CAREER.bumpAll(3); FX.life(C, 'brand', 5); return 'All schools +3, Brand +5'; } }, { t: 'Decline', fx: () => 'No change.' }] },
  { id: 'hs_tutor', lvl: 'hs', t: 'TUTORING CENTER', b: () => 'CBC offers free tutoring for athletes before school.',
    c: [{ t: 'Sign up', fx: (C) => { FX.life(C, 'gpa', 0.08); FX.life(C, 'energy', -3); return 'GPA +0.08'; } }, { t: 'Sleep in', fx: (C) => { FX.life(C, 'energy', 4); return 'Energy +4'; } }] },

  // ---------------- COLLEGE ----------------
  { id: 'c_battle', lvl: 'col', t: 'POSITION BATTLE', b: (C) => `The depth chart at ${C.player.pos} is still open. The staff is charting every rep.`,
    c: [{ t: 'Take every extra rep (play the drill)', arcade: 'POSITION BATTLE', fx: (C, X, sc) => { if (sc >= 70) { FX.life(C, 'coachTrust', 4); return 'You won the day. Trust +4'; } return 'The other guy had the better day.'; } }, { t: 'Save your legs', fx: (C) => { FX.life(C, 'energy', 8); return 'Energy +8'; } }] },
  { id: 'c_nil_local', lvl: 'col', setup: (C) => ({ v: Math.round((250 + C.life.brand * 22 + (C.col && C.col.depth === 'Starter' ? 900 : 0)) / 50) * 50 }), t: 'NIL: LOCAL DEALERSHIP', b: (C, X) => `A dealership near campus offers ${FX.money(X.v)} to appear in two social posts and sign autographs on a Saturday.`,
    c: [{ t: 'Sign it', fx: (C, X) => { FX.nil(C, X.v); FX.life(C, 'brand', 3); FX.life(C, 'energy', -3); return 'NIL +' + FX.money(X.v); } }, { t: 'Pass — focus on football', fx: (C) => { FX.life(C, 'coachTrust', 2); return 'Coach Trust +2'; } }] },
  { id: 'c_nil_big', lvl: 'col', cond: (C) => C.life.brand >= 55 && C.col && C.col.depth === 'Starter', setup: (C) => ({ v: Math.round((8000 + (C.life.brand - 50) * 900) / 1000) * 1000 }), t: 'NIL: NATIONAL BRAND', b: (C, X) => `A national sports drink wants you in a commercial. ${FX.money(X.v)}, two shoot days during the season.`,
    c: [{ t: 'Sign it', fx: (C, X) => { FX.nil(C, X.v); FX.life(C, 'brand', 8); FX.life(C, 'energy', -10); return 'NIL +' + FX.money(X.v) + ', Brand +8'; } }, { t: 'Push it to the offseason', fx: (C, X) => { FX.nil(C, Math.round(X.v * 0.4)); return 'Smaller deal now: +' + FX.money(Math.round(X.v * 0.4)); } }] },
  { id: 'c_exam', lvl: 'col', t: 'EXAM ON A ROAD TRIP', b: () => 'Your midterm is the Friday the team flies out.',
    c: [{ t: 'Study on the plane', fx: (C) => { FX.life(C, 'gpa', 0.1); FX.life(C, 'energy', -6); return 'GPA +0.10'; } }, { t: 'Wing it', fx: (C) => { FX.life(C, 'gpa', -0.15); return 'GPA −0.15'; } }] },
  { id: 'c_roommate', lvl: 'col', t: 'THURSDAY NIGHT', b: (C) => `Your roommate ${C.col ? C.col.roommate.split(' ')[0] : ''} wants to go out Thursday. Practice is at 6 a.m.`,
    c: [{ t: 'Go out', fx: (C) => { FX.chem(C, 4); FX.life(C, 'energy', -10); if (U.chance(0.2)) { FX.life(C, 'coachTrust', -6); return 'Late for a meeting. Trust −6'; } return 'Team chemistry +4'; } }, { t: 'Stay in', fx: (C) => { FX.life(C, 'energy', 6); return 'Energy +6'; } }] },
  { id: 'c_mentor', lvl: 'col', t: 'VETERAN MENTOR', b: () => 'A fifth-year senior at your position offers to show you how he studies opponents.',
    c: [{ t: 'Learn from him', fx: (C) => { FX.attr(C, 'AWR', 1); FX.chem(C, 4); return 'AWR +1, chemistry +4'; } }, { t: 'You have your own system', fx: () => 'No change.' }] },
  { id: 'c_presser', lvl: 'col', t: 'PRESS CONFERENCE', b: () => 'A reporter asks if this week\'s opponent is overrated.',
    c: [{ t: '"They\'re a great team."', fx: (C) => { FX.life(C, 'coachTrust', 4); return 'Coach Trust +4'; } }, { t: '"We\'ll see Saturday."', fx: (C) => { FX.life(C, 'brand', 6); FX.life(C, 'coachTrust', -3); FX.film(C, 2); return 'Brand +6, Trust −3'; } }] },
  { id: 'c_hammy', lvl: 'col', t: 'TIGHT HAMSTRING', b: () => 'Your hamstring grabbed in sprints. The trainers say a few days of rest would help.',
    c: [{ t: 'Rest — miss this week\'s game', fx: (C) => { FX.life(C, 'energy', 25); C.col.injured = 1; return 'You will sit out the next game. Energy +25'; } }, { t: 'Play through it', fx: (C) => { FX.life(C, 'energy', -15); if (U.chance(0.35)) { FX.attr(C, 'SPD', -2); return 'You lost a step. SPD −2'; } return 'Gutted it out.'; } }] },
  { id: 'c_hotseat', lvl: 'col', cond: (C) => C.season && C.season.l > C.season.w, t: 'HOT SEAT', b: () => 'Message boards say the head coach could be fired. Reporters want your take.',
    c: [{ t: 'Back your coach publicly', fx: (C) => { FX.life(C, 'coachTrust', 8); return 'Coach Trust +8'; } }, { t: 'No comment', fx: () => 'No change.' }] },
  { id: 'c_portal_rumor', lvl: 'col', cond: (C) => C.col && C.col.depth !== 'Starter', t: 'PORTAL RUMORS', b: () => 'A recruiting site reports you are "monitoring the transfer portal."',
    c: [{ t: 'Shut it down', fx: (C) => { FX.life(C, 'coachTrust', 7); FX.chem(C, 3); return 'Trust +7'; } }, { t: 'Keep your options open', fx: (C) => { FX.life(C, 'coachTrust', -6); C.col.portalCurious = true; return 'Trust −6'; } }] },
  { id: 'c_viral', lvl: 'col', t: 'GONE VIRAL', b: () => 'A clip of you from practice has two million views.',
    c: [{ t: 'Lean into it', fx: (C) => { FX.life(C, 'brand', 8); return 'Brand +8'; } }, { t: 'Ask the team to take it down', fx: (C) => { FX.life(C, 'coachTrust', 3); return 'Trust +3'; } }] },
  { id: 'c_heisman', lvl: 'col', cond: (C) => C.col && C.col.depth === 'Starter' && C.season && C.season.gradeAvg >= 80 && isPos(C, 'QB', 'HB', 'WR'), t: 'HEISMAN CAMPAIGN', b: () => 'Athletic communications wants to launch a Heisman website and social campaign for you.',
    c: [{ t: 'Embrace it', fx: (C) => { FX.life(C, 'brand', 12); FX.life(C, 'energy', -6); C.col.heismanHype = (C.col.heismanHype || 0) + 6; return 'Brand +12, Heisman buzz up'; } }, { t: '"Team first."', fx: (C) => { FX.life(C, 'coachTrust', 6); FX.chem(C, 4); return 'Trust +6'; } }] },
  { id: 'c_latefilm', lvl: 'col', t: 'LATE-NIGHT FILM', b: () => 'Your position coach texts at 10 p.m.: "Film room. Bring a notebook."',
    c: [{ t: 'On my way', fx: (C) => { FX.attr(C, 'AWR', 1); FX.film(C, 2); FX.life(C, 'energy', -4); return 'AWR +1'; } }, { t: '"Can we do it tomorrow?"', fx: (C) => { FX.life(C, 'coachTrust', -2); return 'Trust −2'; } }] },
  { id: 'c_lift', lvl: 'col', t: 'NEW LIFTING PROGRAM', b: () => 'The strength staff offers an aggressive in-season lifting block.',
    c: [{ t: 'Sign up', fx: (C) => { FX.attr(C, 'STR', 1); FX.life(C, 'energy', -6); return 'STR +1'; } }, { t: 'Stay on maintenance', fx: (C) => { FX.life(C, 'energy', 4); return 'Energy +4'; } }] },
  { id: 'c_tutor_mate', lvl: 'col', t: 'TEAMMATE NEEDS HELP', b: () => 'A starting lineman is close to academic ineligibility and asks you for help in stats class.',
    c: [{ t: 'Tutor him', fx: (C) => { FX.chem(C, 6); FX.life(C, 'gpa', 0.05); FX.life(C, 'energy', -4); return 'Chemistry +6'; } }, { t: 'Point him to the tutors', fx: () => 'No change.' }] },
  { id: 'c_agent', lvl: 'col', cond: (C) => CAREER.ovr(C) >= 76 || (C.col && C.col.year >= 3), t: 'AGENT ON CAMPUS', b: () => 'A guy outside the facility hands you a card: "I can get you a seven-figure deal next spring."',
    c: [{ t: 'Report him to compliance', fx: (C) => { FX.life(C, 'coachTrust', 5); return 'Trust +5'; } }, { t: 'Keep the card', fx: (C) => { if (U.chance(0.3)) { FX.life(C, 'coachTrust', -10); return 'Compliance found out. Trust −10'; } return 'Nothing yet.'; } }] },
  { id: 'c_family', lvl: 'col', t: 'FAMILY WEEKEND', b: () => 'Your family is driving in for Saturday\'s game.',
    c: [{ t: 'Dinner after the game', fx: (C) => { FX.life(C, 'energy', 8); FX.film(C, 2); return 'Energy +8, motivated'; } }, { t: 'Keep it short — game focus', fx: (C) => { FX.film(C, 3); return '+3 AWR next game'; } }] },
  { id: 'c_hospital', lvl: 'col', t: "CHILDREN'S HOSPITAL VISIT", b: () => 'The team is visiting a children\'s hospital Tuesday.',
    c: [{ t: 'Go', fx: (C) => { FX.life(C, 'brand', 5); FX.chem(C, 3); return 'Brand +5'; } }, { t: 'Skip for treatment', fx: (C) => { FX.life(C, 'energy', 4); return 'Energy +4'; } }] },
  { id: 'c_weather', lvl: 'col', t: 'COLD & RAIN FORECAST', b: () => 'Saturday calls for 38°F and rain.',
    c: [{ t: 'Wet-ball drills all week', fx: (C) => { FX.attr(C, isPos(C, 'K') ? 'KAC' : isPos(C, 'QB') ? 'SAC' : 'CTH', 1); return 'Ball skills +1'; } }, { t: 'Normal prep', fx: () => 'No change.' }] },
  { id: 'c_econ', lvl: 'col', t: 'RESEARCH OFFER', b: () => 'An economics professor offers you a spot on a sports-analytics research project.',
    c: [{ t: 'Join (−energy, +GPA, +brand)', fx: (C) => { FX.life(C, 'gpa', 0.1); FX.life(C, 'brand', 3); FX.life(C, 'energy', -6); return 'GPA +0.10, Brand +3'; } }, { t: 'After football', fx: () => 'No change.' }] },
  { id: 'c_captain', lvl: 'col', cond: (C) => C.col && C.col.year >= 2 && C.col.depth === 'Starter', once: true, t: 'CAPTAIN VOTE', b: () => 'Teammates are voting on captains. Several want you on the ballot.',
    c: [{ t: 'Run for it', fx: (C) => { if (U.chance(0.35 + (C.col.chem || 50) / 200)) { C.col.captain = true; FX.life(C, 'coachTrust', 10); FX.chem(C, 6); return 'ELECTED CAPTAIN. Trust +10'; } FX.chem(C, -2); return 'You lost the vote.'; } }, { t: 'Lead without a title', fx: (C) => { FX.chem(C, 4); return 'Chemistry +4'; } }] },
  { id: 'c_bye', lvl: 'col', t: 'BYE WEEK', b: () => 'No game this weekend. The staff gives players Friday through Sunday off.',
    c: [{ t: 'Go home', fx: (C) => { FX.life(C, 'energy', 20); return 'Energy +20'; } }, { t: 'Stay and train', fx: (C) => { FX.sp(C, 4); return '+4 SP'; } }] },
  { id: 'c_scouts', lvl: 'col', cond: (C) => C.col && C.col.year >= 3, t: 'NFL SCOUTS AT PRACTICE', b: () => 'Six NFL scouts are on the sideline at Tuesday practice.',
    c: [{ t: 'Turn it up', fx: (C) => { C.col.draftBuzz = (C.col.draftBuzz || 0) + 3; FX.life(C, 'energy', -5); return 'Draft buzz up'; } }, { t: 'Practice like normal', fx: (C) => { FX.life(C, 'coachTrust', 2); return 'Trust +2'; } }] },
  { id: 'c_qb_keys', lvl: 'col', cond: (C) => isPos(C, 'QB'), t: 'AUDIBLE FREEDOM', b: () => 'The OC will give you more freedom at the line if you pass his protection quiz.',
    c: [{ t: 'Study for it', fx: (C) => { FX.attr(C, 'AWR', 2); FX.life(C, 'coachTrust', 4); FX.life(C, 'energy', -5); return 'AWR +2, Trust +4'; } }, { t: 'Not now', fx: () => 'No change.' }] },
  { id: 'c_k_wind', lvl: 'col', cond: (C) => isPos(C, 'K'), t: 'WIND DRILLS', b: () => 'Special-teams coach sets up kicks into a crosswind with industrial fans.',
    c: [{ t: 'Kick all afternoon', fx: (C) => { FX.attr(C, 'KAC', 2); return 'KAC +2'; } }, { t: 'Save your leg', fx: (C) => { FX.life(C, 'energy', 5); return 'Energy +5'; } }] },
  { id: 'c_de_coach', lvl: 'col', cond: (C) => isPos(C, 'DE'), t: 'PASS-RUSH SPECIALIST', b: () => 'A former NFL pass rusher is visiting for a day.',
    c: [{ t: 'Learn his swim move', fx: (C) => { FX.attr(C, 'FMV', 2); return 'FMV +2'; } }, { t: 'Learn his bull rush', fx: (C) => { FX.attr(C, 'PMV', 2); return 'PMV +2'; } }] },
  { id: 'c_db_jugs', lvl: 'col', cond: (C) => isPos(C, 'CB', 'LB'), t: 'JUGS MACHINE', b: () => 'The DB coach challenges you to 100 catches off the JUGS machine after practice.',
    c: [{ t: 'Accept', fx: (C) => { FX.attr(C, 'CTH', 2); FX.life(C, 'energy', -4); return 'CTH +2'; } }, { t: 'Pass', fx: () => 'No change.' }] },
  { id: 'c_rb_vision', lvl: 'col', cond: (C) => isPos(C, 'HB'), t: 'VISION DRILLS', b: () => 'The running backs coach has a new VR read drill.',
    c: [{ t: 'Do it daily', fx: (C) => { FX.attr(C, 'BCV', 2); return 'BCV +2'; } }, { t: 'Skip', fx: () => 'No change.' }] },
  { id: 'c_wr_hands', lvl: 'col', cond: (C) => isPos(C, 'WR'), t: 'ROUTE TREE CLINIC', b: () => 'A former All-Pro receiver runs a route clinic for your position group.',
    c: [{ t: 'Focus on releases', fx: (C) => { FX.attr(C, 'RLS', 2); return 'RLS +2'; } }, { t: 'Focus on breaks', fx: (C) => { FX.attr(C, 'RTE', 2); return 'RTE +2'; } }] },
  { id: 'c_money', lvl: 'col', cond: (C) => C.col && C.col.nil >= 10000, once: true, t: 'NIL MONEY', setup: (C) => ({ v: C.col.nil }), b: (C, X) => `You have earned ${FX.money(X.v)} in NIL. A financial literacy session is being held for athletes.`,
    c: [{ t: 'Invest most of it in index funds', fx: (C) => { C.col.invested = true; return 'Future you says thanks.'; } }, { t: 'Buy a car', fx: (C) => { FX.life(C, 'brand', 4); FX.nil(C, -Math.min(C.col.nil, 25000)); return 'Brand +4'; } }, { t: 'Save it', fx: () => 'Sensible.' }] },
  { id: 'c_rival_week', lvl: 'col', t: 'RIVALRY WEEK', b: () => 'Campus is painted. Former players are back at practice.',
    c: [{ t: 'Extra film on their tendencies', fx: (C) => { FX.film(C, 4); return '+4 AWR next game'; } }, { t: 'Talk trash on social', fx: (C) => { FX.life(C, 'brand', 7); FX.life(C, 'coachTrust', -4); return 'Brand +7, Trust −4'; } }] },
  { id: 'c_sleep', lvl: 'col', t: 'SLEEP STUDY', b: () => 'Sports science wants you to wear a sleep tracker and keep a strict schedule.',
    c: [{ t: 'Commit to 9 hours', fx: (C) => { FX.life(C, 'energy', 12); FX.attr(C, 'STA', 1); return 'Energy +12, STA +1'; } }, { t: 'No thanks', fx: () => 'No change.' }] },
  { id: 'c_dining', lvl: 'col', t: 'TRAINING TABLE', b: () => 'The nutritionist wants you at the training table, not the dining hall.',
    c: [{ t: 'Training table', fx: (C) => { FX.life(C, 'energy', 6); FX.attr(C, 'STR', 1); return 'STR +1'; } }, { t: 'Dining hall with friends', fx: (C) => { FX.chem(C, 3); return 'Chemistry +3'; } }] },
];

const STORY = {
  pick(C, lvl) {
    C.story.recent = C.story.recent || [];
    const pool = STORY_POOL.filter((e) => (e.lvl === lvl || e.lvl === 'any') && !C.story.recent.includes(e.id) && !(e.once && C.story.seen[e.id]) && (!e.cond || e.cond(C)));
    if (!pool.length) { C.story.recent = []; return null; }
    const e = U.pick(pool);
    C.story.recent.push(e.id); if (C.story.recent.length > 14) C.story.recent.shift();
    return e;
  },
  // queue entries are plain data ({pool, X}) so they survive saving; scenes are rebuilt on display
  build(C, item) {
    const e = STORY_POOL.find((x) => x.id === item.pool); if (!e) return null; const X = item.X || {};
    return { t: e.t, b: e.b(C, X), c: e.c.map((c) => ({ t: c.t, arcade: c.arcade, fx: (res) => { const r = c.fx(C, X, res); if (r) CAREER.news(e.t + ': ' + r); } })) };
  },
  queue(C, lvl, n) { for (let i = 0; i < n; i++) { const e = this.pick(C, lvl); if (e) C.story.queue.push({ pool: e.id, X: e.setup ? e.setup(C) : {} }); } },
};

// ---------------- player-shaping decisions & real public events (all levels) ----------------
const abilOpen = (C) => ARCHETYPES[C.player.pos].map((a) => a.ab).filter((a, i, arr) => arr.findIndex((b) => b.name === a.name) === i && !(C.player.abilities || []).includes(a.name));
STORY_POOL.push(
  { id: 'a_body', lvl: 'any', cond: (C) => !isPos(C, 'K'), t: 'BODY COMPOSITION', b: (C) => `The strength staff sits you down with your numbers: ${C.player.weight} lb. They think you could change your frame this offseason — but every pound has a cost.`,
    c: [{ t: 'Bulk up (+10 lb)', fx: (C) => { C.player.weight += 10; FX.attr(C, 'STR', 3); FX.attr(C, isPos(C, 'HB') ? 'TRK' : isPos(C, 'WR', 'CB') ? 'CIT' : 'BSH', 2); FX.attr(C, 'SPD', -1); FX.attr(C, 'AGI', -1); return 'STR +3, power +2, SPD −1, AGI −1'; } },
      { t: 'Lean out (−8 lb)', fx: (C) => { C.player.weight = Math.max(160, C.player.weight - 8); FX.attr(C, 'SPD', 1); FX.attr(C, 'ACC', 2); FX.attr(C, 'AGI', 1); FX.attr(C, 'STR', -2); return 'SPD +1, ACC +2, AGI +1, STR −2'; } },
      { t: 'Stay where I am', fx: () => 'No change.' }] },
  { id: 'a_newmove', lvl: 'any', cond: (C) => CAREER.ovr(C) >= 72 && abilOpen(C).length > 0, setup: (C) => ({ ab: U.pick(abilOpen(C)).name }), t: 'LEARN A NEW WEAPON', b: (C, X) => `Your position coach thinks you're ready to add a new tool to your game: <b>${X.ab}</b>. It takes a week of focused work — and you'll be sore.`,
    c: [{ t: 'Learn it (−15 energy)', fx: (C, X) => { const a = ARCHETYPES[C.player.pos].map((z) => z.ab).find((z) => z.name === X.ab); if (a && !C.player.abilities.includes(a.name)) C.player.abilities.push(a.name); FX.life(C, 'energy', -15); return 'ABILITY UNLOCKED: ' + X.ab; } },
      { t: 'Master what I have (+2 SP)', fx: (C) => { FX.sp(C, 2); return '+2 SP'; } }] },
  { id: 'a_technique', lvl: 'any', cond: (C) => !isPos(C, 'K'), setup: (C) => ({ k: FX.posAttr(C) }), t: 'TECHNIQUE OVERHAUL', b: (C, X) => `A coach wants to rebuild your ${ATTR_NAMES[X.k].toLowerCase()} technique from scratch. Big upside — but it could get worse before it gets better.`,
    c: [{ t: 'Rebuild it', fx: (C, X) => { if (U.chance(0.6)) { FX.attr(C, X.k, 4); return ATTR_NAMES[X.k] + ' +4'; } FX.attr(C, X.k, -2); FX.sp(C, 3); return ATTR_NAMES[X.k] + ' −2 for now (+3 SP to recover)'; } }, { t: 'If it isn\'t broke…', fx: () => 'No change.' }] },
  { id: 'a_arch', lvl: 'col', cond: (C) => ARCHETYPES[C.player.pos].length > 1, once: true, setup: (C) => ({ a: U.pick(ARCHETYPES[C.player.pos].filter((a) => a.id !== C.player.arch)).id }), t: 'NEW ROLE IN THE OFFENSE?', b: (C, X) => { const a = ARCHETYPES[C.player.pos].find((z) => z.id === X.a); return `The staff wants to reshape how they use you — as a <b>${a.name}</b> (${a.d}). Your training plan, and your ratings, would change.`; },
    c: [{ t: 'Make the switch', fx: (C, X) => { const o = ARCHETYPES[C.player.pos].find((z) => z.id === C.player.arch), n = ARCHETYPES[C.player.pos].find((z) => z.id === X.a); for (const k in o.b) FX.attr(C, k, -Math.round(o.b[k] / 2)); for (const k in n.b) FX.attr(C, k, Math.round(n.b[k] / 2)); C.player.arch = n.id; FX.life(C, 'coachTrust', 4); return 'You are now a ' + n.name + '. Trust +4'; } },
      { t: 'Keep my identity', fx: () => 'No change.' }] },
  // ---- real events, high school ----
  { id: 'hs_aab', lvl: 'hs', once: true, cond: (C) => C.player.stars >= 4, t: 'ALL-AMERICAN BOWL JERSEY', b: (C) => `A representative from the All-American Bowl — the national high school all-star game played in San Antonio in January — visits CBC to present you with your jersey in front of the school.`,
    c: [{ t: 'Accept the invitation', fx: (C) => { FX.life(C, 'brand', 10); CAREER.bumpAll(3); return 'Brand +10, every school interest +3'; } }, { t: 'Decline to focus on the state title', fx: (C) => { FX.life(C, 'coachTrust', 6); return 'Coach Trust +6'; } }] },
  { id: 'hs_gatorade', lvl: 'hs', once: true, cond: (C) => C.season && C.season.gi >= 6 && C.tape >= 70, t: 'PLAYER OF THE YEAR NOMINATION', b: () => 'You\'ve been nominated for the state\'s Gatorade Player of the Year — an award that weighs grades and character as well as football.',
    c: [{ t: 'Volunteer at a food pantry this week', fx: (C) => { FX.life(C, 'brand', 5); FX.life(C, 'energy', -5); C.gatoradeBoost = true; return 'Brand +5'; } }, { t: 'Bring the GPA up', fx: (C) => { FX.life(C, 'gpa', 0.08); return 'GPA +0.08'; } }] },
  // ---- real events, college ----
  { id: 'c_mediadays', lvl: 'col', once: true, cond: (C) => C.col && C.col.year >= 2 && C.col.depth === 'Starter', t: 'CONFERENCE MEDIA DAYS', b: (C) => `${COLLEGE.team(C).name} is bringing you to ${CONF_NAMES[COLLEGE.team(C).conf]} Media Days — a long day of TV sets, radio row and podium questions.`,
    c: [{ t: 'Own the room', fx: (C) => { FX.life(C, 'brand', 9); C.col.heismanHype = (C.col.heismanHype || 0) + 2; return 'Brand +9'; } }, { t: 'Keep it boring', fx: (C) => { FX.life(C, 'coachTrust', 4); return 'Trust +4'; } }] },
  { id: 'c_seniorbowl', lvl: 'col', once: true, cond: (C) => C.col && (C.col.year >= 4 || C.col.seasons >= 3) && CAREER.ovr(C) >= 74, t: 'SENIOR BOWL INVITE', b: () => 'You received an invitation to the Senior Bowl in Mobile, Alabama — a week of practices in front of every NFL staff before the draft.',
    c: [{ t: 'Accept — compete in front of scouts', fx: (C) => { C.col.draftBuzz = (C.col.draftBuzz || 0) + 5; return 'Draft buzz +5'; } }, { t: 'Skip it and train privately', fx: (C) => { FX.sp(C, 4); return '+4 SP'; } }] },
  { id: 'c_awards_show', lvl: 'col', once: true, cond: (C) => C.season && C.season.gradeAvg >= 84 && C.col.depth === 'Starter', t: 'AWARD WATCH LIST', b: (C) => `You were named to the midseason watch list for the ${POS_AWARDS[C.player.pos]}. Every national outlet is now tracking your stats.`,
    c: [{ t: 'Use it as fuel', fx: (C) => { FX.film(C, 3); return '+3 AWR next game'; } }, { t: 'Lean into the spotlight', fx: (C) => { FX.life(C, 'brand', 8); return 'Brand +8'; } }] },
);
