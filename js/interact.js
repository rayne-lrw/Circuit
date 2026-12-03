"use strict";
/* ---------- 互動 ---------- */
const svg=$('svg');
function toWorld(ev){
  const r=svg.getBoundingClientRect(),sx=ev.clientX-r.left,sy=ev.clientY-r.top;
  return {sx,sy,x:(sx-view.x)/view.k,y:(sy-view.y)/view.k};
}
function findSnap(wp,alt){
  if(alt) return null;
  const R=16/view.k;let best=null,bd=R*R;
  for(const d of S.devices){
    const t=tplOf(d);
    if(wp.x<d.x-R||wp.x>d.x+t.w+R||wp.y<d.y-R||wp.y>d.y+t.h+R) continue;
    for(const p of t.terms){
      const x=d.x+p.x,y=d.y+p.y,q=(x-wp.x)**2+(y-wp.y)**2;
      if(q<bd){bd=q;best={d:d.id,t:p.id,x,y,side:p.side,desc:p.desc,tag:d.tag};}
    }
  }
  return best;
}
function showTip(id,sx,sy){
  const tip=$('tip');
  if(!id){tip.hidden=true;return;}
  const w=S.wires.find(x=>x.id===id),r=ROUTES.get(id);if(!w||!r){tip.hidden=true;return;}
  const c=colorOf(w),kind=wireKind(w);
  tip.innerHTML=`<b>${w.no}</b>　${esc(c.n)}　${w.gauge} mm²　${KINDS[kind]}<br>${esc(epText(w.a))} → ${esc(epText(w.b))}<br>${r.via.length?'經 '+esc(r.via.join(' → ')):'直接跨接'}${r.gland?' → '+esc(r.gland):''}　${(r.len/1000).toFixed(2)} m`+(w.ext&&w.ext.cable?`<br>電纜 ${esc(w.ext.cable)}　芯 ${esc(w.ext.core)}`:'')+(r.warn?`<br><span class="flag">${esc(r.warn)}</span>`:'')+(mode==='sim'?simTip(w):'');
  tip.hidden=false;
  const st=$('stage').getBoundingClientRect();
  const tw=tip.offsetWidth,th=tip.offsetHeight;
  let x=sx+14,y=sy+14;if(x+tw>st.width-6)x=sx-tw-14;if(y+th>st.height-6)y=sy-th-14;
  tip.style.left=Math.max(6,x)+'px';tip.style.top=Math.max(6,y)+'px';
}
// 滑鼠在電纜外皮上：最上層畫高亮，提示框顯示電纜資料
function cabHover(e,p,blocked){
  const g=!blocked&&e.target.closest&&e.target.closest('[data-cab]'),hc=g?g.dataset.cab:null;
  if(hc!==hoverCab){hoverCab=hc;renderOverlay();}
  if(hc){const c=cabOf(hc),r=CABROUTES.get(hc);if(c&&r){const tip=$('tip'),L=cabLen(c);
    tip.innerHTML=`<b>電纜 ${esc(c.no)}</b>　${esc(specName(c.spec))}<br>${coresOf(c).length}/${c.cores.length} 芯　${r.via.length?'經 '+esc(r.via.join(' → ')):'直接'}${r.gland?' → '+esc(r.gland):''}　${m1(L.total)} m`;
    tip.hidden=false;const st=$('stage').getBoundingClientRect(),tw=tip.offsetWidth,th=tip.offsetHeight;let x=p.sx+14,y=p.sy+14;if(x+tw>st.width-6)x=p.sx-tw-14;if(y+th>st.height-6)y=p.sy-th-14;tip.style.left=Math.max(6,x)+'px';tip.style.top=Math.max(6,y)+'px';}}
  return !!hc;
}
function hoverUpdate(e){
  const p=toWorld(e);cursor=p;
  if(mode==='view'){ // 檢視：只顯示導線提示
    const g=e.target.closest&&e.target.closest('.wire'),hw=g?g.dataset.wid:null;
    if(hw!==hoverW){hoverW=hw;applyWireClasses();}if(cabHover(e,p,!!hw))return;showTip(hw,p.sx,p.sy);return;
  }
  if(mode==='place'){const zh=zoneHandleAt(p),c=zh?ZCUR[zh]:'';if(svg.style.cursor!==c)svg.style.cursor=c;}
  if(mode!=='wire'||(draft&&draft.pop)){if(snap){snap=null;renderOverlay();}return;}
  const s=findSnap(p,e.altKey);
  const was=snap;snap=s;
  let hw=null;
  if(!s&&!draft){const g=e.target.closest&&e.target.closest('.wire');hw=g?g.dataset.wid:null;}
  if(hw!==hoverW){hoverW=hw;applyWireClasses();}
  else if(s||was||draft) renderOverlay();
  const cur=!s&&!draft?segCursor(p):'';if(svg.style.cursor!==cur)svg.style.cursor=cur;
  if(cabHover(e,p,!!(hw||s||draft)))return;
  showTip(hw,p.sx,p.sy);
}
let act=null;
svg.addEventListener('pointerdown',e=>{
  const p=toWorld(e);cursor=p;
  if(mode==='sim'&&e.button===0&&!spaceDown){simPointerDown(e,p);return;}
  // 審查註記：放註記模式點一下就放；點到註記圓點選取它，可以拖曳移動
  if(e.button===0&&noteAdd){addNote(p);noteAdd=false;tab='rev';commit();renderList();renderOverlay();updateHint();return;}
  if(e.button===0){const n=noteHit(p);if(n){act={t:'note',n,ox:p.x-n.x,oy:p.y-n.y,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};svg.setPointerCapture(e.pointerId);return;}}
  if(mode==='wire'&&e.pointerType!=='mouse') hoverUpdate(e);
  // 拖曳線號：接線模式、選取中的線
  const lg=mode==='wire'&&e.button===0&&!draft&&e.target.closest&&e.target.closest('[data-lab]');
  if(lg&&lg.dataset.lab===sel){act={t:'lab',wid:sel,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};svg.setPointerCapture(e.pointerId);return;}
  // 拖曳線頭改接點：接線模式、選取中的線、按在兩端的小圓點上
  if(mode==='wire'&&e.button===0&&!draft&&sel&&!spaceDown){const end=wireEndAt(sel,p);if(end){act={t:'wend',wid:sel,end,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};svg.setPointerCapture(e.pointerId);return;}}
  // 中鍵、或按住空白鍵＋左鍵：一律平移畫面（不管點到什麼）
  if(e.button===1||(e.button===0&&spaceDown)){if(e.button===1)e.preventDefault();act={t:'press',sx:e.clientX,sy:e.clientY,vx:view.x,vy:view.y,moved:false,btn:e.button,id:e.pointerId,target:e.target,pan:true};svg.setPointerCapture(e.pointerId);return;}
  if(placing){if(e.button===0){if(e.pointerType==='touch'){placing.touch=e.pointerId;placeMove(e);try{svg.setPointerCapture(e.pointerId);}catch(_){}}else{placeMove(e);placeDrop();}}else if(e.button===2)stopPlacing();return;}
  // 拖曳剝線點（接線、擺放模式都可以）
  const bg=mode!=='view'&&e.button===0&&!draft&&e.target.closest&&e.target.closest('[data-bo]');
  if(bg){const [cid,k]=bg.dataset.bo.split('|');act={t:'bo',cid,k,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};svg.setPointerCapture(e.pointerId);return;}
  if(mode==='place'&&e.button===0){
    {const zh=zoneHandleAt(p);if(zh){const z=S.fields.find(x=>x.id===picked.id);act={t:'zres',z,h:zh,r0:{x:z.x,y:z.y,w:z.w,h:z.h},p0:p,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};svg.setPointerCapture(e.pointerId);return;}}
    const dg=e.target.closest('[data-dev]'),cg=e.target.closest('[data-duct]'),gg=e.target.closest('[data-gland]'),zg=!dg&&!cg&&!gg&&e.target.closest('.zone-h,.zoneg .field-t')&&e.target.closest('[data-zone]');
    // 多選：Shift＋點加入或移出、Shift＋拖曳空白處框選；拖曳選取中的任一個一起移動
    const hitK=gg?'gland':dg?'dev':cg?'duct':null,hitId=gg?gg.dataset.gland:dg?dg.dataset.dev:cg?cg.dataset.duct:null;
    if(e.shiftKey){if(hitK){toggleSel({k:hitK,id:hitId});return;}if(!zg){startBox(e,p,true);return;}}
    // CAD 方式：左鍵拖曳空白處直接框選（觸控裝置照舊用手指平移）
    if(!hitK&&!zg&&opPref().drag==='cad'&&e.pointerType!=='touch'){startBox(e,p,false);return;}
    if(hitK&&multi.length>1&&inMulti(hitK,hitId)){startMultiDrag(e,p,e.ctrlKey||e.metaKey);return;}
    if(multi.length){multi=[];}
    // Ctrl（Mac 用 Cmd）＋拖曳：原物件留在原地，拖著走的是複本
    if((e.ctrlKey||e.metaKey)&&(dg||cg||gg||zg)){
      const k=zg?'zone':gg?'gland':dg?'dev':'duct';
      const src=zg?S.fields.find(z=>z.id===zg.dataset.zone):gg?S.glands.find(x=>x.id===gg.dataset.gland):dg?devOf(dg.dataset.dev):S.ducts.find(d=>d.id===cg.dataset.duct);
      const r=pasteClip(makeClip(k,src),0,0),obj=r.main;
      picked={k,id:obj.id};sel=null;
      act={t:k==='zone'?'zone':k==='gland'?'gland':'drag',obj,x0:obj.x,y0:obj.y,ox:p.x-obj.x,oy:p.y-obj.y,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId,copy:r,src:{k,id:src.id}};
      if(k==='zone'||r.extras.length) act.mounted=r.extras.map(d=>({d,dx:d.x-obj.x,dy:d.y-obj.y}));
      computeRoutes();renderBoard();
      svg.setPointerCapture(e.pointerId);renderWires();renderDetail();updateHint();return;
    }
    if(zg){
      const obj=S.fields.find(z=>z.id===zg.dataset.zone);
      picked={k:'zone',id:obj.id};sel=null;
      act={t:'zone',obj,x0:obj.x,y0:obj.y,ox:p.x-obj.x,oy:p.y-obj.y,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId,mounted:zoneCarry(obj).map(d=>({d,dx:d.x-obj.x,dy:d.y-obj.y}))};
      svg.setPointerCapture(e.pointerId);renderWires();renderDetail();updateHint();return;
    }
    if(gg){
      const obj=S.glands.find(x=>x.id===gg.dataset.gland);
      picked={k:'gland',id:obj.id};sel=null;
      act={t:'gland',obj,ox:p.x-obj.x,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};
      svg.setPointerCapture(e.pointerId);renderWires();renderDetail();updateHint();return;
    }
    if(dg||cg){
      const obj=dg?devOf(dg.dataset.dev):S.ducts.find(d=>d.id===cg.dataset.duct);
      picked={k:dg?'dev':'duct',id:obj.id};sel=null;
      act={t:'drag',obj,ox:p.x-obj.x,oy:p.y-obj.y,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};
      if(dg){const c=carried(obj);if(c.length) act.mounted=c.map(d=>({d,dx:d.x-obj.x,dy:d.y-obj.y}));}
      svg.setPointerCapture(e.pointerId);renderWires();renderDetail();updateHint();return;
    }
  }
  if(mode==='wire'&&!draft&&sel&&e.button===0){
    const w=S.wires.find(x=>x.id===sel);
    const wp=w&&w.wps.find(q=>Math.hypot((q.x-p.x)*view.k,(q.y-p.y)*view.k)<=10);
    if(wp){snap=null;hoverW=null;$('tip').hidden=true;act={t:'wp',wp,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};renderOverlay();return;}
  }
  if(mode==='wire'&&!draft&&!sel&&selCab&&e.button===0){
    const c=cabOf(selCab),wp=c&&(c.wps||[]).find(q=>Math.hypot((q.x-p.x)*view.k,(q.y-p.y)*view.k)<=10);
    if(wp){snap=null;hoverW=null;$('tip').hidden=true;act={t:'wp',wp,cab:true,sx:e.clientX,sy:e.clientY,moved:false,id:e.pointerId};renderOverlay();return;}
  }
  if(mode==='wire'&&!draft&&e.button===0&&!findSnap(p,e.altKey)){const g=segAt(p);if(g){snap=null;$('tip').hidden=true;act={t:'seg',g,p0:p,sx:e.clientX,sy:e.clientY,vx:view.x,vy:view.y,moved:false,btn:e.button,alt:e.altKey,id:e.pointerId,target:e.target,pan:false};return;}}
  // 左鍵拖曳空白處：舊方式或觸控才平移；CAD 方式在接線、檢視模式不做任何事（平移用中鍵）
  act={t:'press',sx:e.clientX,sy:e.clientY,vx:view.x,vy:view.y,moved:false,btn:e.button,alt:e.altKey,id:e.pointerId,target:e.target,pan:e.pointerType==='touch'||opPref().drag==='old'};
});
// 拖曳時把重畫合併成每個畫面週期一次（滑鼠事件比畫面更新頻繁，每次都整張重畫在放大時會閃）
let framePend=null,frameReq=0;
function frame(f){framePend=f;if(!frameReq)frameReq=requestAnimationFrame(()=>{frameReq=0;const g=framePend;framePend=null;if(g)g();});}
svg.addEventListener('pointermove',e=>{
  if(placing&&!act){placeMove(e);return;}
  if(!act){hoverUpdate(e);return;}
  const dx=e.clientX-act.sx,dy=e.clientY-act.sy;
  if(act.t==='simpress') return;
  if(act.t==='simsel') return;
  if(!act.moved&&Math.hypot(dx,dy)<4) return;
  if(!act.moved){act.moved=true;try{svg.setPointerCapture(act.id);}catch(_){}$('tip').hidden=true;}
  if(act.t==='note'){const p=toWorld(e);act.n.x=Math.round(p.x-act.ox);act.n.y=Math.round(p.y-act.oy);renderOverlay();return;}
  if(act.t==='wend'){const p=toWorld(e);cursor=p;snap=findSnap(p,e.altKey);rewire={wid:act.wid,end:act.end,drag:true};renderOverlay();return;}
  if(act.t==='box'){moveBox(toWorld(e));return;}
  if(act.t==='multi'){moveMulti(toWorld(e));return;}
  if(act.t==='drag'){
    const p=toWorld(e),o=act.obj;
    o.x=Math.round((p.x-act.ox)/5)*5;o.y=Math.round((p.y-act.oy)/5)*5;
    const r=picked.k==='dev'?rectOf('dev',o):rectOf('duct',o);
    o.sheet=sheetAt({x:r.x+r.w/2,y:r.y+r.h/2});
    if(picked.k==='duct') o.sheet=ductSheet(r);
    railHit=null;
    if(picked.k==='dev'&&!isRail(o)){
      if(attachOf(o)){if(e.altKey)delete o.on;else railHit=hostSnap(o,p.x-act.ox,p.y-act.oy);if(!o.on&&BAT_VAR.has(o.tpl))o.tpl=BAT_BASE;}
      else if(!e.altKey) railHit=railSnap(o,p.x-act.ox,p.y-act.oy);
    }
    if(act.mounted) act.mounted.forEach(m=>{m.d.x=r1(o.x+m.dx);m.d.y=r1(o.y+m.dy);m.d.sheet=o.sheet;});
    frame(()=>{computeRoutes();renderBoard();renderWires();});
  }else if(act.t==='zres'){
    // 現場框改大小：拖哪一邊就動哪一邊，10 mm 格點，最小 120×80
    const p=toWorld(e),r=act.r0,z=act.z,h=act.h,dx=p.x-act.p0.x,dy=p.y-act.p0.y,sn=v=>Math.round(v/10)*10;
    let x0=r.x,y0=r.y,x1=r.x+r.w,y1=r.y+r.h;
    if(h.includes('w'))x0=Math.min(sn(r.x+dx),x1-120);if(h.includes('e'))x1=Math.max(sn(r.x+r.w+dx),x0+120);
    if(h.includes('n'))y0=Math.min(sn(r.y+dy),y1-80);if(h.includes('s'))y1=Math.max(sn(r.y+r.h+dy),y0+80);
    z.x=x0;z.y=y0;z.w=x1-x0;z.h=y1-y0;frame(()=>{renderBoard();renderOverlay();});
  }else if(act.t==='zone'){
    const p=toWorld(e),z=act.obj;
    z.x=Math.round((p.x-act.ox)/10)*10;z.y=Math.round((p.y-act.oy)/10)*10;
    act.mounted.forEach(m=>{m.d.x=r1(z.x+m.dx);m.d.y=r1(z.y+m.dy);});
    frame(()=>{computeRoutes();renderBoard();renderWires();});
  }else if(act.t==='gland'){
    glandTo(act.obj,toWorld(e)); // 吸到最近的箱面
    frame(()=>{computeRoutes();renderBoard();renderWires();});
  }else if(act.t==='lab'){
    const w=S.wires.find(x=>x.id===act.wid),r=ROUTES.get(act.wid);if(!w||!r)return;
    w.lab=labFrac(w,r,toWorld(e));frame(renderWires);
  }else if(act.t==='bo'){
    const c=cabOf(act.cid);if(!c)return;const p=toWorld(e);
    // 剝線點可以放在線槽裡任何位置（包含靠線槽邊），不吸到中心線
    const q={x:Math.round(p.x),y:Math.round(p.y)};
    c.bo[act.k]=q;frame(()=>{computeRoutes();renderWires();});
  }else if(act.t==='seg'){segMove(act,e);
  }else if(act.t==='wp'){
    // 拖曳中只在最上層畫這條線的預覽，原本那條先藏起來；整張重畫在放開時才做（放大時整張重畫會閃）
    const p=toWorld(e);act.wp.x=Math.round(p.x/5)*5;act.wp.y=Math.round(p.y/5)*5;
    if(act.cab){frame(()=>{computeRoutes();renderWires();renderOverlay();});return;} // 電纜：外皮與芯線一起重算
    const w=S.wires.find(x=>x.id===sel);if(!w)return;
    const el=$('wires').querySelector(`.wire[data-wid="${w.id}"]`);if(el)el.style.visibility='hidden';
    dragPrev={w,pts:wirePreview(w)};renderOverlay();
  }else{
    if(act.pan){view.x=act.vx+dx;view.y=act.vy+dy;view.manual=true;applyView();}
  }
});
// 找一個空的地方放現場區：箱子下方、上方、左邊、右邊依序找，不壓到箱子、面板和其他現場區（skip 是要搬的那一區本身）
function freeZoneSpot(W,H,skip){
  const o=boxOrigin(),BX={x:o.x,y:o.y,w:S.box.w,h:S.box.h},Z=S.fields.filter(z=>z!==skip),busy=[BX,...(useDoor()?[sheetRect('door')]:[]),...Z].map(r=>({x:r.x-30,y:r.y-30,w:r.w+60,h:r.h+60}));
  const free=r=>!busy.some(b=>overlap(r,b));
  const lowest=Math.max(BX.y+BX.h,...Z.map(z=>z.y+z.h)),highest=Math.min(BX.y,...Z.map(z=>z.y)),leftest=Math.min(BX.x,...Z.map(z=>z.x)),rightest=Math.max(...busy.map(b=>b.x+b.w-30));
  const cand=[{x:BX.x,y:BX.y+BX.h+90},{x:BX.x,y:BX.y-90-H},{x:BX.x-90-W,y:BX.y},{x:BX.x+BX.w+90,y:BX.y},{x:BX.x,y:lowest+90},{x:BX.x,y:highest-90-H},{x:leftest-90-W,y:BX.y},{x:rightest+90,y:BX.y}].map(c=>({...c,w:W,h:H}));
  const r=cand.find(free)||cand[4];return {x:Math.round(r.x/10)*10,y:Math.round(r.y/10)*10};
}
const zoneBlocked=z=>{const o=boxOrigin();return overlap(z,{x:o.x,y:o.y,w:S.box.w,h:S.box.h})||(useDoor()&&overlap(z,sheetRect('door')));};
svg.addEventListener('pointerup',e=>{
  const a=act;act=null;framePend=null;
  if(!a) return;
  if(railHit){railHit=null;renderWires();}
  if(a.t==='simpress'){const i=a.key.indexOf('|');simPress(a.key.slice(0,i),a.key.slice(i+1),false);return;}
  if(a.t==='simsel'){SIMST.sel[a.id]=a.back;simRefresh();return;} // 選擇開關有彈簧的那一邊：放開回去
  if(a.t==='note'){noteSel=a.n.id;if(a.moved)commit();tab='rev';renderList();renderOverlay();return;}
  if(a.t==='wend'){if(a.moved){const s=findSnap(toWorld(e),e.altKey);rewire=null;if(s)doRewire(a.wid,a.end,s);else toast('沒有放在接點上，維持原本的接法');snap=null;renderOverlay();}
    else{rewire={wid:a.wid,end:a.end};toast('已拿起線頭：點新的接點改接，按 Esc 或點空白處取消');renderOverlay();updateHint();}return;}
  if(a.t==='box'){endBox(a);return;}
  if(a.t==='multi'){endMultiDrag(a);return;}
  if(a.copy&&!a.moved){dropClip(a.copy);picked=a.src;recompute();return;} // Ctrl＋點一下沒拖：不複製
  if(a.t==='seg'){if(a.moved){segEnd(a);return;}a.t='press';} // 沒拖動：當成一般點擊（雙擊加中繼點等照舊）
  dragPrev=null;
  if(a.t==='wp'&&!a.moved&&noteTap(e)&&tryDouble(toWorld(e))) return;
  if(a.t==='lab'){if(a.moved){commit();renderWires();renderDetail();}return;}
  if(a.t==='bo'){if(a.moved)commit();else selectCable(a.cid);recompute();return;}
  // 現場區放到箱子或面板上：退回原位（蓋在箱子上會被底板器具擋住，之後點不到也拖不走）
  if((a.t==='zone'&&!a.copy||a.t==='zres')&&a.moved&&zoneBlocked(a.t==='zone'?a.obj:a.z)){
    if(a.t==='zone'){(a.mounted||[]).forEach(m=>{m.d.x=a.x0+m.dx;m.d.y=a.y0+m.dy;});a.obj.x=a.x0;a.obj.y=a.y0;}else Object.assign(a.z,a.r0);
    toast('現場區不能放在電控箱或面板上，已退回原位');recompute();return;}
  if(a.t==='drag'&&a.moved){zoneDrop(a.obj);(a.mounted||[]).forEach(m=>zoneDrop(m.d));}
  if(a.t==='drag'||a.t==='wp'||a.t==='gland'||a.t==='zone'||a.t==='zres'){ if(a.moved){commit();} recompute(); return; }
  if(a.moved||a.btn!==0) return;
  if(mode==='wire') clickWire(e,a); else if(mode==='view') viewClick(a); else {picked=null;multi=[];sel=null;selCab=null;renderWires();renderDetail();updateHint();}
});
svg.addEventListener('pointercancel',()=>{const a=act;act=null;if(a&&a.t==='simsel'){SIMST.sel[a.id]=a.back;simRefresh();}if(a&&a.t==='simpress'){const i=a.key.indexOf('|');simPress(a.key.slice(0,i),a.key.slice(i+1),false);}if(a&&a.t==='wp'){dragPrev=null;recompute();}
  if(a&&a.t==='seg'&&a.moved){dragPrev=null;if(a.g.kind==='wire')a.g.w.wps=a.g.wps;else{if(a.g.wps.length)a.g.c.wps=a.g.wps;else delete a.g.c.wps;}recompute();}});
