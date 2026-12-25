(function(){
  const store = JSON.parse(sessionStorage.getItem('stubdb')||'{"users":{},"docs":{}}'); const persist=()=>sessionStorage.setItem('stubdb',JSON.stringify(store));
  let cur = JSON.parse(sessionStorage.getItem('stubcur')||'null'); const subs=[];
  const err=(code)=>{const e=new Error(code);e.code=code;return e;};
  const setCur=(u)=>{cur=u;sessionStorage.setItem('stubcur',JSON.stringify(u));subs.forEach(f=>f(u));};
  const auth={ setPersistence:()=>Promise.resolve(), onAuthStateChanged(f){subs.push(f); setTimeout(()=>f(cur),10);},
    async createUserWithEmailAndPassword(e,p){ if(store.users[e]) throw err('auth/email-already-in-use'); if(p.length<6) throw err('auth/weak-password'); const u={uid:'u'+Object.keys(store.users).length+1,email:e}; store.users[e]={u,p}; persist(); setCur(u); return {user:u}; },
    async signInWithEmailAndPassword(e,p){ const r=store.users[e]; if(!r||r.p!==p) throw err('auth/invalid-credential'); setCur(r.u); return {user:r.u}; },
    async signOut(){ setCur(null); }, async sendPasswordResetEmail(){ },
    // v38: Google sign-in (a disposable test identity; window.__gEmail picks the Google account, window.__gFail an error code)
    async signInWithPopup(){ if(window.__gFail) throw err(window.__gFail); const e=window.__gEmail||'google.tester@gmail.com'; let r=store.users[e]; const isNew=!r;
      if(!r){ r=store.users[e]={p:null,u:{uid:'g'+Object.keys(store.users).length,email:e,providerData:[{providerId:'google.com'}]}}; persist(); } setCur(r.u); return {user:r.u, additionalUserInfo:{isNewUser:isNew}}; },
    async signInWithRedirect(){ }, async getRedirectResult(){ return {user:null}; } };
  const docRef=(path)=>({ path, collection:(n)=>colRef(path+'/'+n),
    async get(){ await guard(); if(!cur || !path.startsWith('users/'+cur.uid)) throw err('permission-denied'); const d=store.docs[path]; return {exists:!!d, data:()=>d}; },
    async set(v,o){ await guard(); if(F().failSet && new RegExp(F().failSet).test(path)) throw err('unavailable'); if(!cur || !path.startsWith('users/'+cur.uid)) throw err('permission-denied'); store.docs[path]=o&&o.merge?Object.assign({},store.docs[path]||{},v):v; persist(); },
    async delete(){ await guard(); delete store.docs[path]; persist(); } });
  const colRef=(path)=>({ doc:(id)=>docRef(path+'/'+id), async get(){ if(!cur || !path.startsWith('users/'+cur.uid)) throw err('permission-denied'); const out=Object.entries(store.docs).filter(([k])=>k.startsWith(path+'/')&&k.split('/').length===path.split('/').length+1).map(([k,v])=>({id:k.split('/').pop(),data:()=>v})); return {forEach:(f)=>out.forEach(f)}; } });
  // v36: transactions (read-check-write applied together) + fault injection for the save tests: window.__fsFault = { offline, failSet, delay }
  const F=()=>window.__fsFault||{}; const wait=()=>F().delay?new Promise(r=>setTimeout(r,F().delay)):Promise.resolve();
  const guard=async()=>{ await wait(); if(F().offline) throw err('unavailable'); };
  const fs={ collection:(n)=>colRef(n), async runTransaction(fn){ await guard(); const w=[]; const tx={ get:(r)=>r.get(), set:(r,v)=>{w.push(['set',r,v]);}, delete:(r)=>{w.push(['del',r]);} }; const out=await fn(tx); await guard(); for(const [k,r,v] of w){ if(k==='set') store.docs[r.path]=v; else delete store.docs[r.path]; } persist(); return out; } };
  const firebase={ initializeApp(){}, auth:()=>auth, firestore:()=>fs };
  firebase.auth.Auth={Persistence:{LOCAL:'local'}}; firebase.auth.GoogleAuthProvider=function(){ this.setCustomParameters=()=>{}; }; firebase.firestore.FieldValue={serverTimestamp:()=>'ts'};
  window.firebase=firebase; window.__stub=store;
})();
