'use strict';
// =====================================================================
//  ACCOUNTS — Firebase Authentication (email + password, or Google — v38) + Cloud Firestore saves.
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
      // v38: coming back from a Google redirect sign-in (used only when a popup can't open): surface any error on the sign-in screen
      try { this.auth.getRedirectResult().then((r) => { if (r && r.user) this.firstProfile(r); }).catch((e) => { this.redirErr = this.friendly(e); }); } catch (e) { }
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
      'auth/account-exists-with-different-credential': 'That email already has a Road to Glory account with a password. Sign in with your password, then use Settings → Account → Link Google so both work.',
      'auth/credential-already-in-use': 'That Google account already has its own Road to Glory account. Sign out and sign in with Google to use it.',
      'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, or try again.',
      'auth/unauthorized-domain': 'Google sign-in isn\'t enabled for this web address yet (Firebase → Authentication → Settings → Authorized domains).',
      'auth/operation-not-allowed': 'Google sign-in isn\'t switched on for this game yet (Firebase → Authentication → Sign-in method → Google).',
      'auth/provider-already-linked': 'Google is already linked to this account.',
      'auth/user-disabled': 'This account has been disabled.',
    })[c] || (e && e.message) || 'Something went wrong.';
  },
  async signUp(email, pw) {
    const cr = await this.auth.createUserWithEmailAndPassword(email, pw);
    try { await this.profile(cr.user.uid).set({ email: cr.user.email, createdAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); } catch (e) { console.warn('profile write failed', e); }
    return cr.user;
  },
  signIn(email, pw) { return this.auth.signInWithEmailAndPassword(email, pw).then((c) => c.user); },
  // ---------------- v38: Google sign-in ----------------
  // A popup first (it works in desktop and mobile browsers and keeps the page — and any unsaved state — where it is); a
  // redirect only when the browser can't open popups. The account is a normal Firebase user, so saves follow the same
  // users/{uid} path on every device. Closing the Google window is not an error.
  gProvider() { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; },
  async firstProfile(cr) {
    const u = cr && cr.user; if (!u) return;
    if (cr.additionalUserInfo && cr.additionalUserInfo.isNewUser === false) return;
    try { await this.profile(u.uid).set({ email: u.email || null, provider: 'google', createdAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); } catch (e) { console.warn('profile write failed', e); }
  },
  async google() {
    try { const cr = await this.auth.signInWithPopup(this.gProvider()); await this.firstProfile(cr); return cr.user; }
    catch (e) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e && e.code)) return null;
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e && e.code) && this.auth.signInWithRedirect) { await this.auth.signInWithRedirect(this.gProvider()); return null; }
      throw e;
    }
  },
  providers() { return ((this.user && this.user.providerData) || []).map((p) => p.providerId); },
  async linkGoogle() { if (!this.user) throw new Error('Not signed in'); const cr = await this.user.linkWithPopup(this.gProvider()); return cr.user; },
  G_ICON: '<svg class="g-ic" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  reset(email) { return this.auth.sendPasswordResetEmail(email); },
  async signOut() { await SAVE.closeAccount(); if (typeof FRSAVE !== 'undefined') await FRSAVE.closeAccount(); await this.auth.signOut(); this.user = null; },   // v36: write pending saves for THIS account, then forget every binding

  // ---------------- sign-in screen ----------------
  screen(done, msg) {
    let mode = 'in';
    const draw = (note, isErr) => {
      UI.render(`<div class="title-screen live auth">
        <div class="t-logo"><div class="t-kicker">CBC · COLLEGE · NFL</div><h1>ROAD TO<br>GLORY</h1><div class="t-sub">${mode === 'in' ? 'SIGN IN TO PLAY' : 'CREATE YOUR ACCOUNT'}</div></div>
        <form class="t-menu auth-box" id="authF" autocomplete="on">
          <button class="btn big g-btn" type="button" id="aGoogle">${this.G_ICON}<span>${mode === 'in' ? 'Sign in with Google' : 'Sign up with Google'}</span></button>
          <div class="auth-or"><span>or use email</span></div>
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
      $('aGoogle').onclick = async () => {
        $('aGoogle').disabled = true; $('aMsg').textContent = 'Opening Google…'; $('aMsg').className = 'auth-msg';
        try { const u = await this.google(); if (u) return done(); draw(); }
        catch (e) { draw(this.friendly(e), true); }
      };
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
    if (!msg && this.redirErr) { msg = this.redirErr; this.redirErr = null; }
    draw(msg, !!msg);
  },
  // Settings → Account: who is signed in, how, and linking Google to an email account (same account, same saves)
  accountHTML() {
    if (!this.user) return '<p class="dim">Not signed in.</p>';
    const pv = this.providers(), g = pv.includes('google.com'), pw = pv.includes('password');
    return `<p>Signed in as <b>${U.esc(this.user.email || 'your account')}</b></p><p class="dim">Sign-in: ${[pw ? 'email + password' : '', g ? 'Google' : ''].filter(Boolean).join(' · ') || 'account'}</p>
      ${!g ? `<div class="row"><button class="btn g-btn" data-acct="link">${this.G_ICON}<span>Link Google</span></button></div><p class="dim">Then you can sign in with either one — it's the same account and the same saves.</p>` : ''}
      <div class="auth-msg" id="acctMsg"></div>`;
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