svg.addEventListener('pointerenter',()=>{cursorIn=true;});
svg.addEventListener('pointerleave',()=>{cursorIn=false;});
svg.addEventListener('pointerleave',()=>{if(!act&&(snap||hoverW||hoverCab)){snap=null;hoverW=null;hoverCab=null;$('tip').hidden=true;applyWireClasses();}});
// 檢視模式點一下：選線或看器具，不做任何修改
function viewClick(a){
  const t=a.target&&a.target.closest?a.target:null,g=t&&t.closest('.wire'),dg=!g&&t&&t.closest('[data-dev]'),cg=!g&&!dg&&t&&t.closest('[data-duct]'),gg=!g&&!dg&&!cg&&t&&t.closest('[data-gland]');
  sel=g?g.dataset.wid:null;picked=dg?{k:'dev',id:dg.dataset.dev}:cg?{k:'duct',id:cg.dataset.duct}:gg?{k:'gland',id:gg.dataset.gland}:null;
  const cb=!g&&t&&t.closest('[data-cab]');selCab=cb?cb.dataset.cab:null;if(cb)picked=null;
  renderList();renderWires();renderDetail();updateHint();
}
/* ---------- 改接線頭 ----------
   選取一條線後，兩端出現線頭小圓點：按住拖到新的接點放開，或點一下（拿起）再點新的接點。
   線號、線徑、顏色、中繼點、是否進線槽、所屬電纜都保留；走線重算。可以復原。 */
