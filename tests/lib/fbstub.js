(function(){
  const store = JSON.parse(sessionStorage.getItem('stubdb')||'{"users":{},"docs":{}}'); const persist=()=>sessionStorage.setItem('stubdb',JSON.stringify(store));
  let cur = JSON.parse(sessionStorage.getItem('stubcur')||'null'); const subs=[];
  const err=(code)=>{const e=new Error(code);e.code=code;return e;};
  const setCur=(u)=>{cur=u;sessionStorage.setItem('stubcur',JSON.stringify(u));subs.forEach(f=>f(u));};
  const auth={ setPersistence:()=>Promise.resolve(), onAuthStateChanged(f){subs.push(f); setTimeout(()=>f(cur),10);},
    async createUserWithEmailAndPassword(e,p){ if(store.users[e]) throw err('auth/email-already-in-use'); if(p.length<6) throw err('auth/weak-password'); const u={uid:'u'+Object.keys(store.users).length+1,email:e}; store.users[e]={u,p}; persist(); setCur(u); return {user:u}; },
    async signInWithEmailAndPassword(e,p){ const r=store.users[e]; if(!r||r.p!==p) throw err('auth/invalid-credential'); setCur(r.u); return {user:r.u}; },
    async signOut(){ setCur(null); }, async sendPasswordResetEmail(){ } };
  const docRef=(path)=>({ path, collection:(n)=>colRef(path+'/'+n),
    async get(){ if(!cur || !path.startsWith('users/'+cur.uid)) throw err('permission-denied'); const d=store.docs[path]; return {exists:!!d, data:()=>d}; },
    async set(v,o){ if(!cur || !path.startsWith('users/'+cur.uid)) throw err('permission-denied'); store.docs[path]=o&&o.merge?Object.assign({},store.docs[path]||{},v):v; persist(); },
    async delete(){ delete store.docs[path]; persist(); } });
  const colRef=(path)=>({ doc:(id)=>docRef(path+'/'+id), async get(){ if(!cur || !path.startsWith('users/'+cur.uid)) throw err('permission-denied'); const out=Object.entries(store.docs).filter(([k])=>k.startsWith(path+'/')&&k.split('/').length===path.split('/').length+1).map(([k,v])=>({id:k.split('/').pop(),data:()=>v})); return {forEach:(f)=>out.forEach(f)}; } });
  const fs={ collection:(n)=>colRef(n) };
  const firebase={ initializeApp(){}, auth:()=>auth, firestore:()=>fs };
  firebase.auth.Auth={Persistence:{LOCAL:'local'}}; firebase.firestore.FieldValue={serverTimestamp:()=>'ts'};
  window.firebase=firebase; window.__stub=store;
})();
