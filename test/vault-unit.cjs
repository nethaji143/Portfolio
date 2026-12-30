const {webcrypto}=require('node:crypto'),vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
let sent=[];const element={addEventListener(){},replaceChildren(){},append(){},open:false};
const sandbox={tr:s=>s,crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob,Uint8Array,console,setTimeout,clearTimeout,$:()=>element,document:{addEventListener(){}},window:{addEventListener(){}},api:async(path,method,body)=>{sent.push({path,method,body});return {revision:body.revision+1,envelope:body.envelope}},sent};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(require('node:path').join(process.env.QA_SOURCE,'backend/src/main/resources/static/vault.js'),'utf8'),sandbox);
(async()=>{await vm.runInContext(`(async()=>{
 vaultSalt=crypto.getRandomValues(new Uint8Array(16));vaultKey=await derive('dummy-master-password-only',vaultSalt);
 const rows=[{name:'Dummy site',username:'dummy-user',password:'dummy-login-secret-123'}];
 await persistVault(rows);let first=JSON.parse(sent[0].body.envelope);
 const decode=async (env,key)=>JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(env.iv)},key,unb64(env.ciphertext))));
 const recovered=await decode(first,vaultKey);
 let wrong=await derive('wrong-dummy-master-password',vaultSalt), wrongRejected=false;
 try{await decode(first,wrong)}catch(e){wrongRejected=true}
 let modified=unb64(first.ciphertext);modified[0]^=1;let tamperRejected=false;
 try{await decode({...first,ciphertext:b64(modified)},vaultKey)}catch(e){tamperRejected=true}
 await persistVault(rows);let second=JSON.parse(sent[1].body.envelope);
 const csv=csvRows('name,url,username,password,note\\r\\n"Dummy, site",https://example.invalid,u,"abc""def","line1\\nline2"');
 let badCsv=false;try{csvRows('"unclosed')}catch(e){badCsv=true}
 const passwords=Array.from({length:100},()=>securePassword());
 lockVault();let lockedRejected=false;try{await persistVault(rows)}catch(e){lockedRejected=true}
 return {recovered,wrongRejected,tamperRejected,first,second,csv,badCsv,passwords,lockedRejected,keyCleared:vaultKey===null&&vaultRows.length===0,revision:sent[1].body.revision};
})()`,sandbox).then(r=>{
 assert.equal(r.recovered[0].password,'dummy-login-secret-123');assert.ok(!JSON.stringify(sent).includes('dummy-login-secret-123'));assert.ok(!JSON.stringify(sent).includes('dummy-master-password-only'));console.log('PASS: actual vault.js PBKDF2/AES-GCM round trip; captured save body contains no master password or plaintext login');
 assert.ok(r.wrongRejected&&r.tamperRejected);console.log('PASS: wrong master and modified ciphertext rejected');
 assert.notEqual(r.first.iv,r.second.iv);assert.equal(r.first.salt,r.second.salt);assert.equal(r.revision,1);console.log('PASS: unique IV each save, salt preserved, revision advanced');
 assert.equal(r.csv[1][0],'Dummy, site');assert.equal(r.csv[1][3],'abc"def');assert.equal(r.csv[1][4],'line1\nline2');assert.ok(r.badCsv);console.log('PASS: CSV quoted commas, escaped quotes, multiline field, invalid quote rejection');
 assert.equal(new Set(r.passwords).size,100);assert.ok(r.passwords.every(p=>p.length===24));console.log('PASS: generated 100 distinct 24-character passwords (sample only)');
 assert.ok(r.lockedRejected&&r.keyCleared);console.log('PASS: lock clears application key/rows and locked save is rejected');
});})().catch(e=>{console.error(e);process.exitCode=1});