function wireEndAt(wid,p){const r=ROUTES.get(wid);if(!r||!r.pts||r.pts.length<2)return null;const tol=11/view.k;
  const a=r.pts[0],b=r.pts[r.pts.length-1],da=Math.hypot(a.x-p.x,a.y-p.y),db=Math.hypot(b.x-p.x,b.y-p.y);
  if(Math.min(da,db)>tol)return null;return da<=db?'a':'b';}
const epKind=e=>{const t=tplOf(devOf(e.d)||{});return t.cns&&t.cns[e.t]?'cn':'t';}; // 整個接頭（CN1）或一般接點
function rewireCheck(w,end,s){const ne={d:s.d,t:s.t},cur=w[end],oth=w[end==='a'?'b':'a'];
  if(cur.d===ne.d&&cur.t===ne.t)return '還是原本的接點，沒有改';
  if(oth.d===ne.d&&oth.t===ne.t)return '不能接到這條線另一端的同一個接點';
  if(epKind(cur)!==epKind(ne))return epKind(cur)==='cn'?'這條線接的是整個接頭，只能改接到別的接頭':'一般接點的線不能改接到整個接頭';
  if(S.wires.some(q=>q!==w&&((q.a.d===ne.d&&q.a.t===ne.t&&q.b.d===oth.d&&q.b.t===oth.t)||(q.b.d===ne.d&&q.b.t===ne.t&&q.a.d===oth.d&&q.a.t===oth.t))))return '新接點和另一端之間已經有一條線（重複接線），沒有改';
  return '';}
function doRewire(wid,end,s){const w=S.wires.find(x=>x.id===wid);if(!w)return false;if(mode==='view'){toast('檢視模式不能改接');return false;}
  const why=rewireCheck(w,end,s);if(why){toast(why);return false;}
  const from=epText(w[end]);w[end]={d:s.d,t:s.t};commit();recompute();sel=w.id;
  const nos=[...new Set(S.wires.filter(q=>q!==w&&[q.a,q.b].some(e=>e.d===s.d&&e.t===s.t)).map(q=>q.no).filter(Boolean))];
  const msg=`已把 ${w.no||'這條線'} 從 ${from} 改接到 ${epText(w[end])}`;
  if(nos.length&&!nos.includes(w.no)){const to=nos[0];toast(`${msg}；這一點原本是 ${nos.join('、')}，這條線是 ${w.no||'（無）'}`,{label:`改成 ${to}`,fn:()=>{w.no=to;commit();recompute();toast(`線號已改成 ${to}`);}});}
  else toast(msg);
  renderList();renderDetail();renderOverlay();return true;}
function clickWire(e,a){
  const p=toWorld(e);cursor=p;
  const s=findSnap(p,e.altKey);
  if(rewire){const r=rewire;rewire=null;if(s)doRewire(r.wid,r.end,s);else toast('已取消改接');renderOverlay();updateHint();return;} // 拿起線頭後點新的接點
  if(draft){
    if(draft.pop) return;
    if(s){
      if(s.d===draft.a.d&&s.t===draft.a.t) return;
      draft.end={d:s.d,t:s.t};if(cabPick&&pickCore())return;openPop();return;
    }
    // 點到出線口：這條線走這個出線口（再點一次取消）
    const gg=a.target&&a.target.closest&&a.target.closest('[data-gland]');
    if(gg){const id=gg.dataset.gland;draft.gland=draft.gland===id?null:id;toast(draft.gland?`這條線走出線口 ${id}`:'改回自動選最近的出線口');renderOverlay();updateHint();return;}
    draft.wps.push({x:Math.round(p.x/5)*5,y:Math.round(p.y/5)*5});
    renderOverlay();updateHint();return;
  }
  const dbl=noteTap(e);
  // 已選取電纜、點在外皮附近：維持選取電纜（外皮常和其他導線疊在同一個線槽，不要被上面的導線搶走）
  const cr=selCab&&!sel&&CABROUTES.get(selCab);
  if(cr&&polyPos(cr.pts,p).d*view.k<=8){if(dbl)tryDoubleCab(p);return;}
  if(dbl&&sel&&tryDouble(p)) return;
  if(dbl&&!sel&&selCab&&tryDoubleCab(p)) return;
  if(s){draft={a:{d:s.d,t:s.t},wps:[]};sel=null;if(!cabPick)selCab=null;hoverW=null;$('tip').hidden=true;renderList();renderDetail();applyWireClasses();updateHint();return;}
  const g=a.target&&a.target.closest&&a.target.closest('.wire'),cb=!g&&a.target&&a.target.closest&&a.target.closest('[data-cab]');
  sel=g?g.dataset.wid:null;selCab=cb?cb.dataset.cab:cabPick;if(cb)coreEdit=null;
  renderList();renderDetail();applyWireClasses();updateHint();
}
// 回傳點在折線上的累積距離與垂直距離，用來決定新中繼點插在第幾個
function polyPos(pts,p){
  let s=0,best={s:0,d:Infinity};
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],L=Math.hypot(b.x-a.x,b.y-a.y)||1;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/(L*L)));
    const d=Math.hypot(a.x+(b.x-a.x)*t-p.x,a.y+(b.y-a.y)*t-p.y);
    if(d<best.d) best={s:s+t*L,d};
    s+=L;
  }
  return best;
}
// 選取導線時會調整繪製順序，瀏覽器原生的 dblclick 因此不會觸發，所以自己判斷連點。
let lastTap=null;
function noteTap(e){
  const now=performance.now(),dbl=!!lastTap&&now-lastTap.t<450&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<8;
  lastTap=dbl?null:{t:now,x:e.clientX,y:e.clientY};
  return dbl;
}
// 電纜外皮：雙擊外皮加中繼點，雙擊白點刪除
function tryDoubleCab(p){
  const c=cabOf(selCab),r=c&&CABROUTES.get(c.id);if(!c||!r) return false;
  c.wps=c.wps||[];
  const i=c.wps.findIndex(q=>Math.hypot((q.x-p.x)*view.k,(q.y-p.y)*view.k)<=10);
  if(i>=0){c.wps.splice(i,1);if(!c.wps.length)delete c.wps;commit();recompute();return true;}
  const at=polyPos(r.pts,p);if(at.d*view.k>10) return false;
  const idx=c.wps.filter(q=>polyPos(r.pts,q).s<at.s).length;
  c.wps.splice(idx,0,{x:Math.round(p.x/5)*5,y:Math.round(p.y/5)*5});
  commit();recompute();return true;
}
function tryDouble(p){
  const w=S.wires.find(x=>x.id===sel),r=ROUTES.get(sel);if(!w||!r||w.cab) return false;
  const i=w.wps.findIndex(q=>Math.hypot((q.x-p.x)*view.k,(q.y-p.y)*view.k)<=10);
  if(i>=0){w.wps.splice(i,1);commit();recompute();return true;}
  const at=polyPos(r.pts,p);
  if(at.d*view.k>10) return false;
  const idx=w.wps.filter(q=>polyPos(r.pts,q).s<at.s).length;
  w.wps.splice(idx,0,{x:Math.round(p.x/5)*5,y:Math.round(p.y/5)*5});
  commit();recompute();return true;
}
svg.addEventListener('wheel',e=>{e.preventDefault();const p=toWorld(e);zoomAt(Math.exp(-e.deltaY*.0015),p.sx,p.sy);},{passive:false});
svg.addEventListener('contextmenu',e=>{if(placing){e.preventDefault();stopPlacing();return;}if(draft&&!draft.pop){e.preventDefault();cancelDraft();}});

/* ---------- 複製與貼上 ----------
   剪貼簿只存在這個頁面。鋁軌連軌上器具、現場區連區內器具一起複製；導線不複製。 */
