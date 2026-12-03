// 資安測試（讀入的專案檔一律當成不可信）：
// - HTML 注入：專案檔所有文字欄位（器具編號、線號、端子號、型號、電纜與芯線、規格、現場區、出線口、標題、公司、審查註記與簽章、
//   自訂器具名稱／廠牌／接點與說明、自訂電纜規格）都塞 <q> 標記，走過所有分頁、器具／導線／電纜面板、各種列印、審查報告、
//   電路圖預覽、器具編輯器、模擬、器具庫，文件裡不能出現真的 <q>（都要轉義）
// - 原型汙染：範本、器具、線、現場區、出線口用 __proto__／constructor／toString 當名稱或範本，不能改到所有物件共用的原型，也不能被當成器具
// - 讀檔上限：檔案超過 10 MB 不讀；器具超過 5,000 台只讀前面；瀏覽器暫存存不下時提醒匯出（只提醒一次）
// - CSP：用一般網址開啟時，內嵌腳本、事件屬性、外站腳本都會被擋
// 用法：node tests/security-check.js [使用者專案檔.json]（不給檔案時用內建範例）
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),http=require('http');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1500,height:950},bypassCSP:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
await p.goto('file://'+path.resolve('index.html'));const res=[];const ok=(c,m)=>res.push((c?'✓ ':'✗ ')+m);
const base=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):await p.evaluate(()=>JSON.parse(JSON.stringify(sampleState())));
const clone=()=>JSON.parse(JSON.stringify(base));

// 1. HTML 注入
{ const o=clone(),Q=s=>`<q>${s}</q>`;
  o.devices.forEach((d,i)=>{d.tag=Q('t'+i).slice(0,16);if(d.labels)d.labels=d.labels.map(()=>Q('L'));d.model=Q('m');d.alias={};});
  o.wires.forEach((w,i)=>{w.no=Q('w'+i).slice(0,16);});
  (o.cables||[]).forEach(c=>{c.no=Q('c');c.spec=Q('spec');(c.cores||[]).forEach(k=>k.n=Q('k'));});
  (o.fields||[]).forEach(z=>z.name=Q('zone'));(o.glands||[]).forEach(g=>g.spec=Q('gl'));
  o.docTitle=Q('title');o.docCompany=Q('co');
  o.review={ok:o.wires[0]?{[o.wires[0].id]:Q('sig')}:{},notes:[{id:'n1',x:100,y:100,t:Q('note'),st:'open',at:0}]};
  o.tpls=Object.assign(o.tpls||{},{evil:{n:Q('tplname'),b:Q('brand'),w:40,h:40,pre:'EV',terms:[{id:Q('t1'),x:5,y:5,side:'top',desc:Q('desc')},{id:'2',x:20,y:5,side:'top',desc:Q('d2')}]}});
  o.devices.push({id:'EV',tag:Q('ev'),tpl:'evil',x:10,y:10,sheet:'plate'});
  o.cableSpecs=[{name:Q('cs'),cores:[{n:Q('n'),c:'black'}]}];
  const hits=await p.evaluate(async o=>{const N=normalize(o);S=N.state;resetUi();if(mode==='view')setMode('wire');recompute();const z=()=>new Promise(r=>setTimeout(r,15));
    const hits=new Set(),scan=lab=>{if(document.querySelector('q'))hits.add(lab);};
    scan('開啟');
    for(const t of ['tabAll','tabExt','tabBom','tabLen','tabRev','tabTool']){$(t).click();await z();scan('分頁 '+t);}
    for(const d of S.devices){picked={k:'dev',id:d.id};sel=null;renderDetail();scan('器具面板');}
    for(const w of S.wires.slice(0,80)){picked=null;sel=w.id;renderDetail();renderOverlay();scan('導線面板');}
    for(const c of S.cables||[]){sel=null;selCab=c.id;renderDetail();scan('電纜面板');}
    selCab=null;
    for(const k of ['schem','labels','tb','load']){try{toolPrintKind=k;buildPrint();}catch(e){}toolPrintKind=null;scan('列印 '+k);}
    try{buildPrint();}catch(e){}scan('列印全圖');
    try{printReviewOnly=true;buildPrint();}catch(e){}printReviewOnly=false;scan('審查報告');
    try{schemPreview();}catch(e){}await z();scan('電路圖預覽');try{$('schPrevClose')&&$('schPrevClose').click();}catch(e){}
    try{openEditor('evil',devOf('EV'));}catch(e){}await z();scan('器具編輯器');
    try{setMode('sim');}catch(e){}await z();scan('模擬');try{setMode('wire');}catch(e){}
    try{renderPalette();}catch(e){}scan('器具庫');
    return [...hits];},o);
  ok(!hits.length,'HTML 注入：專案檔所有文字欄位都當成純文字顯示（各分頁、面板、列印、電路圖、編輯器、模擬）'+(hits.length?'：在 '+hits.join('、')+' 被當成 HTML':'')); }

