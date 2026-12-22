'use strict';
// =====================================================================
//  ACCOUNTS — Firebase Authentication (email + password) + Cloud Firestore saves.
//  Saves live at users/{uid}/saves/{slot}; security rules only let each player touch their own.
//  Saves already on this device (browser storage or ./saves files) are never modified or deleted:
//  they can be copied into an account, and stay where they were.
// =====================================================================
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCTcmJN5E5EqoEyF3ifVEH6rcD8O_1TQZs', // web API keys are public identifiers; access is enforced by the security rules
  authDomain: 'road2glory-95ada.firebaseapp.com',
  projectId: 'road2glory-95ada',
  databaseURL: 'https://road2glory-95ada-default-rtdb.firebaseio.com',
  storageBucket: 'road2glory-95ada.firebasestorage.app',
  messagingSenderId: '537072021251',
  appId: '1:537072021251:web:9f2d61d0a894e01a08c336',
};
const ACCOUNT = {
  user: null, db: null, ready: false, err: null,
  init() {
    return new Promise((res) => {
      if (typeof firebase === 'undefined') { this.err = 'The account service failed to load.'; return res(null); }
      try {
        firebase.initializeApp(FIREBASE_CONFIG);
        this.auth = firebase.auth(); this.db = firebase.firestore(); try { this.rtdb = firebase.database ? firebase.database() : null; } catch (e) { this.rtdb = null; }
        this.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => { });
      } catch (e) { this.err = 'The account service failed to start.'; return res(null); }
      let first = true;
      this.auth.onAuthStateChanged((u) => {
        this.user = u; this.ready = true;
        if (first) { first = false; res(u); }
      });
    });
  },
  uid() { return this.user && this.user.uid; },
  saves(uid) { return this.db.collection('users').doc(uid || this.uid()).collection('saves'); },
  profile(uid) { return this.db.collection('users').doc(uid || this.uid()); },
  friendly(e) {
    const c = (e && e.code) || '';
    return ({
      'auth/invalid-email': 'That email address doesn\'t look right.',
      'auth/email-already-in-use': 'An account with that email already exists — try signing in.',
      'auth/weak-password': 'Password needs at least 6 characters.',
      'auth/user-not-found': 'No account with that email. Create one below.',
      'auth/wrong-password': 'Wrong password.',
      'auth/invalid-credential': 'Email or password is incorrect.',
      'auth/invalid-login-credentials': 'Email or password is incorrect.',
      'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
      'auth/network-request-failed': 'Can\'t reach the account server. Check your internet connection.',
      'auth/missing-password': 'Enter your password.',
    })[c] || (e && e.message) || 'Something went wrong.';
  },
  async signUp(email, pw) {
    const cr = await this.auth.createUserWithEmailAndPassword(email, pw);
    try { await this.profile(cr.user.uid).set({ email: cr.user.email, createdAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); } catch (e) { console.warn('profile write failed', e); }
    return cr.user;
  },
  signIn(email, pw) { return this.auth.signInWithEmailAndPassword(email, pw).then((c) => c.user); },
  reset(email) { return this.auth.sendPasswordResetEmail(email); },
  async signOut() { await SAVE.closeAccount(); if (typeof FRSAVE !== 'undefined') await FRSAVE.closeAccount(); await this.auth.signOut(); this.user = null; },   // v36: write pending saves for THIS account, then forget every binding

  // ---------------- sign-in screen ----------------
  screen(done, msg) {
    let mode = 'in';
    const draw = (note, isErr) => {
      UI.render(`<div class="title-screen live auth">
        <div class="t-logo"><div class="t-kicker">CBC · COLLEGE · NFL</div><h1>ROAD TO<br>GLORY</h1><div class="t-sub">${mode === 'in' ? 'SIGN IN TO PLAY' : 'CREATE YOUR ACCOUNT'}</div></div>
        <form class="t-menu auth-box" id="authF" autocomplete="on">
          <label>Email<input type="email" id="aEmail" autocomplete="email" required></label>
          <label>Password<input type="password" id="aPw" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" minlength="6" required></label>
          ${mode === 'up' ? '<label>Confirm password<input type="password" id="aPw2" autocomplete="new-password" minlength="6" required></label>' : ''}
          <div class="auth-msg ${isErr ? 'err' : ''}" id="aMsg">${note || ''}</div>
          <button class="btn big gold" type="submit" id="aGo">${mode === 'in' ? 'SIGN IN' : 'CREATE ACCOUNT'}</button>
          <button class="btn ghost" type="button" id="aSwap">${mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}</button>
          ${mode === 'in' ? '<button class="btn ghost sm" type="button" id="aReset">Forgot password?</button>' : ''}
        </form>
        <div class="t-foot">Your careers are saved to your account, so you can keep playing on any computer. Saves already on this computer are kept, and you can copy them into your account after you sign in.</div>
      </div>`);
      if (typeof ATTRACT !== 'undefined') ATTRACT.start();
      const $ = (id) => document.getElementById(id);
      $('aSwap').onclick = () => { mode = mode === 'in' ? 'up' : 'in'; draw(); };
      if ($('aReset')) $('aReset').onclick = async () => { const em = $('aEmail').value.trim(); if (!em) return draw('Enter your email above, then press "Forgot password?" again.', true); try { await this.reset(em); draw('Password reset email sent to ' + U.esc(em) + '.'); } catch (e) { draw(this.friendly(e), true); } };
      $('authF').onsubmit = async (ev) => {
        ev.preventDefault(); const em = $('aEmail').value.trim(), pw = $('aPw').value;
        if (mode === 'up' && pw !== $('aPw2').value) return draw('Passwords don\'t match.', true);
        $('aGo').disabled = true; $('aMsg').textContent = mode === 'in' ? 'Signing in…' : 'Creating your account…'; $('aMsg').className = 'auth-msg';
        try { if (mode === 'in') await this.signIn(em, pw); else await this.signUp(em, pw); done(); }
        catch (e) { draw(this.friendly(e), true); }
      };
      $('aEmail').focus();
    };
    draw(msg, !!msg);
  },
  failScreen() {
    UI.render(`<div class="title-screen live"><div class="t-logo"><h1>ROAD TO<br>GLORY</h1><div class="t-sub">CAN'T REACH THE ACCOUNT SERVER</div></div>
      <div class="t-menu"><p>${U.esc(this.err || 'Check your internet connection.')} Accounts are required so your career saves to the cloud.</p><button class="btn big" id="retry">TRY AGAIN</button></div></div>`);
    document.getElementById('retry').onclick = () => location.reload();
  },

  // ---------------- copying device saves into the account ----------------
  async offerImport() {
    const legacy = (await SAVE.listLegacy()).filter((s) => s.data && s.data.player);
    if (!legacy.length) return;
    let prof = null; try { prof = (await this.profile().get()).data() || {}; } catch (e) { prof = {}; }
    const key = 'rtg_import_seen_' + this.uid();
    if (prof.importOffered || localStorage.getItem(key)) return;
    const mine = await SAVE.list();
    await new Promise((res) => {
      UI.modal(`<div class="story"><div class="kicker">SAVES FOUND ON THIS COMPUTER</div><h2>COPY THEM INTO YOUR ACCOUNT?</h2>
        <p>These careers are stored on this computer. Copying puts them in your account so they follow you anywhere. <b>The originals stay on this computer, untouched.</b></p>
        <div class="slots">${legacy.map((s) => `<div class="slot"><div class="slot-n">${s.slot === 'auto' ? 'AUTOSAVE' : 'SLOT ' + s.slot}</div><div class="slot-i"><b>${U.esc(s.data._meta ? s.data._meta.name : s.data.player.first + ' ' + s.data.player.last)}</b> · ${s.data.player.pos} · ${U.esc(s.data.phase || '')}<br>${s.data._savedAt ? new Date(s.data._savedAt).toLocaleString() : ''}${mine.find((m) => m.slot === s.slot && m.data) ? '<br><b class="dn">Your account already has a save in this slot — it will be kept; this copy goes to the first empty slot.</b>' : ''}</div></div>`).join('')}</div>
        <div class="choices"><button class="btn gold" data-m="all">COPY ALL INTO MY ACCOUNT</button><button class="btn ghost" data-m="skip">Not now (you can do it later from Load / Manage Saves)</button></div></div>`, async (m) => {
        UI.closeModal();
        if (m === 'all') { const r = await SAVE.importLegacy(legacy); UI.toast(r.n + ' save' + (r.n === 1 ? '' : 's') + ' copied into empty slots' + (r.left.length ? ' · ' + r.left.length + ' not copied (no empty slot) — copy them later from Saves' : '')); }
        try { await this.profile().set({ importOffered: true }, { merge: true }); } catch (e) { localStorage.setItem(key, '1'); }
        res();
      });
    });
  },
};