let clip=null,cursorIn=false;
const nextId=(pre,has)=>{let i=1;while(has(pre+i))i++;return pre+i;};
const newDevId=d=>nextId((resolveTpl(d.tpl,d.count)||{pre:'U'}).pre,id=>tagUsed(id));
const snapCopy=o=>JSON.parse(JSON.stringify(o));
function makeClip(k,o){
  const extras=k==='zone'?S.devices.filter(d=>inZone(o,d)):k==='dev'?carried(o):[];
  return {k,o:snapCopy(o),extras:snapCopy(extras),n:0};
}
const clipName=c=>(c.k==='zone'?c.o.name:c.k==='dev'?c.o.tag:c.o.id)+(c.extras.length?`（含 ${c.extras.length} 個器具）`:'');
function pasteClip(c,dx,dy){
  const sh=o=>{o.x=r1(o.x+dx);o.y=r1(o.y+dy);return o;};
  let main;
  const idm={};
  if(c.k==='dev'){main=sh(snapCopy(c.o));main.id=main.tag=newDevId(main);idm[c.o.id]=main.id;S.devices.push(main);}
  else if(c.k==='duct'){main=sh(snapCopy(c.o));main.id=nextId('D',id=>S.ducts.some(x=>x.id===id));S.ducts.push(main);}
  else if(c.k==='gland'){main=snapCopy(c.o);const P=glandPt(main);glandTo(main,{x:P.x+(P.ny?dx:0),y:P.y+(P.nx?dy:0)});main.id=nextId('G',id=>S.glands.some(x=>x.id===id));S.glands.push(main);}
  else{main=sh(snapCopy(c.o));main.id=nextId('Z',id=>S.fields.some(x=>x.id===id));main.name=(c.o.name+'（複製）').slice(0,20);S.fields.push(main);}
  const extras=c.extras.map(e=>{const d=sh(snapCopy(e));d.id=d.tag=newDevId(d);idm[e.id]=d.id;S.devices.push(d);return d;});
  // 正面附件改接到複本的接觸器；只複製附件本身時先拆開
  [main,...extras].forEach(d=>{if(d&&d.on){if(idm[d.on])d.on=idm[d.on];else delete d.on;}});
  // 複製現場區：複本的器具歸複本那一區；其他複製照貼上的位置歸區
  if(c.k==='zone')extras.forEach(d=>{if(d.sheet==='field')d.zone=main.id;});else [main,...extras].forEach(zoneDrop);
  return {k:c.k,main,extras};
}
function dropClip(r){
  const ids=new Set(r.extras.map(d=>d.id));if(r.k==='dev')ids.add(r.main.id);
  S.devices=S.devices.filter(d=>!ids.has(d.id));
  if(r.k==='duct')S.ducts=S.ducts.filter(x=>x!==r.main);
  if(r.k==='gland')S.glands=S.glands.filter(x=>x!==r.main);
  if(r.k==='zone')S.fields=S.fields.filter(x=>x!==r.main);
}
// 滑鼠在畫面上就貼在游標處（物件中心對準游標），否則貼在原物件右下，連續貼會一直往右下
function pasteHere(){
  const c=clip,o=c.o;let dx,dy;
  if(cursorIn){
    const w=c.k==='dev'?tplOf(o).w:c.k==='gland'?0:o.w,h=c.k==='dev'?tplOf(o).h:c.k==='gland'?0:o.h;
    dx=c.k==='gland'?0:Math.round((cursor.x-w/2)/5)*5-o.x;dy=c.k==='gland'?0:Math.round((cursor.y-h/2)/5)*5-o.y;
  }else{c.n++;dx=dy=20*c.n;}
  const r=pasteClip(c,dx,dy),m=r.main;
  if(r.k==='gland'&&cursorIn) glandTo(m,cursor);
  if(r.k==='dev'||r.k==='duct'){const R=rectOf(r.k,m);m.sheet=sheetAt({x:R.x+R.w/2,y:R.y+R.h/2});if(r.k==='duct'&&m.sheet==='field')m.sheet='plate';}
  if(r.k==='dev'){r.extras.forEach(d=>d.sheet=m.sheet);if(attachOf(m))hostSnap(m,m.x,m.y);else if(!isRail(m))railSnap(m,m.x,m.y);}
  if(mode!=='place') setMode('place');
  sel=null;picked={k:r.k,id:m.id};commit();recompute();reveal(pickedBox());
  toast(`已貼上 ${r.k==='zone'?m.name:m.id}${r.extras.length?`（含 ${r.extras.length} 個器具）`:''}；可按復原`);
}
let moveStep=10;
const r1=v=>Math.round(v*10)/10;
function pickedObj(){
  if(!picked) return null;
  if(picked.k==='zone') return S.fields.find(z=>z.id===picked.id);
  return picked.k==='dev'?devOf(picked.id):picked.k==='gland'?S.glands.find(g=>g.id===picked.id):S.ducts.find(d=>d.id===picked.id);
}
// 現場框的改大小拖曳點：選取現場框時四角、四邊中點各一個
const ZCUR={nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize',n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize'};
function zoneHandles(z){const x0=z.x,x1=z.x+z.w,xm=z.x+z.w/2,y0=z.y,y1=z.y+z.h,ym=z.y+z.h/2;return {nw:[x0,y0],n:[xm,y0],ne:[x1,y0],e:[x1,ym],se:[x1,y1],s:[xm,y1],sw:[x0,y1],w:[x0,ym]};}
function zoneHandleAt(p){
  if(mode!=='place'||!picked||picked.k!=='zone'||multi.length>1)return null;const z=S.fields.find(x=>x.id===picked.id);if(!z)return null;
  const H=zoneHandles(z),tol=9/view.k;let best=null,bd=tol;for(const k in H){const d=Math.max(Math.abs(H[k][0]-p.x),Math.abs(H[k][1]-p.y));if(d<bd){bd=d;best=k;}}return best;
}
function moveBy(dir,keepFocus){
  const n=moveStep,dx=dir==='l'?-n:dir==='r'?n:0,dy=dir==='u'?-n:dir==='d'?n:0;
  if(multi.length){shiftSel(dx,dy);if(keepFocus){const el=document.querySelector(`#detail [data-mv="${dir}"]`);if(el)el.focus();}return true;}
  const o=pickedObj();if(!o) return false;
  if(picked.k==='zone'){zoneCarry(o).forEach(d=>{d.x=r1(d.x+dx);d.y=r1(d.y+dy);});o.x=r1(o.x+dx);o.y=r1(o.y+dy);}
  else if(picked.k==='gland'){const P=glandPt(o),along=P.ny?dx:dy;if(!along) return false;glandTo(o,{x:P.x+(P.ny?dx:0),y:P.y+(P.nx?dy:0)});}
  else{const mt=picked.k==='dev'?carried(o):[];o.x=r1(o.x+dx);o.y=r1(o.y+dy);syncSheet(o);shiftAll(mt,dx,dy,o.sheet);}
  commit();recompute();
  if(keepFocus){const el=document.querySelector(`#detail [data-mv="${dir}"]`);if(el)el.focus();}
  return true;
}
/* ---------- H-66 鋁軌（DIN 35 mm）----------
   器具以高度中心對齊鋁軌中心；同一支軌上的器具會互相靠齊。
   伺服、濾波器、風扇、再生電阻、接地銅板一般用螺絲鎖底板，不吸附。 */
const NO_DIN=new Set(['fn3270','fn2010','gnd13','gnd15','mec10','rxlg','fan4','diode','diode-coil']);
const isRail=d=>!!d&&tplOf(d).noOv;
const railH=r=>{const t=tplOf(r);return t.w>=t.h;};
function dinOk(d){
  if(!d||d.on||attachOf(d)||d.sheet!=='plate'||d.rot===90||d.rot===270||NO_DIN.has(d.tpl)) return false;
  const t=tplOf(d);return !t.noOv&&t.cat!==C5&&t.cat!==C9;
}
// 掛在這支鋁軌上的器具：高度中心對到軌道中心，水平中心落在軌道範圍內
function mountedOn(r){
  if(!isRail(r)||!railH(r)) return [];
  const rt=tplOf(r),cy=r.y+rt.h/2;
  return S.devices.filter(d=>{
    if(d===r||d.sheet!==r.sheet||!dinOk(d)) return false;
    const t=tplOf(d),cx=d.x+t.w/2;
    return Math.abs(d.y+t.h/2-cy)<.6&&cx>=r.x&&cx<=r.x+rt.w;
  });
}
// 移動器具時要一起帶走的：鋁軌上的器具，以及這些器具（含自己）的正面附件
function carried(d){const base=isRail(d)?mountedOn(d):[],g=ilockGroup(d).filter(x=>!base.includes(x));return [...new Set([...base,...g,...[d,...base,...g].flatMap(riders)])].filter(x=>x!==d);}
// 正面附件拖到電磁接觸器上：置中裝上；離開就拆下
function hostSnap(o,x,y){
  const t=tplOf(o),c={x:x+t.w/2,y:y+t.h/2},below=attachOf(o)==='below'||attachOf(o)==='under';
  // 掛在下方的附件：拖到驅動器上或驅動器正下方都算
  // 串接模組：拖到主機右邊（或左邊）的串接區就插進那個位置；離開就拆下，原本那串重新排
  if(t.chainKind){const prev=o.on&&devOf(o.on),p=x+t.w/2,q=y+t.h/2;
    const h=S.devices.find(d=>d!==o&&!d.on&&chainOk(d,o)&&d.sheet===o.sheet&&inR({x:p,y:q},chainZone(d,o)));
    if(!h){delete o.on;delete o.chain;if(prev)chainReflow(prev);return null;}
    const k=chainPick(h,o,p);o.on=h.id;o.chain=k-0.5;if(prev&&prev!==h)chainReflow(prev);
    if(S.devices.includes(o))chainReflow(h);else{const list=chainOf(h,t.chainKind),ht=tplOf(h);let xx=t.chainKind==='r'?h.x+ht.w:h.x;list.slice(0,k).forEach(m=>{xx+=t.chainKind==='r'?tplOf(m).w:-tplOf(m).w;});o.x=r1(t.chainKind==='r'?xx:xx-t.w);o.y=h.y;}
    return h.id;}
  const h=S.devices.find(d=>{if(!hostOk(d,o))return false;const R=rectOf('dev',d);return inR(c,below?{x:R.x,y:R.y,w:R.w,h:R.h+t.h+12}:R);});
  if(!h){delete o.on;delete o.rack;return null;}
  if(t.rackKind){const i=rackPick(h,o,c.x);if(i==null){delete o.on;delete o.rack;return null;}o.rack=i;}
  placeOn(o,h);o.on=h.id;return h.id;
}
function shiftAll(list,dx,dy,sheet){list.forEach(d=>{d.x=r1(d.x+dx);d.y=r1(d.y+dy);d.sheet=sheet;});}
// 拖曳時呼叫：x、y 是未對齊格點的位置。吸附成功回傳鋁軌 id
function railSnap(o,x,y){
  if(!dinOk(o)) return null;
  const t=tplOf(o),cx=x+t.w/2,cyD=y+t.h/2,reach=Math.max(12,t.h*.3);
  let best=null,bd=reach;
  for(const r of S.devices){
    if(!isRail(r)||r.sheet!==o.sheet||!railH(r)) continue;
    const rt=tplOf(r),d=Math.abs(cyD-(r.y+rt.h/2));
    if(cx>=r.x&&cx<=r.x+rt.w&&d<bd){bd=d;best=r;}
  }
  if(!best) return null;
  const rt=tplOf(best);
  o.y=r1(best.y+rt.h/2-t.h/2);o.x=Math.round(x);
  // 靠齊：左右邊緣離相鄰器具或軌道端點很近時貼齊
  const tol=Math.max(3,8/view.k);let fix=null,fd=tol;
  const edge=(v)=>{const d=Math.abs(v-o.x);if(d<fd){fd=d;fix=v;}};
  mountedOn(best).forEach(n=>{if(n===o)return;const nw=tplOf(n).w;edge(n.x+nw);edge(n.x-t.w);});
  edge(best.x);edge(best.x+rt.w-t.w);
  if(fix!==null) o.x=r1(fix);
  return best.id;
}
function syncSheet(o){
  const r=picked.k==='dev'?rectOf('dev',o):rectOf('duct',o);
  o.sheet=sheetAt({x:r.x+r.w/2,y:r.y+r.h/2});
  if(picked.k==='duct') o.sheet=ductSheet(r);
}
// 線槽在箱子裡算底板、在面板上算面板，其他地方（現場區、箱子外面）算箱外線槽（走線架、浪管）
function ductSheet(r){const c={x:r.x+r.w/2,y:r.y+r.h/2};if(useDoor()&&inR(c,sheetRect('door')))return 'door';return inR(c,boxRect())?'plate':'field';}
function moveHtml(horizOnly){
  const b=(d,t,l)=>`<button class="tool" data-mv="${d}" aria-label="${l}">${t}</button>`;
  return `<div><div class="sub-h">移動距離 mm</div><div class="row" style="justify-content:flex-start;align-items:center"><input id="mvD" type="number" min="0.1" step="1" value="${moveStep}" aria-label="移動距離" style="width:72px;border:1px solid var(--line);background:var(--panel-2);border-radius:5px;padding:5px 6px;font-family:var(--mono);font-size:12.5px">${b('l','←','向左')}${horizOnly?'':b('u','↑','向上')+b('d','↓','向下')}${b('r','→','向右')}</div></div>`;
}
function gapsOf(d){
  const a=rectOf('dev',d),R=devRef(d),g={l:a.x-R.x,r:R.x+R.w-a.x-a.w,u:a.y-R.y,d:R.y+R.h-a.y-a.h},n={l:'邊',r:'邊',u:'邊',d:'邊'};
  const hit=(id,r)=>{
    const ov=a.y<r.y+r.h&&r.y<a.y+a.h,oh=a.x<r.x+r.w&&r.x<a.x+a.w;
    if(ov){const L=a.x-(r.x+r.w),G=r.x-(a.x+a.w);if(L>=0&&L<g.l){g.l=L;n.l=id;}if(G>=0&&G<g.r){g.r=G;n.r=id;}}
    if(oh){const U=a.y-(r.y+r.h),D=r.y-(a.y+a.h);if(U>=0&&U<g.u){g.u=U;n.u=id;}if(D>=0&&D<g.d){g.d=D;n.d=id;}}
  };
  S.devices.forEach(o=>{if(o!==d&&o.sheet===d.sheet&&!tplOf(o).noOv)hit(o.tag,rectOf('dev',o));});
  S.ducts.forEach(c=>{if(c.sheet===d.sheet)hit(c.id,rectOf('duct',c));});
  const f=k=>`${r1(g[k])}（${esc(n[k])}）`;
  return `<dt>左間距</dt><dd>${f('l')}</dd><dt>右間距</dt><dd>${f('r')}</dd><dt>上間距</dt><dd>${f('u')}</dd><dt>下間距</dt><dd>${f('d')}</dd>`;
}
function rotatePicked(){
  if(multi.length){rotateMulti();return true;}
  if(!picked||picked.k!=='dev') return false;
  const d=devOf(picked.id);if(!d) return false;
  const a=tplOf(d),cx=d.x+a.w/2,cy=d.y+a.h/2;
  d.rot=((d.rot||0)+90)%360;if(!d.rot)delete d.rot;
  const b=tplOf(d);d.x=Math.round((cx-b.w/2)/5)*5;d.y=Math.round((cy-b.h/2)/5)*5;
  riders(d).forEach(r=>placeOn(r,d));
  commit();recompute();return true;
}
function deleteSel(){
  if(multi.length){deleteMulti();return true;}
  if(!sel&&!picked&&selCab&&cabOf(selCab)){askDelCable(cabOf(selCab));return true;} // 選取整條電纜：問一次再刪
  if(sel){S.wires=S.wires.filter(w=>w.id!==sel);sel=null;commit();recompute();return true;}
  if(picked){
    if(picked.k==='dev'){const dd=devOf(picked.id),hh=dd&&dd.on&&tplOf(dd).chainKind&&devOf(dd.on),kids=dd?kidsOf(dd):[],ids=new Set([picked.id,...kids.map(k=>k.id)]);
      S.devices=S.devices.filter(d=>!ids.has(d.id));S.wires=S.wires.filter(w=>!ids.has(w.a.d)&&!ids.has(w.b.d));if(hh)chainReflow(hh);if(ids.has(filt.dev))filt.dev='';
      if(kids.length)toast(`${dd.tag} 連同 ${kids.length} 個附件（${kids.slice(0,4).map(k=>k.tag).join('、')}${kids.length>4?'…':''}）一起刪除，按 Ctrl＋Z 可以復原`);}
    else if(picked.k==='gland') S.glands=S.glands.filter(g=>g.id!==picked.id);
    else if(picked.k==='zone'){
      const z=S.fields.find(x=>x.id===picked.id),n=S.devices.filter(d=>inZone(z,d)).length;
      if(S.fields.length<=1){toast('至少要留一個現場區');return true;}
      if(n){toast(`${z.name}裡還有 ${n} 個器具，請先移走或刪除`);return true;}
      S.fields=S.fields.filter(x=>x!==z);
    }
    else S.ducts=S.ducts.filter(d=>d.id!==picked.id);
    picked=null;commit();recompute();return true;
  }
  return false;
}
// 空白鍵按住時，左鍵拖曳平移（筆電觸控板沒有中鍵）
let spaceDown=false;
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)){if(!spaceDown){spaceDown=true;svg.classList.add('panning');}e.preventDefault();}});
document.addEventListener('keyup',e=>{if(e.code==='Space'){spaceDown=false;svg.classList.remove('panning');}});
window.addEventListener('blur',()=>{spaceDown=false;svg.classList.remove('panning');});
// 操作設定：存在這台電腦的瀏覽器，不跟著專案
function opPref(){try{return Object.assign({drag:'cad'},JSON.parse(localStorage.getItem('wiring-sim-ops')||'{}'));}catch(_){return {drag:'cad'};}}
function setOpPref(k,v){const p=opPref();p[k]=v;try{localStorage.setItem('wiring-sim-ops',JSON.stringify(p));}catch(_){}updateHint();}
function opDialog(open){$('opDlg').hidden=!open;if(open){const p=opPref();document.querySelectorAll('[name="opLook"]').forEach(r=>r.checked=r.value===(p.look==='simple'?'simple':'real'));document.querySelectorAll('[name="opDrag"]').forEach(r=>r.checked=r.value===p.drag);$('opClose').focus();}else $('opB').focus();}
// 全螢幕：不是每個人都知道 F11，給一個按鈕；瀏覽器不支援（例如 iPhone Safari）就不顯示
{const de=document.documentElement,on=()=>document.fullscreenElement||document.webkitFullscreenElement;
 if(document.fullscreenEnabled||document.webkitFullscreenEnabled){const b=$('fsB');b.hidden=false;
  const upd=()=>{const t=on()?'結束全螢幕':'全螢幕';b.querySelector('.fs-t').textContent=t;b.setAttribute('aria-label',t);b.setAttribute('aria-pressed',on()?'true':'false');};
  b.onclick=()=>{try{const r=on()?(document.exitFullscreen||document.webkitExitFullscreen).call(document):(de.requestFullscreen||de.webkitRequestFullscreen).call(de);if(r&&r.catch)r.catch(()=>toast('瀏覽器不允許全螢幕，可以按 F11'));}catch(e){toast('瀏覽器不允許全螢幕，可以按 F11');}};
  document.addEventListener('fullscreenchange',upd);document.addEventListener('webkitfullscreenchange',upd);upd();}}
