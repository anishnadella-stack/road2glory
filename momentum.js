'use strict';
// =====================================================================
//  MOMENTUM (v33) — hidden, bounded, decaying, symmetric
//
//  One signed value per game, v in [-1, 1]; positive = the "first" team ('us' in career, 'A' in 1v1).
//  It moves on football events (scores, turnovers, stops, fourth downs, explosive plays, sacks, sustained success),
//  a little more in close fourth quarters, and decays every play (half-life ~6.5 plays). It never looks at the score
//  to help the trailing team, so it cannot script a comeback, and it only ever reaches a player as a small shift in
//  composure ratings for the next snap: awareness / recognition (reaction), accuracy, hands, ball security and
//  tackling, at most ±2 rating points at the extreme. Speed, strength and agility are never touched.
//  Multiplayer: only the host updates it; the value rides in the play setup, so both screens play the same snap.
// =====================================================================
const MOMENTUM = {
  DECAY: 0.9, LATE: 1.25,
  // per-attribute rating shift at |m| = 1 (m = this team's momentum, -1..1)
  ATTR: { AWR: 2, PRC: 2, SAC: 1.5, MAC: 1.5, DAC: 1.5, CTH: 1, CIT: 1, CAR: 1, TAK: 1 },
  // the swing a play produced, from the offense's point of view (+ = offense gained momentum)
  delta(R, ctx) {
    if (!R) return 0; let d = 0; const k = R.kind || 'scrimmage';
    if (R.conv) return R.conv.good ? 0.1 : R.conv.def2 ? -0.2 : -0.08;   // v35: a try swings a little, never like a touchdown
    if (R.defTD) d -= 0.5; else if (R.turnover) d -= 0.38;
    if (R.td) d += 0.32;
    if (R.safety) d -= 0.3;
    if (k === 'fg') d += R.good ? 0.08 : -0.15;
    if (k === 'scrimmage' && !R.turnover && !R.td && R.type !== 'penalty') {
      const y = R.yards || 0, togo = ctx.toGo || 10, down = ctx.down || 1;
      if (R.sack) d -= 0.1;
      if (y >= 40) d += 0.22; else if (y >= 20) d += 0.15;
      const good = y >= togo * (down === 1 ? 0.4 : down === 2 ? 0.6 : 1);
      if (down === 4) d += good ? 0.25 : -0.28;   // conversions and stops on fourth down
      else if (good) d += 0.04; else if (y <= 0) d -= 0.03;
      if (ctx.redZone && down >= 3 && !good) d -= 0.06;   // a red-zone stand
    }
    if (ctx.late) d *= this.LATE;
    return d;
  },
  // v: current value (+ = first team); offFirst: true if the offense on this play is the first team
  update(v, R, ctx, offFirst) {
    v = (v || 0) * this.DECAY;
    let d = this.delta(R, ctx || {}) * (offFirst ? 1 : -1);
    if (ctx && ctx.crowd) d += 0.02 * ctx.crowd;   // a loud home crowd keeps it simmering (signed toward the home side)
    v = v + d * (1 - Math.max(0, Math.sign(d) * v));   // saturating toward the bound it is heading for — never past ±1
    return U.clamp(v, -1, 1);
  },
  // the setup field: this play's offense momentum (-1..1)
  forOffense(v, offFirst) { return (v || 0) * (offFirst ? 1 : -1); },
  // applied to a player's rating copy in addP (engine), m = his team's momentum
  apply(R, m) {
    if (!m || !R) return R;
    for (const k in this.ATTR) if (R[k] != null) R[k] = U.clamp(R[k] + this.ATTR[k] * m, 25, 99);
    return R;
  },
};
