// 所有會自己跳出來的訊號視窗：都能移動、都能拉大小、關掉重跳還在原位原大小、不會跑出畫面（2026-12-31 使用者：
// 「這個訊號出來可以左右移動，視窗可以拉伸。所有的訊號都需要有這個功能」）。真的用滑鼠（電腦）和手指（手機、iPad 送觸控事件）去拖、去拉，不是呼叫函式。
// 新加一種訊號視窗：在下面 WIN 加一行（id、位置鑰匙、標題列、用假資料叫它跳出來的那一句），每一種裝置就都會測到。
// 跑法：node build/assemble.js && node scripts/pop_window_check.js      要留截圖：SHOTS=/某個資料夾
//   分段跑（每段一分鐘內）：PART=pc1、pc2、ph1、ph2、pad1、pad2（首頁，每一種視窗）；pickpc、pickph、pickpad（選股頁）；mix（預設位置錯開、內容變高、看盤版面、機器人新進榜、以前存的大小）；edge（容易壞的地方：機器人新進榜很多格、自選股的數字對齊欄名、最小阻力線一打開看得到訊號、以前拖到最下面的）；dockph、dockpad（手機、iPad 選股頁下面那一塊 #spkDock）
// 資料全部是這支自己編的（代號 91xx），沒擋到的請求一律不送到正式站。
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', SHOTS = process.env.SHOTS || '';
const PART = (process.env.PART || 'all').split(','), on = (p) => PART.includes('all') || PART.includes(p), ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1100))); }
const DEV = { pc: { viewport: { width: 1536, height: 900 } }, ph: devices['iPhone 13'], pad: devices['iPad Pro 11 landscape'] };
const NAME = { pc: '電腦', ph: '手機', pad: 'iPad' };
const ROWS = (n) => 'Array.from({length:' + n + '},(_,i)=>({code:String(9101+i),name:"測試"+i,groupName:"測試族群",alertAt:Date.now()-i*1000,alertExact:true,launchTimes:1,live:true}))';
const H1 = '.pk-alert-head', H2 = '.launch-alert-head';
const WIN = [
  ['launchAlertBox', 'launchAlertPos', H2, 'launchAlertRows=' + ROWS(6) + ';renderLaunchAlertBox()'],
  ['k12AlertBox', 'k12AlertPos', H2, 'k12AlertRows=Array.from({length:5},(_,i)=>({code:String(9101+i),name:"測試"+i,group:"測試族群",pct:2.1,h1:100,h2:99,key:"k"+i,time:"10:0"+i,at:Date.now()+i}));renderK12AlertBox()'],
  ['obsAlertBox', 'obsAlertPos', H2, 'obsShowPopup({slot:"11:00",items:[],missing:[],date:twTodayStr(),at:Date.now(),quoteTime:"11:00",hitsFrom:"2026-12-01",hitsTo:"2026-12-16",ckDate:"2026-12-16"})'],
  ['trkAlertBox', 'trkAlertPos', H1, 'alertsEnabled=true;trkNotify([{code:"9101",name:"測試一",text:"站上 100（現價 101）",time:"10:00",bull:true},{code:"9102",name:"測試二",text:"跌破 20 日線 88（現價 87）",time:"10:01",bull:false}])'],
  ['pkAlertBox', 'pkAlertPos', H1, 'pkShowAlert("創高黑・13:00 組合提醒（13:00）・買進 2 檔",["買進 測試 9101・收黑","加碼 測試 9102・再收黑"])'],
  ['tdAlertBox', 'tdAlertPos', '.td-alert-bar', 'tdAlert.cards=[{kind:"blade",group:"測試族",newCodes:new Set(["9101"]),title:"<b class=\\"td-alert-time\\">10:00</b> 新進榜：測試",html:"<div style=\\"padding:10px\\">內容一<br>內容二<br>內容三</div>"},{kind:"k12",group:"測試族2",newCodes:new Set(["9102"]),title:"<b class=\\"td-alert-time\\">10:01</b> 新進榜：測試",html:"<div style=\\"padding:10px\\">內容一<br>內容二</div>"}];tdAlertRender()'],
  ['mclTouchBox', 'mclTouchPos', H1, 'mclTouchNotify([{row:{code:"9101",name:"測試一",group:"測試族",a:90,b:85,margin:null},price:89,tags:["觸及 A"],kinds:new Set(["touch"]),keys:["x"]}])'],
  ['mclSigBox', 'mclSigPos', H1, 'mclSigNotify([{row:{code:"9101",name:"測試一",group:"測試族",a:90,b:85,margin:null},q:{price:89,changePercent:-2},kind:"pull",sig:{text:"留意回檔",tip:"測試",tier:1,cls:""},key:"x"}])'],
  ['patSigBox', 'patSigPos', H1, 'patSigNotify([{code:"9101",name:"測試一",group:"測試族",q:{price:101,changePercent:2},x:{name:"W 底",trigger:100,stop:95,target:120,state:"candidate"},key:"p"}])'],
  ['m200Box', 'm200Pos', H1, 'm200SigNotify([{code:"9101",name:"測試一",group:"測試族",dir:"down",t:"10:05"}])'],
  ['ma20TurnBox', 'ma20TurnPos', H1, 'ma20TurnSigNotify([{code:"9101",name:"測試一",group:"測試族",rank:3,src:["32"],pct:-1.2,dir:"down",t:{turn:"10:05",ma:99}}])'],
  ['mrlSigBox', 'mrlSigPos', H1, 'mrlSigLines.length=0;mrlSigNotify([{code:"9101",name:"測試一",kind:Object.keys(MRL_KIND_TXT)[0],key:"9101|M5|KU",ts:Date.now(),price:100,ref:99,src:"5 分K：這根收完就算數"}],true)'],
  ['flipSigBox', 'flipSigPos', H1, 'flipSigNotify([{code:"9101",name:"測試一",kind:"flipUp",status:"live",price:100,firstTs:Date.now(),liquid:true}],[],true)'],
  ['rsiAlertBox', 'rsiSigPos', H1, 'rsiAlertShow([{code:"9101",name:"測試一",kind:"AL",barTs:Date.now(),price:100,stop:95,lights:"5多15多"}])'],
  ['bbAlertBox', 'bbSigPos', H1, 'bbAlertShow([{code:"9101",name:"測試一",kind:"UD1",barTs:Date.now(),price:100,regime:""}])'],
];
const FPP = (n) => 'fppTake({date:twTodayStr(),asOf:"10:00:00",rows:Array.from({length:' + n + '},(_,i)=>({key:String(9120+i)+"f",code:String(9120+i),k:"f",name:"測試"+i,t:"09:5"+(i%10)+":00",late:false,px:100,on:true,now:101,pct:1,vol:1000,tr:10,v1:500,p1:1}))})';
const PICK3 = [   // 選股頁才有的三種（電腦是獨立視窗；手機、iPad 收在 #spkDock，另外測）
  ['spkFpop', 'spkFPos', H1, 'FPP.x=null;localStorage.removeItem("spkFpopX");'+FPP(6)],
  ['spkXpop', 'spkXPos', H1, 'localStorage.removeItem("spkXpopOffX");SPX.now=36000;SPX.rows=Array.from({length:6},(_,i)=>({code:String(9101+i),at:36000-i,xs:i%2?1:-1,xt:"09:59:5"+i,xp:100,xn:12,xl:345,xa:9000}));spxDraw()'],
  ['spkEpop', 'spkEPos', H1, 'EST.show={d:twTodayStr(),s:"12:00",at:"12:00:05",prev:"",now:{b:[],s:[]},add:{b:[],s:[]},gone:{b:[],s:[]},nm:{}};EST.side="b";estDraw()'],
];
const GPOP = ['spkGpop', 'spkGPos', H1, 'GPP.x=null;GPP.man=GPP.open=false;GPP.data=null;GPP.day=twTodayStr();localStorage.removeItem("spkGpX");gppTake(gppParse({status:"ok",date:twTodayStr(),from:"2026-12-16",asOf:"10:00:00",fields:["code","name","kind","time","late","price","on"],rows:Array.from({length:6},(_,i)=>[String(9101+i),"測試"+i,"cab"[i%3],"09:0"+i+":05",0,100,1]),wfields:["code","name","pct","net","vol0","price","chg","open","ochg","oc","sold"],watch:Array.from({length:8},(_,i)=>[String(9101+i),"測試"+i,30-i,3000,20000,100,1.5,102,3.5,-2,900])}));gppDraw()'];   // 隔日沖賣壓（自己一個視窗）：三種裝置、首頁和選股頁都會跳；手機、iPad 的位置另外記（spkGPosT）
const gp = (k) => (k === 'pc' ? GPOP : [GPOP[0], GPOP[1] + 'T', GPOP[2], GPOP[3]]);
const near = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1.5 : t), LS = /Pos(Pick)?(Win)?$/;