$('opB').onclick=()=>opDialog(true);$('opClose').onclick=()=>opDialog(false);
$('opDlg').addEventListener('click',e=>{if(e.target===$('opDlg'))opDialog(false);});
document.querySelectorAll('[name="opLook"]').forEach(r=>r.onchange=()=>{if(r.checked){setOpPref('look',r.value);renderBoard();renderWires();if(mode==='sim')simRefresh();toast(r.value==='simple'?'器具改成簡化圖':'器具改成實體圖');}});
document.querySelectorAll('[name="opDrag"]').forEach(r=>r.onchange=()=>{if(r.checked){setOpPref('drag',r.value);toast(r.value==='cad'?'改成 CAD 方式：左鍵拖曳空白處框選，中鍵拖曳平移':'改成舊方式：左鍵拖曳空白處平移，Shift＋拖曳框選');}});
document.addEventListener('keydown',e=>{
  if(!$('ed').hidden) return;
  const typing=/INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?$('redo').click():$('undo').click();return;}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();$('redo').click();return;}
  if(!$('setDlg').hidden){if(e.key==='Escape')setDialog(false);return;}
  if(!$('opDlg').hidden){if(e.key==='Escape')opDialog(false);return;}
  if(!$('askDlg').hidden){if(e.key==='Escape')askClose();return;}
  if(!$('specDlg').hidden){if(e.key==='Escape')specClose();return;}
  if(noteAdd&&e.key==='Escape'){noteAdd=false;renderList();updateHint();return;}
  if(rewire&&e.key==='Escape'){rewire=null;toast('已取消改接');renderOverlay();updateHint();return;}
  if((mode==='view'||mode==='sim')&&!typing){
    const k=e.key.toLowerCase();
    if(e.key==='Escape'){sel=null;picked=null;selCab=null;renderList();renderWires();renderDetail();return;}
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey){if(k==='w')setMode('wire');else if(k==='m')setMode('place');}
    if(((e.ctrlKey||e.metaKey)&&['z','y','v','a'].includes(k))||/^(Delete|Backspace|Arrow)/.test(e.key))e.preventDefault();
    return;
  }
  if(typing) return;
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey){
    const k=e.key.toLowerCase();
    if(k==='a'&&mode==='place'){e.preventDefault();selectAll();return;}
    if(k==='c'&&mode==='place'&&multi.length){clip=makeClipMulti();e.preventDefault();toast(`已複製 ${multi.length} 個物件，按 Ctrl＋V 貼上`);return;}
    if(k==='v'&&clip&&clip.k==='multi'&&!draft){e.preventDefault();pasteHereMulti();return;}
    if(k==='c'&&mode==='place'&&picked){const o=pickedObj();if(o){clip=makeClip(picked.k,o);e.preventDefault();toast(`已複製 ${clipName(clip)}，按 Ctrl＋V 貼上`);}return;}
    if(k==='v'&&clip&&!draft){e.preventDefault();pasteHere();return;}
  }
  if(placing){if(e.key==='Escape'){stopPlacing();return;}if((e.key==='r'||e.key==='R')&&!e.ctrlKey&&!e.metaKey){e.preventDefault();placing.rot=(placing.rot+90)%360;if(placing.last)placeMove(placing.last);return;}}
  if(e.key==='Escape'){if(draft)cancelDraft();else if(cabPick){stopPick('已停止在圖上接芯線');}else{sel=null;picked=null;multi=[];selCab=null;coreEdit=null;renderList();renderWires();renderDetail();updateHint();}return;}
  if(draft&&draft.pop&&e.key==='Enter'){e.preventDefault();finishWire();return;}
  if(draft&&!draft.pop&&e.key==='Backspace'){e.preventDefault();if(draft.wps.length){draft.wps.pop();renderOverlay();updateHint();}else cancelDraft();return;}
  if(draft) return;
  if(e.key==='Delete'||e.key==='Backspace'){if(deleteSel())e.preventDefault();return;}
  if((e.key==='r'||e.key==='R')&&rotatePicked()){e.preventDefault();return;}
  const arrow={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u',ArrowDown:'d'}[e.key];
  if(arrow&&mode==='place'&&(picked||multi.length)&&moveBy(arrow,false)){e.preventDefault();return;}
  if(e.key==='w'||e.key==='W')setMode('wire');
  if(e.key==='v'||e.key==='V')setMode('view');
  if(e.key==='m'||e.key==='M')setMode('place');
});