// 2. 原型汙染
{ const T={n:'X',w:40,h:40,terms:[{id:'1',x:5,y:5,side:'top'},{id:'2',x:20,y:5,side:'top'}]},o=clone(),w0=o.wires[0];
  const V={'範本 __proto__':{tpls:{'__proto__':T}},'範本 constructor':{tpls:{constructor:T,prototype:T}},'器具 ID __proto__':{devices:[...o.devices,{id:'__proto__',tag:'P',tpl:'lamp',x:0,y:0}]},
    '線 ID __proto__':w0?{wires:[...o.wires,{id:'__proto__',no:'Z',a:w0.a,b:w0.b,wps:[]}]}:{},'現場區 __proto__':{fields:[{id:'__proto__',name:'z',x:0,y:0,w:100,h:100}]},
    '出線口 constructor':{glands:[{id:'constructor',x:10}]},'器具範本 constructor':{devices:[...o.devices,{id:'Z9',tag:'Z',tpl:'constructor',x:0,y:0}]},
    '器具範本 toString':{devices:[...o.devices,{id:'Z8',tag:'Z',tpl:'toString',x:0,y:0}]},'器具範本 __proto__':{devices:[...o.devices,{id:'Z7',tag:'Z',tpl:'__proto__',x:0,y:0}]}};
  const bad=[];
  for(const [k,v] of Object.entries(V)){const r=await p.evaluate(o=>{try{const N=normalize(o);if(!N)return '';S=N.state;resetUi();recompute();renderList();
      const polluted=({}).n!==undefined||({}).w!==undefined||({}).terms!==undefined||Object.prototype.terms!==undefined;
      const weird=S.devices.filter(d=>['__proto__','constructor','toString','prototype'].includes(d.tpl)||['__proto__','constructor','prototype'].includes(d.id)).length;
      return (polluted?'原型被汙染 ':'')+(weird?'被當成器具 ':'');}catch(e){return '錯誤：'+e.message;}},{...o,...v});if(r)bad.push(k+'：'+r);}
  ok(!bad.length,`原型汙染：${Object.keys(V).length} 種特殊名稱都擋下`+(bad.length?'：'+bad.join('；'):'')); }
// 3. 檔案大小與件數上限、暫存存不下的提醒
{ await p.evaluate(()=>{S=normalize(sampleState()).state;resetUi();recompute();});const before=await p.evaluate(()=>S.devices.length);
  await p.setInputFiles('#importF',{name:'big.json',mimeType:'application/json',buffer:Buffer.alloc(11*1048576,32)});await p.waitForTimeout(300);
  const t=await p.evaluate(()=>$('toast').textContent),after=await p.evaluate(()=>S.devices.length);
  ok(/檔案太大/.test(t)&&/10 MB/.test(t)&&after===before,'超過 10 MB 的檔案：不讀、盤面不變、提示上限');
  const cap=await p.evaluate(()=>{const o=JSON.parse(JSON.stringify(sampleState()));const d0=o.devices.find(d=>d.tpl==='lamp')||o.devices[0];
    for(let i=0;i<5100;i++)o.devices.push({...d0,id:'X'+i,tag:'X'+i});const N=normalize(o);return {n:N.state.devices.length,dropped:N.dropped};});
  ok(cap.n<=5000&&cap.dropped>=100,`器具超過 5,000 台：只讀前 5,000 筆，其餘算進略過（讀了 ${cap.n}、略過 ${cap.dropped}）`);
  const warn=await p.evaluate(()=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError');};
    $('toast').textContent='';save();const t1=$('toast').textContent;$('toast').textContent='';save();const t2=$('toast').textContent;Storage.prototype.setItem=orig;save();return [t1,t2];});
  ok(/存不下/.test(warn[0])&&/匯出/.test(warn[0])&&!warn[1],'瀏覽器暫存存不下：提醒一次記得匯出，不會一直跳'); }
await b.close();

// 3. CSP：一般網址開啟（不略過 CSP）
{ const root=path.resolve('.'),srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
    const ext=path.extname(f);r.writeHead(200,{'Content-Type':ext==='.js'?'text/javascript':ext==='.css'?'text/css':'text/html; charset=utf-8'});fs.createReadStream(f).pipe(r);});
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));const b2=await chromium.launch(),p2=await b2.newPage();
  await p2.route('https://example.com/**',r=>r.fulfill({contentType:'text/javascript',body:'window.__hit.push("ext")'}));
  await p2.goto(`http://127.0.0.1:${srv.address().port}/index.html`,{waitUntil:'load'});
  const hit=await p2.evaluate(async()=>{window.__hit=[];const s=document.createElement('script');s.textContent='window.__hit.push("inline")';document.body.appendChild(s);
    const d=document.createElement('div');d.innerHTML='<img src=x onerror="window.__hit.push(\'onerror\')">';document.body.appendChild(d);
    const e=document.createElement('script');e.src='https://example.com/x.js';document.body.appendChild(e);await new Promise(r=>setTimeout(r,800));return window.__hit;});
  ok(!hit.length,'CSP：內嵌腳本、事件屬性、外站腳本都被擋'+(hit.length?'：執行了 '+hit.join('、'):''));await b2.close();srv.close(); }

res.forEach(l=>console.log(l));errs.forEach(e=>console.log('✗ 頁面錯誤：'+e));
const fail=res.filter(l=>l.startsWith('✗')).length+errs.length;console.log(fail?`\n失敗 ${fail} 項`:'\n全部通過');process.exit(fail?1:0);})();