(async () => {
  const html = await renderHome(), br = await chromium.launch(), errs = [];
  async function open(k, path, o){
    o = o || {};
    const ctx = await br.newContext(Object.assign({}, DEV[k], { deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.ctx));
    await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('T_s')) Object.keys(kv).forEach((x) => localStorage.setItem(x, kv[x])); sessionStorage.setItem('T_s', '1'); } catch (_){} }, Object.assign({ guideSeen: '1' }, o.seed));
    const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(k + ' ' + String(e).slice(0, 200)));
    await page.clock.install({ time: new Date(DATE + 'T10:00:00+08:00') });
    await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); return u.origin !== O ? r.fulfill({ status: 204, body: '' }) : u.pathname.startsWith('/api/') ? r.fulfill({ contentType: 'application/json', body: '{}' }) : r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }); });
    await page.goto(O + (path || '/'), { waitUntil: 'load' });
    await page.addStyleTag({ content: '#remindModal{display:none !important}' });
    await page.waitForTimeout(1500);
    const touch = k !== 'pc', cdp = touch ? await ctx.newCDPSession(page) : null, zz = (ms) => page.waitForTimeout(ms);
    const lim = (x, m) => Math.max(1, Math.min(m - 2, x));   // 真的手指不會跑到螢幕外面
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const X = { k, page, ctx, touch, zz, ev: (f, a) => page.evaluate(f, a) };
    X.drag = async (x0, y0, dx, dy) => {   // 真的按著拖過去
      if (!touch){ await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 5; i++) await page.mouse.move(x0 + dx * i / 5, y0 + dy * i / 5); await page.mouse.up(); }
      else { await T('touchStart', x0, y0); for (let i = 1; i <= 6; i++){ await T('touchMove', lim(x0 + dx * i / 6, page.viewportSize().width), lim(y0 + dy * i / 6, page.viewportSize().height)); await zz(8); } await T('touchEnd'); X.upAt = Date.now(); }
      await zz(60);
    };
    X.tap = async (x, y) => { if (!touch) await page.mouse.click(x, y); else { const d = 380 - (Date.now() - (X.upAt || 0)); if (d > 0) await zz(d); await T('touchStart', x, y); await T('touchEnd'); } };   // 手指拖完 0.3 秒內的下一下，瀏覽器不當成點（真人也不會這麼快）
    X.box = (id) => page.evaluate((id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom, W: document.documentElement.clientWidth, H: innerHeight }; }, id);
    X.mk = async (w) => { const e = await page.evaluate((c) => { try { (0, eval)(c); return ''; } catch (x){ return String(x).slice(0, 140); } }, w[3]); await zz(90); return e; };
    X.clear = () => page.evaluate((re) => { FPP.data = FPP.x = null; EST.show = null; SPX.rows = []; GPP.data = GPP.x = null; GPP.man = GPP.open = false; /* 選股頁自己每 10 秒會重畫：前一個測的假資料不清掉，會又跳出來蓋住 */ document.querySelectorAll('.pk-alert,.launch-alert,#tdAlertBox').forEach((x) => x.remove()); Object.keys(localStorage).filter((x) => new RegExp(re).test(x)).forEach((x) => localStorage.removeItem(x)); }, LS.source);
    X.head = (w) => page.evaluate(([id, hs]) => { const h = document.querySelector('#' + id + ' ' + hs); if (!h) return null; const r = h.getBoundingClientRect(); for (let y = r.top + 8; y < r.bottom - 4; y += 5) for (let x = r.left + 14; x < r.right - 8; x += 7){ const a = document.elementFromPoint(x, y); if (a && h.contains(a) && !a.closest('button')) return [x, y]; } return null; }, [w[0], w[2]]);   // 標題列上不是按鈕、按得到的一點
    X.btn = (id, sel) => page.evaluate(([id, sel]) => { const b = document.querySelector('#' + id + ' ' + sel); if (!b) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, a = document.elementFromPoint(x, y); return { x, y, ok: !!a && b.contains(a) }; }, [id, sel]);
    X.grip = (id, d) => page.evaluate(([id, d]) => { const h = [...document.querySelectorAll('#' + id + ' > .pk-rz')].find((x) => x.dataset.rz === d); if (!h) return null; const r = h.getBoundingClientRect(), c = getComputedStyle(h, '::after'); let x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = (px, py) => document.elementFromPoint(px, py) === h; if (!hit(x, y)){ for (const fx of [0.2, 0.35, 0.65, 0.8]) for (const fy of [0.2, 0.35, 0.65, 0.8]) if (hit(r.left + r.width * fx, r.top + r.height * fy)){ x = r.left + r.width * fx; y = r.top + r.height * fy; } }
      return { x, y, ok: hit(x, y), w: r.width, h: r.height, t: r.top, l: r.left, cur: getComputedStyle(h).cursor, all: [[1, 1], [r.width - 1, 1], [1, r.height - 1], [r.width - 1, r.height - 1]].every(([a, b]) => hit(r.left + a, r.top + b)), see: parseFloat(c.width) >= 10 && c.backgroundImage !== 'none' && c.display !== 'none' }; }, [id, d]);
    X.x = (id) => X.btn(id, ':is(.pk-alert-close,.launch-alert-close,[data-alert-closeall])');
    X.hits = (id, sel) => page.evaluate(([id, sel]) => { const b = document.querySelector('#' + id + ' ' + sel); if (!b) return -1; const r = b.getBoundingClientRect(); return [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.2], [0.5, 0.8]].filter(([p, q]) => { const e = document.elementFromPoint(r.left + r.width * p, r.top + r.height * q); return !!e && b.contains(e); }).length; }, [id, sel]);   // 一顆鈕上取 5 點，按得到幾點
    X.spill = (id) => page.evaluate((id) => {   // 有字的東西跑到框外（不在會捲、會裁的那一層裡的）
      const e = document.getElementById(id), r = e.getBoundingClientRect(), out = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())){ const pe = n.parentElement; if (!n.textContent.trim() || (pe.closest('details:not([open])') && !pe.closest('summary'))) continue; const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(); if (!q.width) continue; let p = pe, clip = false; while (p && p !== e){ if (getComputedStyle(p).overflowX !== 'visible' && p.getBoundingClientRect().bottom <= r.bottom + 1) clip = true; p = p.parentElement; } if (!clip && (q.right > r.right + 1 || q.left < r.left - 1 || q.bottom > r.bottom + 1)) out.push(n.textContent.trim().slice(0, 12)); }
      return out; }, id);
    X.shot = async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + k + '_' + n + '.png' }); };
    X.size = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await zz(480); };
    return X;
  }
  const inside = (r) => r && r.l >= -0.5 && r.t >= -0.5 && r.r <= r.W + 0.5 && r.b <= r.H + 0.5;
  const same = (a, b, t) => !!a && !!b && ['l', 't', 'w', 'h'].every((x) => near(a[x], b[x], t)), R4 = (r) => r && [r.l, r.t, r.w, r.h].map(Math.round);
  const VP = { pc: [1000, 560], ph: [664, 390], pad: [834, 1080] };   // 縮小視窗／轉方向

  // 一種視窗從頭到尾走一遍，回傳哪裡不對
  async function walk(X, w){
    const id = w[0], bad = [], no = (t, v) => bad.push([t, v]);
    const pan = () => X.ev(() => [...document.body.children].filter((e) => !e.classList.contains('aw') && getComputedStyle(e).position === 'fixed' && e.offsetWidth > 300 && e.offsetHeight > 200).map((e) => e.id || e.className).join()), pan0 = await pan();
    await X.clear(); const er = await X.mk(w); const r0 = await X.box(id); if (!r0) return [['沒有跳出來', er]];
    await X.shot(id);
    // 1. 第一次跳：整個在畫面裡、✕ 按得到、手機八成八寬、iPad 最多 560
    if (!inside(r0)) no('第一次跳沒有整個在畫面裡', R4(r0).concat(r0.W, r0.H));
    const x0 = await X.x(id); if (!x0 || !x0.ok) no('✕ 按不到', x0);
    if (X.k === 'ph' && (r0.w > r0.W * 0.885 + 1 || r0.w < 150)) no('手機預設太寬或太窄', r0.w);
    if (X.k === 'pad' && r0.w > 561) no('iPad 預設太寬', r0.w);
    { const v = await X.spill(id); if (v.length) no('字跑到框外', v); }
    // 2. 看得見的把手、游標；手機、iPad 40×40 而且不蓋到清單
    const g = await X.grip(id, 'br'); if (!g || !g.see) no('右下角沒有看得見的把手', g); else {
      if (g.cur !== 'nwse-resize') no('把手的游標', g.cur);
      if (X.touch){ if (g.w < 40 || g.h < 40 || !g.all) no('右下角把手按得到的範圍不到 40×40', g); const c = await X.ev((id) => { const e = document.getElementById(id), s = e.querySelector('.mt-scroll,.launch-alert-body,.td-alert-in'); return s.getBoundingClientRect().bottom; }, id); if (c > g.t + 1) no('把手蓋到清單最後一列', [c, g.t]); }
    }
    const hc = await X.ev(([id, h]) => getComputedStyle(document.querySelector('#' + id + ' ' + h)).cursor, [id, w[2]]); if (!/move|grab/.test(hc)) no('標題列的游標', hc);
    const over = await X.ev((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return [...e.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(), s = b.closest('.mt-scroll,.launch-alert-body'); return q.width && !s && (q.right > r.right + 1 || q.left < r.left - 1); }).map((b) => b.textContent); }, id); if (over.length) no('按鈕跑到框外', over);
    // 3. 拖標題列：左右、上下都動得了
    const want = async (dx, dy) => { const a = await X.box(id), p = await X.head(w); if (!p){ no('標題列按不到'); return null; } dx = a.l + dx < 0 || a.r + dx > a.W ? -dx : dx; dy = a.t + dy < 0 || a.b + dy > a.H ? -dy : dy; await X.drag(p[0], p[1], dx, dy); const b = await X.box(id); if (!near(b.l - a.l, dx) || !near(b.t - a.t, dy) || (id !== 'launchAlertBox' && !near(a.w, b.w))) no('拖標題列', { a: R4(a), b: R4(b), dx, dy }); return b; };
    await want(X.k === 'ph' ? 20 : 60, X.k === 'ph' ? 40 : 70); await want(X.k === 'ph' ? -20 : -50, 30); const rn = await X.box(id);   // 發動那個在電腦預設貼右邊、寬度被擠窄，往左拖開會變成內容寬：回到預設大小要跟這時候比
    // 4. 四邊四角：往裡拉（一定有空間），寬高剛好照手指走、對面那一邊不動
    const MIN = 240, pull = async (d, dx, dy) => { const a = await X.box(id), g1 = await X.grip(id, d); if (!g1 || !g1.ok){ no('把手 ' + d + ' 按不到', g1); return; } await X.drag(g1.x, g1.y, dx, dy); const b = await X.box(id), L = /l/.test(d), R = /r/.test(d), T = /t/.test(d), B = /b/.test(d), wd = L ? a.w - dx : R ? a.w + dx : a.w, hd = T ? a.h - dy : B ? a.h + dy : null; const lh = await X.ev((id) => document.getElementById(id).querySelector('.mt-scroll,.launch-alert-body,.td-alert-in').getBoundingClientRect().height, id);   /* 窄了標題列多換一行：清單只剩一列高的時候可以比手指拉的高 */ const ok = near(b.w, Math.max(MIN, wd)) && (hd === null || near(b.h, hd) || (b.h > hd && b.w < a.w && lh <= 121)) && near(L ? b.r : b.l, L ? a.r : a.l) && (T ? near(b.b, a.b) : near(b.t, a.t)); if (!ok) no('拉 ' + d, { a: R4(a), b: R4(b), dx, dy }); };
    await X.ev((id) => { const e = document.getElementById(id); e.scrollTop = 0; }, id);
    const s = X.k === 'ph' ? 18 : 30, u = (await X.box(id)).h > 340 ? -40 : 40;   // 高的往矮拉、矮的往高拉（拉得比內容高也要留住）
    { const a = await X.box(id); if (u > 0 && a.b + 130 > a.H){ const p = await X.head(w); await X.drag(p[0], p[1], 0, -Math.min(a.t, a.b + 130 - a.H)); } }
    await pull('br', -s, u); await pull('b', 0, u); await pull('l', s, 0); await pull('t', 0, (await X.box(id)).t > 30 ? -14 : 14); await pull('r', -s, 0);
    if (!X.touch){ await pull('tl', 12, 10); await pull('tr', 14, -10); await pull('bl', -20, 12); }
    if (X.k === 'ph'){ await pull('r', -300, 0); const b = await X.box(id); if (!near(b.w, MIN)) no('手機最窄不是 240', b.w); const x = await X.x(id); if (!x || !x.ok) no('縮到最窄時 ✕ 按不到', x); await X.shot(id + '_240'); const g2 = await X.grip(id, 'r'); await X.drag(g2.x, g2.y, 60, 0); }
    const r1 = await X.box(id), x1 = await X.x(id); if (!x1 || !x1.ok) no('拉過之後 ✕ 按不到', x1);
    // 5. 按 ✕ 關掉、再跳出來：原位、原大小
    const again = async (t, r) => { const c = await X.x(id); if (c) await X.tap(c.x, c.y); await X.zz(70); if (await X.box(id)) no(t + '：✕ 關不掉'); await X.mk(w); const b = await X.box(id); if (!same(r, b)) no(t + '：再跳出來不在原位原大小', { r: R4(r), b: R4(b) }); };
    await again('關掉重跳', r1);
    // 6. 放大：拖、按 ✕ 都不可以改到平常的位置
    { const m = await X.btn(id, '.pk-alert-max'); await X.tap(m.x, m.y); await X.zz(70); const b = await X.box(id); if (b.w < b.W * 0.9) no('放大沒有變大', R4(b)); const p = await X.head(w); if (p) await X.drag(p[0], p[1], 20, 20); await again('放大時拖過再按 ✕', r1); }
    // 7. 縮小視窗／轉方向：整個夾回畫面裡、✕ 按得到；轉回來回到原本的地方
    { const v = X.page.viewportSize(); await X.size(...VP[X.k]); const b = await X.box(id), x = await X.x(id); if (!inside(b) || !x || !x.ok) no('縮小視窗／轉方向後跑出畫面或 ✕ 按不到', { b: R4(b), W: b.W, H: b.H, x }); await X.shot(id + '_turn'); await X.size(v.width, v.height); const c = await X.box(id); if (!same(r1, c)) no('轉回來不在原本的地方', { r1: R4(r1), c: R4(c) }); }
    // 8. 收合後拖到最下面再展開：夾回畫面
    { const m = await X.btn(id, '.pk-alert-min'); await X.tap(m.x, m.y); await X.zz(60); const c = await X.box(id); if (c.h > 130) no('收合沒有收', R4(c)); const p = await X.head(w); await X.drag(p[0], p[1], 0, 900); const d = await X.box(id); if (d.t <= c.t && c.b < c.H - 10) no('收合後拖不下去', R4(d)); const m2 = await X.btn(id, '.pk-alert-min'); if (!m2.ok) no('收合拖到最下面後按不到展開', m2); await X.tap(m2.x, m2.y); await X.zz(90); const e = await X.box(id); if (!inside(e) || !near(e.h, r1.h)) no('展開後沒有夾回畫面', { e: R4(e), r1: R4(r1), H: e.H }); }
    // 9. 標題列點兩下：回到預設大小、忘掉記住的大小
    { const p = await X.head(w); await X.tap(p[0], p[1]); await X.zz(90); await X.tap(p[0], p[1]); await X.zz(120); const b = await X.box(id), ls = await X.ev((k) => localStorage.getItem(k + 'Win') || localStorage.getItem(k + 'PickWin'), w[1]); if (!near(b.w, rn.w, 2) || !near(b.h, rn.h, 2) || ls) no('點兩下標題列沒有回到預設大小', { rn: R4(rn), b: R4(b), ls }); if (!inside(b)) no('回到預設大小後跑出畫面', R4(b)); }
    // 10. 一個動作把右下角往左上拉到底：標題列換行變高，－⛶✕ 還在框裡、按得到，清單至少看得到一列；關掉重跳也一樣
    { const lst = () => X.ev(([id, h]) => { const e = document.getElementById(id), s = e.querySelector('.mt-scroll,.launch-alert-body,.td-alert-in'), q = e.querySelector(h).getBoundingClientRect(), r = s.getBoundingClientRect(); return [Math.round(r.bottom - Math.max(r.top, s.contains(e.querySelector(h)) ? q.bottom : r.top)), Math.round(e.getBoundingClientRect().bottom - r.bottom), s.scrollHeight, ...(tr => (tr ? [Math.round(r.bottom - tr.getBoundingClientRect().top)] : []))(s.querySelector('tbody > tr'))]; }, [id, w[2]]);
      const a = await X.box(id), g = await X.grip(id, 'br'); await X.drag(g.x, g.y, -(a.w - 20), -(a.h - 20)); const b = await X.box(id), h = await X.hits(id, ':is(.pk-alert-close,.launch-alert-close,[data-alert-closeall])'), l = await lst(), v = await X.spill(id); await X.shot(id + '_min');
      if (!near(b.w, MIN) || b.h > a.h + 1 && b.h > 330 || h !== 5 || l[0] < Math.min(50, l[2] - 2) || l[1] < 0 || l[3] < 30 || v.length) no('一次拉到最小：✕ 被蓋住、跑出框外，或清單不見了', { a: R4(a), b: R4(b), h, l, v });
      if (h > 0) await again('拉到最小以後', b); const h2 = await X.hits(id, ':is(.pk-alert-close,.launch-alert-close,[data-alert-closeall])'); if (h2 !== 5) no('拉到最小、關掉重跳：✕ 被蓋住', h2); }
    { const p = await pan(); if (p !== pan0) no('拖拉、點兩下的時候誤開了別的面板', [pan0, p]); }
    return bad;
  }
  const homes = async (k, list) => { const X = await open(k, '/'); for (const w of list){ if (ONLY.length && !ONLY.includes(w[0])) continue; let bad; try { bad = await walk(X, w); } catch (e){ bad = [['跑不完', String(e).slice(0, 200)]]; } check(NAME[k] + '首頁 #' + w[0] + '：拖、拉、記住、不跑出畫面', !bad.length, bad); } await X.ctx.close(); };
  const A = WIN.slice(0, 8), B = WIN.slice(8);
  for (const [p, k, l] of [['pc1', 'pc', A], ['pc2', 'pc', B], ['ph1', 'ph', A], ['ph2', 'ph', B], ['pad1', 'pad', A], ['pad2', 'pad', B]]) if (on(p)) await homes(k, l === B ? B.concat([gp(k)]) : l);

  // ===== 選股頁：三種裝置，每一種都看得到、✕ 按得到；拖拉只挑幾種走一遍（同一套函式）；跟首頁分開記 =====
  for (const k of ['pc', 'ph', 'pad']){ if (!on('pick' + k)) continue;
    const X = await open(k, '/pick', { seed: { spkXpop: '0' } }), bad = [];
    for (const w of WIN.concat([gp(k)])){ if (ONLY.length && !ONLY.includes(w[0])) continue; await X.clear(); const er = await X.mk(w), r = await X.box(w[0]), x = r && await X.x(w[0]), g = r && await X.grip(w[0], 'br'); await X.shot('pick_' + w[0]); if (!r || !inside(r) || !x || !x.ok || r.w < 200 || !g.ok) bad.push([w[0], er, R4(r), x, g && g.ok]); }
    check(NAME[k] + '選股頁：每一種都看得到（寬 200 以上）、整個在畫面裡、✕ 和角把手按得到', !bad.length, bad);
    for (const w of (k === 'pc' ? [WIN[5], WIN[11], gp(k)].concat(PICK3) : [WIN[5], WIN[11], gp(k)])){ let b; try { b = await walk(X, w); } catch (e){ b = [['跑不完', String(e).slice(0, 200)]]; } check(NAME[k] + '選股頁 #' + w[0] + '：拖、拉、記住、不跑出畫面', !b.length, b); }
    // 位置分開記
    const w = WIN[5]; await X.clear(); await X.mk(w); const p = await X.head(w), a0 = await X.box(w[0]); await X.drag(p[0], p[1], a0.l > 40 ? -30 : 20, -40); const a = await X.box(w[0]), ls = await X.ev(() => [localStorage.getItem('tdAlertPos'), localStorage.getItem('tdAlertPosPick')]); await X.ev(() => spkClose()); await X.zz(300); const h = await X.box(w[0]); await X.ev(() => spkOpen()); await X.zz(300); const c = await X.box(w[0]);
    check(NAME[k] + '：機器人新進榜在選股頁拖過，只記選股頁的；首頁不變、回選股頁還在原位', !same(a0, a) && ls[0] === null && !!ls[1] && h && !same(h, a) && same(a, c), { a0: R4(a0), a: R4(a), h: R4(h), c: R4(c), ls });
    await X.ctx.close();
  }

  // ===== 混在一起的 =====
  if (on('mix')){
    { // 預設位置錯開：以前沒有預設位置的 8 種一起跳，左上角都不同、每一個的 ✕ 都按得到
      for (const k of ['pc', 'pad', 'ph']){
        const X = await open(k, '/'); await X.clear(); const L = WIN.filter((w) => ['obsAlertBox', 'pkAlertBox', 'mclTouchBox', 'mclSigBox', 'patSigBox', 'm200Box', 'ma20TurnBox', 'bbAlertBox'].includes(w[0])), P = []; for (const w of L){ await X.mk(w); } await X.shot('stack');
        for (const w of L){ const b = await X.box(w[0]); P.push([w[0], b.l, b.t]); } const close = []; P.forEach((a, i) => P.slice(i + 1).forEach((b) => { if (Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 24) close.push([a, b]); }));
        const miss = []; for (const w of L){ const x = await X.x(w[0]); if (k === 'pc' ? !x.ok : k === 'pad' && !(await X.head(w))) miss.push(w[0]); }
        check(NAME[k] + '：8 種一起跳，位置都不一樣' + { pc: '、每一個的 ✕ 都按得到', pad: '、每一個的標題列都露出來（拖得開）', ph: '' }[k], !close.length && !miss.length, { close, miss });
        await X.ctx.close();
      }
    }
    { // 內容變高：夾回畫面；使用者自己拖到一半在畫面下面的不動，縮小視窗才夾回
      const X = await open('pc', '/'), w = WIN[0]; await X.clear(); await X.mk(w); const a = await X.box(w[0]), p = await X.head(w); await X.drag(p[0], p[1], -300, a.H - a.b - 12); const b = await X.box(w[0]); await X.mk([0, 0, 0, 'launchAlertRows=' + ROWS(14) + ';renderLaunchAlertBox()']); const c = await X.box(w[0]); await X.mk(w); const d = await X.box(w[0]);
      check('內容變多、視窗變高：往上夾回畫面；內容變少又回到原本拖到的地方', c.h > b.h + 60 && inside(c) && same(b, d), { b: R4(b), c: R4(c), d: R4(d) });
      const p2 = await X.head(w); await X.drag(p2[0], p2[1], 0, 200); const e = await X.box(w[0]); await X.mk([0, 0, 0, 'launchAlertRows=' + ROWS(8) + ';renderLaunchAlertBox()']); const f = await X.box(w[0]), x = await X.x(w[0]); await X.size(1200, 700); const g = await X.box(w[0]);
      check('自己拖到一半在畫面下面：新訊號來了不會自己跳走、✕ 還按得到；縮小視窗才整個夾回', e.b > e.H + 20 && near(e.t, f.t) && x.ok && inside(g), { e: R4(e), f: R4(f), g: R4(g), x });
      await X.size(1536, 900); await X.clear(); await X.mk(w); const q = await X.head(w); await X.drag(q[0], q[1], 0, -200); const g3 = await X.grip(w[0], 'br'); await X.drag(g3.x, g3.y, 40, 90); const s0 = await X.box(w[0]), bl = await X.ev(() => { const e = document.getElementById('launchAlertBox'), s = e.querySelector('.launch-alert-body'); return [e.getBoundingClientRect().height, s.getBoundingClientRect().height, s.scrollHeight]; }); await X.mk([0, 0, 0, 'launchAlertRows=' + ROWS(2) + ';renderLaunchAlertBox()']); const s1 = await X.box(w[0]); await X.mk([0, 0, 0, 'launchAlertRows=' + ROWS(30) + ';renderLaunchAlertBox()']); const s2 = await X.box(w[0]), sc = await X.ev(() => { const s = document.querySelector('#launchAlertBox .launch-alert-body'); return s.scrollHeight > s.clientHeight + 50; });
      check('自己拉過的高度：內容少留白、內容多就捲動，高度不變', same(s0, s1) && same(s0, s2) && sc, { s0: R4(s0), s1: R4(s1), s2: R4(s2), sc, bl });
      // 拉到一半剛好有新訊號、整個重畫：照樣拉得完，之後也還拉得動（把手被換掉也要收得到放手）
      await X.clear(); await X.mk(w); { const h0 = await X.head(w); await X.drag(h0[0], h0[1], -200, -150); }
      const m0 = await X.box(w[0]), mg = await X.grip(w[0], 'br'); await X.page.mouse.move(mg.x, mg.y); await X.page.mouse.down(); await X.page.mouse.move(mg.x + 20, mg.y + 20); await X.mk([0, 0, 0, 'launchAlertRows=' + ROWS(7) + ';renderLaunchAlertBox()']); await X.page.mouse.move(mg.x + 60, mg.y + 50); await X.page.mouse.up(); await X.zz(60);
      const m1 = await X.box(w[0]), mg2 = await X.grip(w[0], 'br'); await X.drag(mg2.x, mg2.y, -30, 40); const m2 = await X.box(w[0]); check('拉到一半視窗重畫：照樣拉得完、之後還拉得動', near(m1.w, m0.w + 60) && near(m1.h, m0.h + 50) && near(m2.w, m1.w - 30) && near(m2.h, m1.h + 40), [R4(m0), R4(m1), R4(m2)]);
      // 視窗自己的樣式寫死最高多高（!important）：沒拉過照它的，自己拉高就照拉的，重新整理還在；點兩下又照它的
      await X.clear(); const CAP = '#launchAlertBox:not(.is-max){max-height:150px !important}'; await X.page.addStyleTag({ content: CAP }); await X.mk(w); { const h0 = await X.head(w); await X.drag(h0[0], h0[1], -200, -200); } const c0 = await X.box(w[0]), cg = await X.grip(w[0], 'br'); await X.drag(cg.x, cg.y, -20, 90); const c1 = await X.box(w[0]); await X.ev((id) => document.getElementById(id).remove(), w[0]); await X.mk(w); const c2 = await X.box(w[0]); const ch = await X.head(w); await X.page.mouse.dblclick(ch[0], ch[1]); await X.zz(80); const c3 = await X.box(w[0]);
      await X.ev((t) => document.querySelectorAll('style').forEach((x) => { if (x.textContent === t) x.remove(); }), CAP); check('視窗自己寫死最高多高：拉高照拉的、關掉重跳還在，點兩下才回去', near(c0.h, 150) && near(c1.h, 240) && near(c2.h, 240) && near(c3.h, 150), [R4(c0), R4(c1), R4(c2), R4(c3)]);
      // 只拉寬：高度照舊跟著內容（沒拉過高的不留白）
      await X.clear(); await X.mk(w); const g4 = await X.grip(w[0], 'l'); await X.drag(g4.x, g4.y, -80, 0); const v0 = await X.box(w[0]); await X.mk([0, 0, 0, 'launchAlertRows=' + ROWS(2) + ';renderLaunchAlertBox()']); const v1 = await X.box(w[0]); check('只拉寬、沒拉高：高度照舊跟著內容，不留一大塊空白', near(v0.w, v1.w) && v1.h < v0.h - 60, { v0: R4(v0), v1: R4(v1) });
      // 以前（只記「最高多高」那時候）存的大小：照舊縮到內容高；以前拖過的位置不變
      await X.clear(); await X.ev(() => { localStorage.setItem('mclTouchPos', JSON.stringify({ left: 333, top: 222 })); localStorage.setItem('mclTouchPosWin', JSON.stringify({ w: 700, h: 600, min: false })); }); await X.mk(WIN[6]); const o1 = await X.box('mclTouchBox'); check('以前存的位置、大小照舊：在原位、寬 700、高度縮到內容', near(o1.l, 333) && near(o1.t, 222) && near(o1.w, 700) && o1.h < 420, R4(o1));
      await X.ctx.close();
    }
    { // 看盤版面：每一種都在最上面、✕ 按得到（機器人新進榜以前整個被蓋住）
      for (const k of ['pc', 'pad']){
        const X = await open(k, '/'); await X.ev(() => { openXqBoard(); }); await X.zz(900); const bad = [], on1 = await X.ev(() => { const b = document.getElementById('xqBoard'); return !!b && !b.hidden; });
        for (const w of WIN){ await X.clear(); await X.mk(w); const r = await X.box(w[0]), x = r && await X.x(w[0]), v = r && await X.ev((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return [[0.1, 0.1], [0.5, 0.4], [0.9, 0.7]].every(([a, b]) => { const t = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b); return !!t && (e.contains(t) || t === e); }); }, w[0]); if (!r || !x || !x.ok || !v) bad.push([w[0], R4(r), x, v]); if (w[0] === 'tdAlertBox') await X.shot('board_td'); }
        check(NAME[k] + '看盤版面：每一種都蓋在最上面、✕ 按得到', on1 && !bad.length, { on1, bad }); await X.ctx.close();
      }
    }
    { // 機器人新進榜：一格也有 ✕，按了整個關掉
      const X = await open('ph', '/'); await X.clear(); await X.mk([0, 0, 0, 'tdAlert.cards=[{kind:"blade",group:"測試族",newCodes:new Set(["9101"]),title:"新進榜：測試",html:"<div>內容</div>"}];tdAlertRender()']); const x = await X.x('tdAlertBox'); if (x) await X.tap(x.x, x.y); await X.zz(80); check('機器人新進榜：只有一格時標題列也有 ✕，按了整個關掉', x && x.ok && (await X.box('tdAlertBox')) === null, x); await X.ctx.close();
    }
  }

  // ===== 容易壞的地方（2026-12-31 核對出來的）=====
  const DATA = [0, 0, 0, '(function(){ const cs = Array.from({ length: 9 }, (_, i) => String(9101 + i)); lastData = lastData || { groups: [] }; lastData.groups = (lastData.groups || []).filter((g) => g.name !== "測試族群"); lastData.groups.push({ name: "測試族群", stocks: cs.map((c, i) => ({ code: c, name: "測試" + i, price: [101.5, 1285, 87.35][i % 3], changePercent: [2.13, -9.98, 10][i % 3] })) }); mainForceRanking = cs.map((c, i) => ({ code: c, strengthPct: [12.3, -8.45, 25.6][i % 3] })); stockFlags = {}; cs.forEach((c, i) => { stockFlags[c] = [{ marginable: true, shortable: true, dayTradeEligible: true, hasStockFutures: true, hasMiniStockFutures: true }, { marginable: false, shortable: false, dayTradeEligible: false }, { marginable: true, shortable: false, dayTradeEligible: true }][i % 3]; }); })()'];   // 真的會有的寬度：四位數的價、漲停、大戶力紅底、交易條件標籤
  const P11 = devices['iPad Pro 11'], P13L = devices['iPhone 13 landscape'];
  if (on('edge')){
    { // 機器人新進榜：很多格、框變矮，一格一格照原本的高度、在框裡捲得到每一行
      const TD = (n) => [0, 0, 0, 'tdAlert.cards=Array.from({length:' + n + '},(_,i)=>({kind:i%2?"k12":"blade",group:"測試族群"+i,newCodes:new Set(["9101"]),title:"新進榜：測試族群"+i,html:"<div class=\\"t-ln\\">9101 測試一 100.5 +2.1%</div><div class=\\"t-ln\\">9102 測試二 88 +1.1%</div>"}));tdAlertRender()'];
      const see = (X) => X.ev(() => { const e = document.getElementById('tdAlertBox'), s = e.querySelector('.td-alert-in'), a = e.getBoundingClientRect(), L = [...s.querySelectorAll('.t-ln')]; let miss = 0; L.forEach((x) => { const it = x.closest('.td-alert-item'); x.scrollIntoView({ block: 'nearest' }); it.scrollTop = 0; /* 格子自己不能捲：被壓扁切掉的就是看不到 */ const q = x.getBoundingClientRect(), t = document.elementFromPoint(q.left + 30, (q.top + q.bottom) / 2); if (q.bottom > a.bottom + 0.5 || q.bottom > it.getBoundingClientRect().bottom + 0.5 || !(t === x || x.contains(t))) miss++; }); s.scrollTop = 0; return { n: L.length, miss, over: Math.round(s.getBoundingClientRect().bottom - a.bottom) }; });
      const bad = [];
      { const X = await open('ph', '/pick'); await X.mk([0, 0, 0, FPP(9)]); await X.zz(200); for (const n of [4, 6]){ await X.ev(() => { const x = document.getElementById('tdAlertBox'); if (x) x.remove(); }); await X.mk(TD(n)); await X.zz(120); const v = await see(X), b = await X.box('tdAlertBox'); if (v.n !== n * 2 || v.miss || v.over > 0) bad.push(['手機選股頁 ' + n + ' 格', v, R4(b)]); } await X.shot('td6'); await X.ctx.close(); }
      { const X = await open('ph', '/', { ctx: P13L }); await X.mk(TD(3)); await X.zz(120); const v = await see(X); if (v.miss || v.over > 0) bad.push(['手機橫放首頁', v]); await X.shot('td3_land'); await X.ctx.close(); }
      { const X = await open('pc', '/'); await X.mk(TD(3)); const a = await X.box('tdAlertBox'), g = await X.grip('tdAlertBox', 't'); await X.drag(g.x, g.y, 0, 150); const v = await see(X), b = await X.box('tdAlertBox'); await X.shot('td_short'); if (!near(b.h, a.h - 150) || v.miss || v.over > 0) bad.push(['電腦拉矮 150', v, R4(a), R4(b)]); await X.ctx.close(); }
      check('機器人新進榜：格子很多、自己拉矮，每一行都捲得到、不會被壓扁、不會跑出框外', !bad.length, bad);
    }
    { // 自選股提醒：現價、漲跌幅、漲跌、大戶力要對齊上面的欄名，不可以被左邊的字推到框外
      const T = [0, 0, 0, 'alertsEnabled=true;trkAlertLines=[];trkNotify([{code:"9101",name:"測試一",time:"10:00",text:"站上 100（現價 101.5）",bull:true},{code:"9102",name:"測試二",time:"10:01",text:"跌破 20 日線 1302（現價 1285）",bull:false},{code:"9103",name:"測試三",time:"10:02",text:"創 60 日新高、爆量（均量 3.2 倍）、站上月線",bull:true}])'];
      const al = (X) => X.ev(() => { const e = document.getElementById('trkAlertBox'), b = e.getBoundingClientRect(), h = [...e.querySelectorAll('.trk-a-head span')].map((x) => x.getBoundingClientRect().right); return [...e.querySelectorAll('.trk-a-q')].map((q) => [...q.querySelectorAll('.trk-a-n')].map((x, i) => { const g = document.createRange(); g.selectNodeContents(x); const r = g.getBoundingClientRect(); return [Math.round(x.getBoundingClientRect().right - h[i]), r.right <= b.right - 8 && r.left >= b.left + 4]; })).flat().concat(h.map((x) => [0, x <= b.right - 8 && x > b.left + 30])).filter(([d, ok]) => Math.abs(d) > 2 || !ok); });
      const bad = [];
      for (const [t, k, c] of [['iPad 直', 'pad', P11], ['iPad 橫', 'pad', null], ['手機', 'ph', null]]){ const X = await open(k, '/', c ? { ctx: c } : {}); await X.mk(DATA); await X.mk(T); const a = await al(X), b0 = await X.box('trkAlertBox'); if (a.length) bad.push([t, '預設', a, R4(b0)]); await X.shot('trk' + (c ? 'P' : '')); for (const W of [420, 300, 240]){ const b = await X.box('trkAlertBox'); if (b.w <= W) continue; const g = await X.grip('trkAlertBox', 'r'); await X.drag(g.x, g.y, W - b.w, 0); const v = await al(X), d = await X.box('trkAlertBox'), m = await X.ev(() => awBot()); if (v.length || d.b > m + 1) bad.push([t, '拉到寬 ' + W, v, R4(d), m]); } await X.shot('trk240' + (c ? 'P' : '')); await X.ctx.close(); }
      check('自選股提醒：手機、iPad 四個數字對齊欄名、都在框裡，拉到最窄也是；拉窄變高不會蓋到導覽列', !bad.length, bad);
    }
    { // 最小阻力線：一跳出來就看得到「訊號」整欄（不用左右滑），欄名跟內容同一欄；電腦的順序不變
      const T = [0, 0, 0, 'mrlSigLines.length=0;mrlSigNotify(Object.keys(MRL_KIND_TXT).map((k,i)=>({code:String(9101+i%9),name:"測試"+i,kind:k,key:"91"+i+"|M5|"+k,ts:Date.now(),price:1285,ref:1302,src:"5 分K：這根收完就算數"})),true)'];
      const see = (X) => X.ev(() => { const s = document.querySelector('#mrlSigBox .mt-scroll'), c = s.getBoundingClientRect(), th = [...s.querySelectorAll('thead th')], ix = (t) => th.findIndex((x) => x.textContent.indexOf(t) === 0), R = [...s.querySelectorAll('tbody tr')]; return { at: ix('訊號'), n: R.length, cut: R.filter((r) => { const b = r.querySelector('td > b.up,td > b.down'); return b.getBoundingClientRect().right > c.left + s.clientWidth + 0.5; }).length + (th[ix('訊號')].getBoundingClientRect().left > c.right - 30 ? 1 : 0), mix: R.filter((r) => ![...r.children][ix('訊號')].querySelector('b.up,b.down') || ![...r.children][ix('漲跌')].hasAttribute('data-mrl-chg') || ![...r.children][ix('大戶力')].hasAttribute('data-mt-hold')).length, tall: Math.max(...R.map((r) => { const b = r.querySelector('td > b.up,td > b.down'); return b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).fontSize); })) }; });
      const bad = [];
      for (const [t, k, c] of [['手機', 'ph', null], ['iPad 直', 'pad', P11], ['iPad 橫', 'pad', null], ['電腦', 'pc', null]]){ const X = await open(k, '/', c ? { ctx: c } : {}); await X.mk(DATA); await X.mk(T); const v = await see(X); await X.shot('mrl' + (c ? 'P' : '')); if (v.n !== 12 || v.mix || v.cut || v.at !== (k === 'pc' ? 5 : 2) || v.tall > 2.8) bad.push([t, v]); await X.ctx.close(); }
      check('最小阻力線提醒：手機、iPad 一打開就看得到整欄「訊號」（最多兩行字）；電腦欄位順序不變', !bad.length, bad);
    }
    { // 以前（位置沒有 v 記號）拖到最下面、只露出標題列的：更新以後照樣停在那裡；其他的整個夾回畫面；視窗縮小照樣夾回
      const X = await open('pc', '/'), bad = [], put = async (w, top) => { await X.clear(); await X.ev(([k, t]) => localStorage.setItem(k, JSON.stringify({ left: 300, top: t })), [w[1], top]); await X.mk(w); return X.box(w[0]); };
      for (const w of [WIN[0], WIN[1], WIN[11]]){ const a = await put(w, 822), x = await X.x(w[0]); if (!near(a.t, 822) || !near(a.l, 300) || !x.ok) bad.push([w[0], '停在最下面的跑掉了', R4(a)]); const b = await put(w, 700); if (!inside(b)) bad.push([w[0], '一半在畫面下面的沒有夾回', R4(b)]); const c = await put(w, 60); if (!near(c.t, 60)) bad.push([w[0], '整個在畫面裡的跑掉了', R4(c)]); }
      const a = await put(WIN[0], 822); await X.size(1200, 700); const b = await X.box(WIN[0][0]); if (!inside(b)) bad.push(['縮小視窗沒有夾回', R4(a), R4(b)]);
      check('以前拖到最下面只露出標題列的：照樣停在那裡；其他的夾回畫面', !bad.length, bad); await X.ctx.close();
    }
    { // 手機選股頁：往下拉大，停在底下那一塊的上面，角把手還按得到
      const X = await open('ph', '/pick'), bad = []; await X.mk([0, 0, 0, FPP(9)]); await X.zz(200);
      for (const w of [WIN[0], WIN[2], WIN[8]]){ await X.mk(w); const g = await X.grip(w[0], 'br'); await X.drag(g.x, g.y, 60, 500); const b = await X.box(w[0]), m = await X.ev(() => document.getElementById('spkDock').getBoundingClientRect().top), g2 = await X.grip(w[0], 'br'); await X.shot('big_' + w[0]); if (b.b > m + 0.5 || !g2.ok) bad.push([w[0], R4(b), m, g2]); else { await X.drag(g2.x, g2.y, -30, -40); const c = await X.box(w[0]); if (c.h >= b.h) bad.push([w[0], '拉大以後縮不回來', R4(b), R4(c)]); } await X.ev((id) => document.getElementById(id).remove(), w[0]); }
      check('手機選股頁：視窗往下拉大，停在底下那一塊上面、角把手還按得到', !bad.length, bad); await X.ctx.close();
    }
  }

  // ===== 手機、iPad 選股頁下面那一塊 =====
  const dk = (X) => X.ev(() => { const D = document.getElementById('spkDock'); if (!D) return null; const r = D.getBoundingClientRect(), h = D.querySelector('.sdk-h').getBoundingClientRect(), hit = (q) => { const b = D.querySelector(q); if (!b || !b.getClientRects().length) return null; const c = b.getBoundingClientRect(), a = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return !!a && b.contains(a); }, z = (q) => { const b = D.querySelector(q); if (!b || !b.getClientRects().length) return null; const c = b.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2, w: c.width, h: c.height, t: c.top, see: getComputedStyle(b, '::after').backgroundImage !== 'none' || getComputedStyle(b, '::after').backgroundColor !== 'rgba(0, 0, 0, 0)', all: [[1, 1], [c.width - 1, 1], [1, c.height - 1], [c.width - 1, c.height - 1]].every(([p, q]) => document.elementFromPoint(c.left + p, c.top + q) === b) }; }, L = document.getElementById('spkList').getBoundingClientRect();
    return { l: r.left, t: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight, hx: h.left + 50, hy: h.top + h.height / 2, min: D.classList.contains('min'), fl: D.classList.contains('fl'), x: hit('[data-sdk-x]'), v: hit('[data-sdk-min]'), tab: D.querySelectorAll('[data-sdk]').length, rows: [...D.querySelectorAll('.spx-r')].filter((x) => { const q = x.getBoundingClientRect(); return q.height && q.top >= r.top && q.bottom <= r.bottom + 1; }).length, top: z('.sdk-top'), rz: z('.sdk-rz'), bodyB: D.querySelector('.sdk-b').getBoundingClientRect().bottom, listB: L.bottom, room: document.getElementById('spkPage').classList.contains('spk-dkx') }; });
  const DOCK = [0, 0, 0, FPP(9)];
  const reload = async (X) => { await X.page.reload({ waitUntil: 'load' }); await X.page.addStyleTag({ content: '#remindModal{display:none !important}' }); await X.zz(1500); await X.mk(DOCK); await X.zz(200); };
  const three = async (X) => { await X.ev(() => { try { localStorage.removeItem('spkXpopOffX'); } catch (_){} }); for (const w of PICK3) await X.mk(w); await X.zz(250); };
  const tabs = (X) => X.ev(() => { const D = document.getElementById('spkDock'), r = D.getBoundingClientRect(), x = D.querySelector('[data-sdk-x]').getBoundingClientRect(); let hit = 0; for (const p of [0.2, 0.5, 0.8]) for (const q of [0.2, 0.5, 0.8]){ const e = document.elementFromPoint(x.left + x.width * p, x.top + x.height * q); if (e && e.closest('[data-sdk-x]')) hit++; } return { top: r.top, h: r.height, w: r.width, on: MPD.tab, min: D.classList.contains('min'), fl: D.classList.contains('fl'), hit, head: D.querySelector('.sdk-h').getBoundingClientRect().height, tb: Object.fromEntries([...D.querySelectorAll('[data-sdk]')].map((b) => { const q = b.getBoundingClientRect(); return [b.dataset.sdk, [q.left, q.top, q.width, q.height]]; })), rows: [...D.querySelectorAll('.sdk-on .spx-r')].filter((x) => { const q = x.getBoundingClientRect(); return q.height && q.top >= D.querySelector('.sdk-b').getBoundingClientRect().top - 1 && q.bottom <= r.bottom + 1; }).length }; });
  if (on('dockph')){
    // 320～390 寬：三個分頁都在的時候整排看得到（原本「預估」被 ▾ 切掉一半）
    { const X = await open('ph', '/pick', { ctx: devices['iPhone SE'], seed: { spkXpop: '1' } }); await three(X); const r = []; for (const [w, h] of [[320, 568], [360, 640], [390, 664]]){ await X.page.setViewportSize({ width: w, height: h }); await X.zz(300); r.push(await X.ev(() => { mpdSync(); const T = document.querySelector('#spkDock .sdk-t'), q = T.getBoundingClientRect(); T.scrollLeft = 0; return [innerWidth, [...T.querySelectorAll('[data-sdk]')].map((b) => { const c = b.getBoundingClientRect(); return [b.innerText.replace(/\s+/g, ''), c.left >= q.left - 1 && c.right <= q.right + 1]; })]; })); } await X.shot('dock3_320');
      check('小手機（320、360、390 寬）三個分頁都在：整排看得到，「預估」沒被 ▾ 蓋住', r.every((x) => x[1].length === 3 && x[1].every((t) => t[1])), r); await X.ctx.close(); }
    { const X = await open('ph', '/pick', { seed: { spkXpop: '1' } }); await three(X); await X.ev(() => { MPD.tab = 'f'; mpdSync(); }); const a = await tabs(X), bad = []; await X.shot('dock3');
      for (const k of ['x', 'e', 'f']) for (const dy of [5, 10]){ const p = await tabs(X), o = k === 'f' ? 'x' : 'f'; await X.ev((o) => { MPD.tab = o; mpdMin(false); mpdSync(); }, o); const mid = await X.ev(() => innerWidth / 2), q = p.tb[k], x = Math.max(q[0] + 10, Math.min(q[0] + q[2] - 10, mid)); await X.zz(400); await X.tap(x, p.top + dy); await X.zz(150); const b = await tabs(X); if (b.on !== k || b.min || b.fl) bad.push([k, dy, Math.round(x), b.on, b.min]); }
      check('手機那塊三個分頁：手指點分頁最上面那一截（橫桿伸進來的地方）也會切過去', Object.keys(a.tb).length === 3 && !bad.length, { a, bad });
      const t0 = await tabs(X); await X.drag(await X.ev(() => innerWidth / 2), t0.top + 7, 0, -80); const t1 = await tabs(X); check('按住同一截往上拖，照樣是改高度、不會變浮動', near(t1.h, t0.h + 80, 2) && !t1.fl && t1.on === t0.on, [t0, t1]);
      const h = await dk(X); await X.drag(h.hx - 20, h.t + 30, 0, -140); const f = await dk(X); if (f && f.rz) await X.drag(f.rz.x, f.rz.y, -300, -400); const m = await tabs(X); await X.shot('dock3_min'); check('手機浮動小窗縮到最小：✕ 沒被角把手蓋住、至少看得到一列', m.fl && near(m.w, 240, 2) && m.hit === 9 && m.rows >= 1, m);
      await X.ctx.close(); }
    const X = await open('ph', '/pick'); await X.mk(DOCK); await X.zz(200); const a = await dk(X); await X.shot('dock');
    check('手機那塊：預設貼底、最多三成五；上緣有看得見的橫桿，✕、▼ 按得到', a && near(a.b, a.H) && near(a.w, a.W) && a.h <= a.H * 0.35 + 1 && a.x && a.v && a.top && a.top.see && a.top.w >= 120 && a.top.h >= 24 && !a.fl && !(a.rz), a);
    await X.drag(a.top.x, a.top.y, 0, -150); const b = await dk(X); await X.shot('dock_tall');
    check('手機那塊：按住橫桿往上拖 150，高 150；整頁讓位跟著算（名單停在它上面）', b && near(b.h, a.h + 150, 2) && near(b.b, b.H) && b.listB <= b.t + 1.5 && b.room, { a: [a.h, a.t], b });
    await X.drag(b.top.x, b.top.y, 0, -600); const c = await dk(X), t0 = await X.ev(() => { const x = document.querySelector('#spkPage .spk-head').getBoundingClientRect(); return [x.top, x.bottom]; }); await X.shot('dock_max'); await X.drag(c.top.x, c.top.y, 0, 900); const d = await dk(X); await X.shot('dock_low');
    check('手機那塊：最高約 75% 畫面、最矮留標題和兩列', c && near(c.h, c.H * 0.75, 3) && c.t > t0[1] - 1 && d && d.rows === 2 && d.h < 230 && near(d.b, d.H), { c: c && [c.h, c.H], d: d && [d.h, d.rows], t0 });
    await X.drag(d.top.x, d.top.y, 0, -60); const e = await dk(X); await reload(X); const f = await dk(X); check('手機那塊：重新整理，拉過的高度記得', e && f && near(e.h, f.h) && near(e.h, d.h + 60, 2), { e: e && e.h, f: f && f.h });
    await X.tap(f.hx, f.hy); await X.zz(150); const g = await dk(X); await X.tap(g.hx, g.hy); await X.zz(150); const h = await dk(X); check('手機那塊：點分頁照舊收起、展開（沒有變成拖）', g.min && !g.fl && !h.min && !h.fl && near(h.h, f.h), { g: [g.min, g.fl, g.h], h: [h.min, h.fl, h.h] });
    await X.drag(h.hx, h.hy, 4, -5); const h2 = await dk(X); if (h2.min){ await X.tap(h2.hx, h2.hy); await X.zz(120); } check('手機那塊：手指只滑 6px 不算拖，沒有變浮動', !h2.fl, h2 && [h2.fl, h2.min]);
    const h3 = await dk(X); await X.drag(h3.hx, h3.hy, 0, -120); const i = await dk(X); await X.shot('dock_float');
    check('手機那塊：標題往上拖，變成浮動小窗（寬約 88%）、整頁不用再讓位；右下角把手 40×40、不蓋清單', i && i.fl && near(i.w, i.W * 0.88, 3) && i.b < i.H - 40 && near(i.t, h3.t - 120, 3) && !i.room && i.x && i.v && i.rz && i.rz.see && i.rz.w >= 40 && i.rz.h >= 40 && i.rz.all && i.bodyB <= i.rz.t + 1, i);
    await X.drag(i.hx, i.hy, 18, -70); const j = await dk(X); await X.drag(j.hx, j.hy, -20, 20); const j2 = await dk(X); check('浮動小窗：左右、上下都拖得動', near(j.l - i.l, 18) && near(j.t - i.t, -70) && near(j2.l - j.l, -20) && near(j2.t - j.t, 20) && !j2.min, [[i.l, i.t], [j.l, j.t], [j2.l, j2.t]]);
    await X.drag(j2.rz.x, j2.rz.y, -60, 70); const m = await dk(X); await X.shot('dock_float_rz'); check('浮動小窗：右下角拉大小', near(m.w, j2.w - 60) && near(m.h, j2.h + 70) && near(m.l, j2.l) && near(m.t, j2.t) && m.x && m.v, [R4(j2), R4(m)]);
    await reload(X); const n = await dk(X); check('浮動小窗：重新整理，位置、大小、浮動都記得', n && n.fl && same(m, n), [R4(m), R4(n)]);
    await X.size(664, 390); const o = await dk(X); await X.shot('dock_float_turn'); check('浮動小窗：手機橫過來還在畫面裡、✕ 按得到', o && inside(o) && o.x, o); await X.size(390, 664); const o2 = await dk(X); check('轉回來在原本的地方', same(n, o2), [R4(n), R4(o2)]);
    await X.drag(o2.hx, o2.hy, 0, 620); const q = await dk(X); await X.shot('dock_back'); check('浮動小窗拖到最下面放開：貼回底部、高度是貼底時拉過的、整頁照舊讓位', q && !q.fl && near(q.b, q.H) && near(q.w, q.W) && near(q.h, f.h) && q.room, { q, f: f.h });
    await reload(X); const q2 = await dk(X); check('貼回去也記得', q2 && !q2.fl && near(q2.b, q2.H), q2);
    await X.ev(() => { document.querySelector('#spkDock .sdk-b').scrollTop = 0; }); await X.tap(q2.top.x, q2.top.y); await X.zz(90); await X.tap(q2.top.x, q2.top.y); await X.zz(150); const s = await dk(X); check('橫桿點兩下：回到預設高度', near(s.h, a.h), [s.h, a.h]);
    const cx = await X.btn('spkDock', '[data-sdk-x]'); await X.tap(cx.x, cx.y); await X.zz(200); check('✕ 照舊關得掉', (await dk(X)) === null);
    await X.ctx.close();
  }
  if (on('dockpad')){
    for (const c of [P11, null]){ const X = await open('pad', '/pick', { ctx: c || {}, seed: { spkXpop: '1' } }); await three(X); const a = await dk(X); await X.drag(a.hx, a.hy, -150, -200); const b = await dk(X); await X.drag(b.rz.x, b.rz.y, -300, -300); const m = await tabs(X); await X.shot('dock3_min' + (c ? 'P' : '')); check('iPad' + (c ? '直的' : '橫的') + '那塊縮到最小：三個分頁排成幾行都一樣，✕ 沒被角把手蓋住、至少看得到一列', Object.keys(m.tb).length === 3 && near(m.w, 240, 2) && m.hit === 9 && m.rows >= 1, m); await X.ctx.close(); }
    const X = await open('pad', '/pick'); await X.mk(DOCK); await X.zz(200); const a = await dk(X); await X.shot('dock');
    check('iPad 那塊：右下角有看得見的把手，40×40、不蓋清單', a && a.rz && a.rz.see && a.rz.w >= 40 && a.rz.h >= 40 && a.rz.all && a.bodyB <= a.rz.t + 1 && !(a.top), a);
    await X.drag(a.hx, a.hy, -200, -250); const b = await dk(X); await X.drag(b.rz.x, b.rz.y, 110, 130); const c = await dk(X); await X.shot('dock_rz'); check('iPad 那塊：拉右下角，寬高照拉的、左上角不動', near(b.l, a.l - 200, 2) && near(c.w, b.w + 110) && near(c.h, b.h + 130) && near(c.l, b.l) && near(c.t, b.t), [R4(a), R4(b), R4(c)]);
    await X.drag(c.hx, c.hy, -90, 40); const d = await dk(X); check('iPad 那塊：拉過大小以後照樣拖得動、大小不變', near(d.l, c.l - 90) && near(d.t, c.t + 40) && near(d.w, c.w) && near(d.h, c.h), [R4(c), R4(d)]);
    await reload(X); const e = await dk(X); check('iPad 那塊：重新整理，位置、大小都記得', same(d, e, 2), [R4(d), R4(e)]);
    await X.size(834, 1080); const f = await dk(X); await X.shot('dock_turn'); check('iPad 轉直的：還在畫面裡、✕ 按得到', f && inside(f) && f.x, f); await X.size(1194, 834); const g = await dk(X); check('轉回來在原本的地方', same(e, g, 2), [R4(e), R4(g)]);
    await X.tap(g.hx, g.hy); await X.zz(150); const h = await dk(X); await X.shot('dock_min'); await X.tap(h.hx, h.hy); await X.zz(150); const i = await dk(X); check('iPad 那塊：收成一行只剩標題、沒有角把手；展開回到拉過的大小', h.min && h.h < 60 && !h.rz && same(g, i, 2), [R4(h), R4(i)]);
    await X.tap(i.rz.x, i.rz.y); await X.zz(90); await X.tap(i.rz.x, i.rz.y); await X.zz(150); const j = await dk(X); check('角把手點兩下：回到預設大小', near(j.w, a.w) && near(j.h, a.h, 2), [R4(j), R4(a)]);
    await X.ctx.close();
  }
  check('整個過程沒有網頁錯誤', errs.length === 0, errs.slice(0, 4));
  await br.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（共 ' + results.length + ' 項）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