/* 面板事件 */
$('mWire').onclick=()=>setMode('wire');
$('mPlace').onclick=()=>setMode('place');
$('mView').onclick=()=>setMode('view');
$('mSim').onclick=()=>setMode('sim');
$('undo').onclick=()=>{stopPlacing();if(!hist.u.length)return;hist.r.push(JSON.stringify(S));draft=null;closePop();restore(hist.u.pop());};
$('redo').onclick=()=>{if(!hist.r.length)return;hist.u.push(JSON.stringify(S));draft=null;closePop();restore(hist.r.pop());};
$('bundle').onclick=e=>{bundle=!bundle;e.currentTarget.setAttribute('aria-pressed',bundle);computeRoutes();renderWires();};
$('labels').onclick=e=>{showNo=!showNo;e.currentTarget.setAttribute('aria-pressed',showNo);applyView();};
$('zi').onclick=()=>{const r=svg.getBoundingClientRect();zoomAt(1.35,r.width/2,r.height/2);};
$('zo').onclick=()=>{const r=svg.getBoundingClientRect();zoomAt(1/1.35,r.width/2,r.height/2);};
$('fit').onclick=fit;
$('vPlate').onclick=()=>fitSheet('plate');$('vDoor').onclick=()=>fitSheet('door');$('vField').onclick=()=>fitSheet('field');
$('newTpl').onclick=()=>openEditor(null,null);
/* 在 Claude Artifact 內改走平台的存檔對話框；其他環境 dlReady 為 null */
const dlReady=window.claude&&window.claude.use?window.claude.use('downloads'):Promise.resolve(null);
function showIO(text){$('ioText').value=text;$('io').hidden=false;$('ioText').focus();$('ioText').select();}
$('ioClose').onclick=()=>{$('io').hidden=true;};
$('ioCopy').onclick=()=>{
  const fb=()=>{$('ioText').focus();$('ioText').select();toast('請按 Ctrl+C 複製已選取的內容');};
  if(navigator.clipboard) navigator.clipboard.writeText($('ioText').value).then(()=>toast('已複製'),fb); else fb();
};
async function saveFile(name,data,okMsg){
  let dl=null;try{dl=await dlReady;}catch(_){}
  if(!dl){ /* 一般網頁（GitHub Pages、本機）：直接用瀏覽器下載 */
    try{
      const url=URL.createObjectURL(new Blob([data],{type:name.endsWith('.csv')?'text/csv;charset=utf-8':'application/json'}));
      const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),10000);toast(okMsg);
    }catch(_){showIO(data);}
    return;
  }
  try{await dl.save({filename:name,data});toast(okMsg);}
  catch(err){
    if(err&&err.code==='declined') toast('已取消匯出');
    else if(err&&err.code==='rate_limited') toast('已有存檔視窗開啟中，請先處理');
    else showIO(data);
  }
}
const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}`;};
$('exportB').onclick=()=>saveFile(`配線專案-${stamp()}.json`,JSON.stringify(S,null,1),'已匯出專案檔');
$('listCsv').onclick=exportCsv;
$('printB').onclick=()=>{try{window.print();}catch(_){toast('這個檢視無法列印，請下載後用瀏覽器開啟');}};
$('importB').onclick=()=>$('importF').click();
$('importF').onchange=e=>{
  const f=e.target.files[0];e.target.value='';if(!f) return;
  {const big=fileTooBig(f);if(big){toast(big+'，盤面沒有變更');return;}}
  const r=new FileReader();
  r.onerror=()=>toast('讀不到這個檔案，請重新選擇');
  r.onload=()=>{
    let n=null;try{n=normalize(JSON.parse(r.result));}catch(_){}
    if(!n){toast('這不是配線專案檔，盤面沒有變更');return;}
    S=n.state;resetUi();commit();recompute();renderPalette();fit();
    const ud=mode==='view'||mode==='sim'?'切到配線或擺放模式可按復原':'可按復原';toast(n.dropped?`已匯入，略過 ${n.dropped} 筆無法辨識的資料；${ud}`:`已匯入專案；${ud}`);
  };
  r.readAsText(f);
};
function resetUi(){draft=null;closePop();sel=null;selCab=null;cabPick=null;coreEdit=null;cabForm=false;picked=null;multi=[];filt.color=null;filt.gauge=null;filt.dev='';filt.kind=null;}
// 箱體或底板改尺寸時，面板與現場區的原點會移動，裡面的東西要一起平移
function withShift(fn){
  const d0=doorO(),f0=fieldO();fn();
  const d1=doorO(),f1=fieldO(),dd={x:d1.x-d0.x,y:d1.y-d0.y},df={x:f1.x-f0.x,y:f1.y-f0.y};
  const mv=(o,s)=>{if(s==='door'){o.x+=dd.x;o.y+=dd.y;}else if(s==='field'){o.x+=df.x;o.y+=df.y;}};
  S.devices.forEach(o=>mv(o,o.sheet));S.ducts.forEach(o=>mv(o,o.sheet));S.fields.forEach(z=>mv(z,'field'));
}
const sizeInput=(id,fn,shift)=>{$(id).onchange=e=>{const v=Number(e.target.value);if(e.target.value===''||!isFinite(v)){syncSizes();return;}if(shift)withShift(()=>fn(v));else fn(v);commit();e.target.blur();recompute();if(!view.manual)fit();};};
sizeInput('bw',v=>S.box.w=Math.max(100,v),true);sizeInput('bh',v=>S.box.h=Math.max(100,v),true);
sizeInput('bd',v=>S.box.d=Math.max(50,v));sizeInput('bk',v=>S.box.back=Math.max(0,v));
sizeInput('pw',v=>S.plate.w=Math.max(100,v),true);sizeInput('ph',v=>S.plate.h=Math.max(100,v),true);
sizeInput('dw',v=>S.door.w=Math.max(100,v));sizeInput('dh',v=>S.door.h=Math.max(100,v));
sizeInput('hy',v=>S.hinge=v);
$('warnMixed').onchange=e=>{if(e.target.checked)S.warnMixedNo=true;else delete S.warnMixedNo;commit();recompute();};
$('dm').onchange=e=>{
  const v=e.target.value,n=S.devices.filter(d=>d.sheet==='door').length;
  if(v==='none'&&n){toast(`面板上還有 ${n} 個器具，請先移走或刪除`);e.target.value=S.doorMode||'door';return;}
  S.doorMode=v;commit();e.target.blur();recompute();if(!view.manual)fit();renderList();
};sizeInput('fl',v=>S.fillLimit=Math.min(100,Math.max(5,v)));
$('issues').addEventListener('click',e=>{
  const b=e.target.closest('[data-iss]');if(!b)return;const x=ISSUES[Number(b.dataset.iss)];if(!x)return;
  if(x.k==='cable'){selectCable(x.id);if(mode==='place')setMode('wire');selCab=x.id;renderList();renderWires();renderDetail();updateHint();return;}
  if(mode==='view'){sel=x.k==='wire'?x.id:null;picked=x.k&&x.k!=='wire'&&x.k!=='doormode'?{k:x.k,id:x.id}:null;renderList();renderWires();renderDetail();return;}
  if(x.k==='doormode'){setDialog(true);const dm=$('dm');dm.focus();dm.classList.add('flash');setTimeout(()=>dm.classList.remove('flash'),1600);return;}
  if(x.k==='wire'){if(mode!=='wire')setMode('wire');picked=null;sel=x.id;}
  else{if(mode!=='place')setMode('place');sel=null;picked={k:x.k,id:x.id};}
  recompute();
});
$('sample').onclick=()=>{S=normalize(sampleState()).state;resetUi();commit();recompute();renderPalette();fit();};
/* 清除選單：先選範圍，再在選單內確認；箱體尺寸、面板模式、現場區與自訂器具都保留 */
const CLEAR={
  wires:{n:'只清除線',what:()=>`${S.wires.length} 條線`,ok:()=>S.wires.length>0,run:()=>{S.wires=[];S.cables=[];}},
  devs:{n:'清除器具和線',what:()=>`${S.devices.length} 個器具、${S.wires.length} 條線`,ok:()=>S.devices.length+S.wires.length>0,run:()=>{S.devices=[];S.wires=[];S.cables=[];}},
  all:{n:'全部清空',what:()=>`${S.devices.length} 個器具、${S.wires.length} 條線、${S.ducts.length} 條線槽、${S.glands.length} 個出線口`,ok:()=>S.devices.length+S.wires.length+S.ducts.length+S.glands.length>0,run:()=>{S.devices=[];S.wires=[];S.ducts=[];S.glands=[];S.cables=[];}}
};
function clearMenu(step){
  const m=$('clearM');
  if(step){
    const c=CLEAR[step];
    m.innerHTML=`<p class="mq">確定要${c.n.replace('只','')}？<br><b>會刪除 ${esc(c.what())}</b><br>刪除後可以按「復原」救回。</p><div class="row"><button class="tool" data-clr="">取消</button><button class="tool danger" data-clr-go="${step}">確定清除</button></div>`;
    placeMenu(m);m.querySelector('[data-clr-go]').focus();return;
  }
  m.innerHTML=Object.entries(CLEAR).map(([k,c])=>`<button class="mi" role="menuitem" data-clr="${k}"${c.ok()?'':' disabled'}><span>${c.n}</span><small>${esc(c.what())}</small></button>`).join('')+`<div style="padding:4px 8px 2px"><span class="note">會保留哪些 ${hq('clear')}</span>${hn('clear','箱體尺寸、面板設定、現場區與自訂器具都會保留。')}</div>`;
}
// 下拉選單打開後確認在畫面內：預設對齊按鈕右緣往左展開，左邊超出就改往右，右邊超出就往左移
function placeMenu(m){
  m.style.left='';m.style.right='0';
  const r=m.getBoundingClientRect(),W=document.documentElement.clientWidth,pr=m.offsetParent.getBoundingClientRect();
  if(r.left<8){m.style.right='auto';m.style.left=Math.min(0,W-8-r.width-pr.left)+'px';if(m.getBoundingClientRect().left<8)m.style.left=(8-pr.left)+'px';}
  else if(r.right>W-8){m.style.right=(r.right-(W-8))+'px';}
}
/* 檔案選單：匯出、匯入、列印、範例。點了項目就關閉 */
function setFileMenu(open){$('fileM').hidden=!open;$('fileB').setAttribute('aria-expanded',open);if(open){placeMenu($('fileM'));const f=$('fileM').querySelector('.mi:not(:disabled)');if(f)f.focus();}}
$('fileB').onclick=e=>{e.stopPropagation();setClearMenu(false);setFileMenu($('fileM').hidden);};
$('fileM').addEventListener('click',e=>{if(e.target.closest('.mi'))setFileMenu(false);});
document.addEventListener('click',e=>{if(!$('fileM').hidden&&!e.target.closest('#fileM,#fileB'))setFileMenu(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('fileM').hidden){setFileMenu(false);$('fileB').focus();e.stopImmediatePropagation();}},true);
function setClearMenu(open){$('clearM').hidden=!open;$('clearB').setAttribute('aria-expanded',open);if(open){clearMenu(null);placeMenu($('clearM'));const f=$('clearM').querySelector('.mi:not(:disabled)');if(f)f.focus();}}
$('clearB').onclick=e=>{e.stopPropagation();setFileMenu(false);setClearMenu($('clearM').hidden);};
$('clearM').addEventListener('click',e=>{
  e.stopPropagation();const b=e.target.closest('button');if(!b)return;
  if(b.dataset.clrGo){const c=CLEAR[b.dataset.clrGo],msg=c.what();c.run();filt.dev='';resetUi();setClearMenu(false);commit();recompute();toast(`已清除 ${msg}；可按復原`);return;}
  if(b.dataset.clr) clearMenu(b.dataset.clr); else setClearMenu(false);
});
document.addEventListener('click',e=>{if(!$('clearM').hidden&&!e.target.closest('#clearM,#clearB'))setClearMenu(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('clearM').hidden){setClearMenu(false);$('clearB').focus();e.stopImmediatePropagation();}},true);
try{ if(localStorage.getItem(OLDKEY)&&!localStorage.getItem(KEY)) $('oldDraft').hidden=false; }catch(_){}
$('oldDraft').onclick=()=>{
  try{const n=normalize(JSON.parse(localStorage.getItem(OLDKEY)));if(n){S=n.state;resetUi();commit();recompute();fit();toast('已讀回舊版暫存；可按復原');}}catch(_){toast('舊版暫存讀取失敗');}
  $('oldDraft').hidden=true;
};
/* 說明 */
$('helpB').onclick=()=>setHelp($('helpP').hidden);
$('helpClose').onclick=()=>setHelp(false);
$('helpReset').onclick=()=>{try{localStorage.removeItem('wiring-sim-help-seen');}catch(_){}setHelp(false);helpDot();toast('已重設：還沒看過的提示會在「? 說明」上顯示小紅點');};
// ? 按鈕：展開或收合旁邊的說明（用捕獲階段，選單裡的 ? 也能用，不會把選單關掉）
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.hq');if(!b)return;
  e.stopPropagation();e.preventDefault();
  const k=b.dataset.help,open=!helpOpen.has(k);if(open)helpOpen.add(k);else helpOpen.delete(k);
  document.querySelectorAll(`.hq[data-help="${k}"]`).forEach(x=>x.setAttribute('aria-expanded',open));
  document.querySelectorAll(`[data-helpfor="${k}"]`).forEach(x=>x.hidden=!open);
},true);
/* 盤面設定視窗：欄位 id 不變，原本的尺寸輸入處理照常運作 */
function setDialog(open){
  $('setDlg').hidden=!open;
  if(open){syncSizes();$('bw').focus();}else $('setOpen').focus();
}
$('setOpen').onclick=()=>setDialog(true);
$('leftClose').onclick=()=>setLeft(true,true);
$('leftOpen').onclick=$('leftLib').onclick=()=>{setLeft(false,true);$('libQ').focus();};
$('leftSet').onclick=()=>setDialog(true);
$('setClose').onclick=()=>setDialog(false);
$('setDlg').addEventListener('click',e=>{if(e.target===$('setDlg'))setDialog(false);});
$('libQ').oninput=renderPalette;
// 器具庫捲下去後出現「回到最上」
{const sc=document.querySelector('#left .scroll'),tt=$('toTop');
 sc.addEventListener('scroll',()=>{tt.hidden=sc.scrollTop<300;},{passive:true});
 tt.onclick=()=>{const rm=matchMedia('(prefers-reduced-motion: reduce)').matches;sc.scrollTo({top:0,behavior:rm?'auto':'smooth'});};}
$('palette').addEventListener('click',e=>{
  // 自訂器具的編輯、複製、刪除
  if(e.target.id==='cusClean'){cleanCustomAsk();return;}
  {const b=e.target.closest('[data-tpl-ed],[data-tpl-cp],[data-tpl-del]');if(b){
    if(b.dataset.tplEd){openEditor(b.dataset.tplEd,null);return;}
    if(b.dataset.tplCp){openEditor(b.dataset.tplCp,null,{copy:true});return;}
    const id=b.dataset.tplDel,used=S.devices.filter(d=>d.tpl===id),builtin=!!TPL[id];
    if(used.length&&!builtin){toast(`還有 ${used.length} 個器具在用（${used.slice(0,6).map(d=>d.tag).join('、')}${used.length>6?'…':''}），先刪掉或換掉才能刪除`);return;}
    const t=S.tpls[id];delete S.tpls[id];commit();recompute();renderPalette();
    toast(builtin?`「${t.n}」已換回原廠設定${used.length?`（${used.length} 個器具一起換回，接點不同的線會移除；可以按復原）`:''}`:`已刪除自訂器具「${t.n}」，可以按復原`);return;}}
  const b=e.target.closest('button');if(!b)return;
  if(mode==='view'&&b.matches('.lib')){toast('檢視模式不能新增，按「擺放」或「接線」切換');return;}
  if(b.dataset.add){
    // 器具跟著滑鼠走、點一下放下（像 CAD 插入圖塊）；選取基板時點 Q 模組則直接裝到第一個空槽
    {const t0=resolveTpl(b.dataset.add),pd0=picked&&picked.k==='dev'&&devOf(picked.id),h0=pd0&&(tplOf(pd0).rack?pd0:pd0.on&&devOf(pd0.on));
      if(!(t0.rackKind&&h0&&rackPick(h0,{tpl:b.dataset.add,sheet:h0.sheet},h0.x)!=null)){startPlacing(b.dataset.add);return;}}
    const base=resolveTpl(b.dataset.add);let i=1;while(tagUsed(base.pre+i))i++;
    const vc=viewCenter(),zp=picked&&picked.k==='zone'&&S.fields.find(z=>z.id===picked.id),pd=picked&&picked.k==='dev'&&devOf(picked.id);
    const zone=zp||zoneAt(vc)||(pd&&pd.sheet==='field'&&zoneOf(pd))||S.fields[0];
    const id=base.pre+i,sheet=base.sheet==='door'&&!useDoor()?'plate':base.sheet||'plate',R=sheet==='field'?zone:sheet==='plate'?boxRect():sheetRect(sheet),d={id,tag:id,tpl:b.dataset.add,sheet,x:0,y:0};
    if(base.gen) d.count=base.cnt;
    const t=resolveTpl(b.dataset.add,d.count),BR=boxRect(),freeOut=!inR(vc,BR)&&!zoneAt(vc)&&!(useDoor()&&inR(vc,sheetRect('door')));
    const c=base.outside?(freeOut?vc:{x:BR.x+BR.w/2,y:BR.y-t.h/2-20}):inR(vc,R)?vc:{x:R.x+R.w/2,y:R.y+R.h/2}; // 畫面中央在該區域內就放在畫面中央；箱外器具預設放在箱子上方
    d.x=Math.round((c.x-t.w/2)/5)*5;d.y=Math.round((c.y-t.h/2)/5)*5;
    S.devices.push(d);
    // 插槽模組：選取中的是基板（或基板上的模組）就直接裝到第一個空槽
    if(t.rackKind){const h=pd&&(tplOf(pd).rack?pd:pd.on&&devOf(pd.on));const i=h&&h.sheet===d.sheet?rackPick(h,d,h.x):null;if(i!=null){d.on=h.id;d.rack=i;placeOn(d,h);}}
    setMode('place');picked={k:'dev',id};
  }else if(b.dataset.ductAdd){
    let i=1;while(S.ducts.some(d=>d.id==='D'+i))i++;
    // 畫面中央在箱子裡就放在那裡；在箱子外面（現場區或箱子旁邊）就放成箱外線槽；在面板上則放回底板中央
    const h=b.dataset.ductAdd==='h',wd=Number(b.dataset.dw),w=h?300:wd,hh=h?wd:300,vc=viewCenter(),onDoor=useDoor()&&inR(vc,sheetRect('door')),c=onDoor?{x:S.plate.w/2,y:S.plate.h/2}:vc;
    const nd={id:'D'+i,sheet:'plate',dp:Number(b.dataset.dd),x:Math.round((c.x-w/2)/5)*5,y:Math.round((c.y-hh/2)/5)*5,w,h:hh};nd.sheet=ductSheet(nd);S.ducts.push(nd);
    setMode('place');picked={k:'duct',id:'D'+i};
  }else if(b.dataset.zoneAdd!==undefined){
    let i=1;while(S.fields.some(z=>z.id==='Z'+i))i++;
    const W=Math.min(600,S.box.w),r=freeZoneSpot(W,FIELD_H);
    S.fields.push({id:'Z'+i,name:'現場 '+i,x:r.x,y:r.y,w:W,h:FIELD_H,route:'auto'});
    setMode('place');picked={k:'zone',id:'Z'+i};
  }else if(b.dataset.glandAdd){
    let i=1;while(S.glands.some(g=>g.id==='G'+i))i++;
    const vc=viewCenter(),B=boxRect(),gx=vc.x>B.x+8&&vc.x<B.x+B.w-8?vc.x:S.plate.w/2;
    S.glands.push({id:'G'+i,x:Math.round(gx/5)*5,spec:b.dataset.glandAdd});
    setMode('place');picked={k:'gland',id:'G'+i};
  }else return;
  commit();recompute();reveal(pickedBox());
});
$('list').addEventListener('click',e=>{const b=e.target.closest('[data-wl]');if(!b)return;const v=sel===b.dataset.wl?null:b.dataset.wl;if(mode==='place')setMode('wire');sel=v;renderList();renderDetail();applyWireClasses();updateHint();});
$('list').addEventListener('pointerover',e=>{const b=e.target.closest('[data-wl]');const v=b?b.dataset.wl:null;if(v!==listHover){listHover=v;applyWireClasses();}});
$('list').addEventListener('pointerleave',()=>{listHover=null;applyWireClasses();});
$('detail').addEventListener('change',e=>{if(e.target.id==='mvD'){const v=Number(e.target.value);if(v>0)moveStep=v;else e.target.value=moveStep;}});
$('detail').addEventListener('change',e=>{
  if(e.target.dataset.slot===undefined) return;
  const d=picked&&devOf(picked.id);if(!d) return;
  const L=(d.labels||[]).slice();L[Number(e.target.dataset.slot)]=e.target.value.trim().slice(0,10);
  for(let i=0;i<L.length;i++) if(L[i]==null) L[i]='';
  setSlots(d,L);
});
// 新增線徑、顏色名稱的輸入框按 Enter 等於按旁邊的「新增」
['detail','pop'].forEach(id=>$(id).addEventListener('keydown',e=>{
  if(e.key!=='Enter'||!e.target.closest('.newc'))return;const b=e.target.closest('.newc').querySelector('button');if(b){e.preventDefault();e.stopPropagation();b.click();}
}));
$('detail').addEventListener('input',e=>{if(e.target.id==='mvD'){const v=Number(e.target.value);if(v>0)moveStep=v;}});
$('detail').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.pw){sel=b.dataset.pw;renderList();renderDetail();applyWireClasses();return;} // 點並線跳過去
  if(b.id==='delWire'||b.id==='delPicked'){deleteSel();return;}
  if(b.dataset.mv){moveBy(b.dataset.mv,true);return;}
  if(b.id==='rotDev'){rotatePicked();return;}
  if(b.id==='detachAux'){const d=devOf(picked.id),h=d&&devOf(d.on);if(!h)return;delete d.on;if(BAT_VAR.has(d.tpl))d.tpl=BAT_BASE;d.x=r1(h.x+tplOf(h).w+10);commit();recompute();toast(`已把 ${d.tag} 從 ${h.tag} 拆下`);return;}
  if(b.id==='slotRevert'){const d=devOf(picked.id),src=slotSource(d);if(!src)return;revertSlots(d,src);commit();recompute();renderPalette();toast(`已換回 ${TPL[src].n}，可以每片填端子號；可按復原`);return;}
  if(b.id==='lkAdd'||b.dataset.lkdel!==undefined){
    const d=devOf(picked.id);if(!d)return;
    if(b.dataset.lkdel!==undefined){d.links.splice(Number(b.dataset.lkdel),1);if(!d.links.length)delete d.links;commit();recompute();return;}
    const ids=[...$('detail').querySelectorAll('[data-lk]:checked')].map(x=>x.dataset.lk);
    if(ids.length<2){toast('至少勾 2 個接點');return;}
    // 勾到的接點已經在某幾組：那幾組併成一組
    const G=d.links||[],hit=G.filter(g=>g.some(x=>ids.includes(x))),merged=[...new Set([...hit.flat(),...ids])];
    const ord=tplOf(d).terms.map(p=>p.id);merged.sort((a,b)=>ord.indexOf(a)-ord.indexOf(b));
    d.links=[...G.filter(g=>!hit.includes(g)),merged];commit();recompute();
    toast(`已把 ${merged.map(x=>termLabel(d,x)).join('、')} 設為同電位${hit.length?'（併入原本的組）':''}`);return;
  }
  if(b.id==='jAdd'||b.dataset.jdel!==undefined){
    const d=devOf(picked.id);if(!d)return;
    if(b.dataset.jdel!==undefined){d.jumpers.splice(Number(b.dataset.jdel),1);if(!d.jumpers.length)delete d.jumpers;commit();recompute();return;}
    const n=d.count||resolveTpl(d.tpl).cnt,at=Math.round(Number($('jAt').value)),p=Number($('jP').value),row=Number($('jRow').value)===2?2:1;
    if(!(at>=1)||at+p-1>n){toast(`短路片超出範圍：這組端子台只有 ${n} 片`);return;}
    if((d.jumpers||[]).some(j=>(j.row||1)===row&&at<=j.at+j.p-1&&j.at<=at+p-1)){toast(`${row===2?'下排':'上排'}和已經有的短路片重疊了，可以改插另一排`);return;}
    (d.jumpers=d.jumpers||[]).push({at,p,row});commit();recompute();toast(`已加入${row===2?'下排':'上排'} ${p}P 短路片（第 ${at}～${at+p-1} 片）`);return;
  }
  if(b.id==='slotIns'||b.id==='slotDel'){
    const d=devOf(picked.id);if(!d)return;const r=b.id==='slotIns'?tbSlices(d,'ins',Number($('slotInsAt').value),Number($('slotInsN').value)):tbSlices(d,'del',Number($('slotDelAt').value));
    if(r.ok){commit();recompute();renderDetail();}toast(r.msg);return;
  }
  if(b.id==='slotSeq'||b.id==='slotClr'){
    const d=devOf(picked.id),n=d.count||resolveTpl(d.tpl).cnt,f=Math.round(Number($('slotFrom').value)||1);
    setSlots(d,b.id==='slotClr'?[]:Array.from({length:n},(_,i)=>String(f+i)));renderDetail();return;
  }
  if(b.id==='editTpl'){const d=devOf(picked.id);openEditor(d.tpl,d);return;}
  const w=sel&&S.wires.find(x=>x.id===sel);if(!w)return;
  if(b.id==='clearWp') w.wps=[];
  else if(b.dataset.dg) w.gauge=Number(b.dataset.dg);
  else if(b.dataset.newg){const v=addTempGauge(b.dataset.newg);if(v==null)return;w.gauge=v;}
  else if(b.dataset.newc) applyColor(w,addTemp(b.dataset.newc));
  else if(b.dataset.pc) applyColor(w,b.dataset.pc);
  else return;
  // 電纜芯線：顏色寫回電纜的芯線表
  if(w.cab){const c=cabOf(w.cab),k=c&&coreDef(c,w.core);if(k)setCoreColor(k,w.color);}
  commit();recompute();
});
$('right').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.fc){filt.color=filt.color===b.dataset.fc?null:b.dataset.fc;renderList();applyWireClasses();}
  if(b.dataset.fg){const g=Number(b.dataset.fg);filt.gauge=filt.gauge===g?null:g;renderList();applyWireClasses();}
  if(b.dataset.fk){filt.kind=filt.kind===b.dataset.fk?null:b.dataset.fk;renderList();applyWireClasses();}
});
$('tabAll').onclick=()=>{tab='all';renderList();};
$('tabExt').onclick=()=>{tab='ext';renderList();};
$('tabBom').onclick=()=>{tab='bom';renderList();};
$('tabLen').onclick=()=>{tab='len';renderList();};
$('tabRev').onclick=()=>{tab='rev';renderList();};
$('tabTool').onclick=()=>{tab='tool';renderList();};
$('list').addEventListener('click',e=>{if(tab==='rev'&&reviewListClick(e))e.stopImmediatePropagation();},true);
$('list').addEventListener('change',e=>{if(tab==='rev'&&reviewListChange(e))e.stopImmediatePropagation();},true);
$('list').addEventListener('input',e=>{if(tab==='rev'&&e.target.dataset.noteT){const n=noteOf(e.target.dataset.noteT);if(n){n.t=e.target.value.slice(0,300);save();}}});
$('list').addEventListener('change',e=>{if(e.target.id==='spareIn'){const v=Number(e.target.value);if(!(v>=0)){e.target.value=spare();return;}S.spare=Math.min(5000,Math.round(v));commit();renderList();}});
$('fDev').onchange=e=>{filt.dev=e.target.value;renderList();applyWireClasses();};


// 清理沒用到的自訂器具：列出來勾選刪除（可以復原）
function cleanCustomAsk(){
  const ids=Object.keys(S.tpls||{}).filter(id=>!S.devices.some(d=>d.tpl===id));if(!ids.length){toast('沒有沒用到的自訂器具');return;}
  askConfirm('清理沒用到的自訂器具',`這些自訂器具目前沒有器具在用，勾選要刪除的：<span class="cus-list">${ids.map(id=>`<label class="check"><input type="checkbox" data-cus="${esc(id)}" checked>${esc(S.tpls[id].n)}${TPL[id]?'（內建器具改過的版本，刪除後換回原廠）':''}</label>`).join('')}</span>刪除後可以按「復原」救回。`,[
    {t:'刪除勾選的',cls:'primary danger-bg',go:()=>{}}]);
  // 按鈕要讀勾選狀態：在對話框關閉前取值
  const btn=document.querySelector('#askCard [data-ask="0"]');btn.onclick=()=>{const sel=[...document.querySelectorAll('#askCard [data-cus]')].filter(x=>x.checked).map(x=>x.dataset.cus);askClose();
    if(!sel.length)return;sel.forEach(id=>delete S.tpls[id]);commit();recompute();renderPalette();toast(`已刪除 ${sel.length} 個沒用到的自訂器具，可以按復原`);};
}

/* ---------- 放置中：新增器具時預覽跟著滑鼠走，點一下放下（像 CAD 插入圖塊） ----------
   placing={tpl,rot,o}：o 是還沒加進專案的預覽器具，吸附規則和拖曳器具一樣（格點、鋁軌、正面附件、Q 系列槽位） */
let placing=null;
function startPlacing(tid){
  if(mode==='view'||mode==='sim')setMode('place');else if(mode!=='place')setMode('place');
  sel=null;picked=null;placing={tpl:tid,rot:0,o:null,bad:null};renderDetail();renderList();updateHint();placeGhost();
}
function stopPlacing(){if(!placing)return;placing=null;placeGhost();updateHint();}
function placeMove(e){
  if(!placing)return;placing.last={clientX:e.clientX,clientY:e.clientY};const p=toWorld(e),t0=resolveTpl(placing.tpl);
  const o={id:'__place',tag:'',tpl:placing.tpl,x:0,y:0,sheet:'plate',...(placing.rot?{rot:placing.rot}:{}),...(t0.gen?{count:t0.cnt}:{})},t=tplOf(o);
  o.x=Math.round((p.x-t.w/2)/5)*5;o.y=Math.round((p.y-t.h/2)/5)*5;
  const c={x:o.x+t.w/2,y:o.y+t.h/2};
  o.sheet=t0.sheet==='field'?'field':t0.sheet==='door'&&!useDoor()?'plate':sheetAt(c);
  if(t0.sheet==='field'&&!zoneAt(c))o.sheet='field';
  placing.bad=null;
  if(attachOf(o)){hostSnap(o,p.x-t.w/2,p.y-t.h/2);
    // Q 系列模組移到基板上卻沒有能裝的槽：不能放
    if(t.rackKind&&!o.on){const h=S.devices.find(d=>tplOf(d).rack&&d.sheet===o.sheet&&inR(c,rectOf('dev',d)));if(h)placing.bad=`${h.tag} 沒有空的 ${RACK_KIND[t.rackKind]} 槽`;}}
  else if(!isRail(o))railSnap(o,p.x-t.w/2,p.y-t.h/2);
  if(t0.sheet==='field'&&!zoneAt({x:o.x+t.w/2,y:o.y+t.h/2}))placing.bad='現場器具要放在現場區裡';
  placing.o=o;placeGhost();
}
function placeDrop(){
  if(!placing||!placing.o)return;
  if(placing.bad){toast(placing.bad);return;}
  const o=placing.o,base=resolveTpl(o.tpl);let i=1;while(tagUsed(base.pre+i))i++;
  const d={...o,id:base.pre+i,tag:base.pre+i};
  S.devices.push(d);if(d.on)placeOn(d,devOf(d.on));zoneDrop(d);
  // IDEC YW 標準組合：放下操作部時，照型錄的接點結構把接點塊裝進 ①②③
  if(base.cbHost&&base.cbs)base.cbs.forEach((cb,i)=>{if(!cb)return;const kb=resolveTpl(cb);let j=1;while(tagUsed(kb.pre+j))j++;const k={id:kb.pre+j,tag:kb.pre+j,tpl:cb,x:d.x,y:d.y,sheet:d.sheet,on:d.id,rack:i};S.devices.push(k);placeOn(k,d);});
  // 可逆組：放下機械互鎖時，左右各放一台接觸器
  if(base.ilock&&base.pair){const mk=()=>{const kb=resolveTpl(base.pair);let j=1;while(tagUsed(kb.pre+j))j++;const k={id:kb.pre+j,tag:kb.pre+j,tpl:base.pair,x:d.x,y:d.y,sheet:d.sheet};S.devices.push(k);return k;};
    const L=mk(),R=mk(),lt=tplOf(L);L.x=r1(d.x-lt.w);L.y=r1(d.y-(lt.h-tplOf(d).h)/2);d.pair=[L.id,R.id];ilockPlace(d,L,R);
    // 原廠預先接好的主迴路（施耐德 LC2D：上排並聯、下排交叉）
    (base.prewire||[]).forEach(([ta,tb])=>{const n=nextWireNo();S.nextNo=n+1;S.wires.push({id:'w'+n+'_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),no:'W'+String(n).padStart(3,'0'),a:{d:L.id,t:ta},b:{d:R.id,t:tb},wps:[],gauge:2,color:'black',direct:true});});}
  placing=null;placeGhost();sel=null;picked={k:'dev',id:d.id};
  commit();recompute();toast(`已放置 ${d.tag}`+(d.rack!=null&&d.on?`（${tagOf(d.on)} 的 ${rackName(tplOf(devOf(d.on)),d.rack)} 槽）`:''));
}
// 預覽：半透明外框＋器具名稱；不能放時是紅色；裝到槽位時顯示槽號與位址
function placeGhost(){
  let g=document.getElementById('placeGhost');
  if(!placing||!placing.o){if(g)g.remove();return;}
  if(!g){g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='placeGhost';g.setAttribute('pointer-events','none');($('world2')||svg).appendChild(g);}
  const o=placing.o,t=tplOf(o),bad=!!placing.bad,a=o.on&&o.rack!=null?addrText(o):'';
  const info=placing.bad||(o.on?`裝到 ${tagOf(o.on)}`+(o.rack!=null?` 的 ${rackName(tplOf(devOf(o.on)),o.rack)} 槽`+(a?`（${a}）`:''):''):t.n);
  const fs=Math.max(4,Math.min(9,t.w/10));
  // 可逆組：預覽也畫出左右兩台接觸器
  const pt=t.ilock&&t.pair&&resolveTpl(t.pair),side=pt?[o.x-pt.w,o.x+t.w].map(x=>`<rect class="ghost${bad?' bad':''}" x="${x}" y="${o.y-(pt.h-t.h)/2}" width="${pt.w}" height="${pt.h}" rx="1.5"/>`).join(''):'';
  g.innerHTML=side+`<rect class="ghost${bad?' bad':''}" x="${o.x}" y="${o.y}" width="${t.w}" height="${t.h}" rx="1.5"/>`+
    (t.terms||[]).slice(0,200).map(p=>`<circle class="ghost-t" cx="${o.x+p.x}" cy="${o.y+p.y}" r="1"/>`).join('')+
    `<text class="ghost-l${bad?' bad':''}" x="${o.x+t.w/2}" y="${o.y-3}" text-anchor="middle" style="font-size:${fs}px">${esc(info)}</text>`;
}
svg.addEventListener('pointerup',e=>{if(placing&&placing.touch===e.pointerId){placeMove(e);placing.touch=null;placeDrop();}});
svg.addEventListener('pointerleave',()=>{if(placing&&placing.o&&placing.touch==null){placing.o=null;placeGhost();}});
