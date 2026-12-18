/* 志工 App：上線分享位置、接收召喚、角色任務導引、CPR 節拍器、任務回報 */
(function () {
  'use strict';
  const { esc, toast, modal, mapSVG, ROLE_NAME, I } = RHUI;
  let S = RHUI.sync();
  const view = document.getElementById('view');
  const ME = () => S.volunteers.find(v => v.id === S.demoVolunteer);
  let logged = localStorage.getItem('rh.app.login') === '1';

  /* ---------------- 共用查詢 ---------------- */
  function pendingAlert(now) {
    for (const inc of S.incidents) {
      if (inc.simulated || (inc.status !== 'dispatching' && inc.status !== 'active')) continue;
      const iv = inc.invites.find(i => i.vid === S.demoVolunteer && !i.response);
      if (iv && now - iv.invitedAt < S.settings.acceptWindowSec * 1000) return { inc, iv };
    }
    return null;
  }
  function myMission() {
    for (const inc of S.incidents) {
      if (inc.simulated) continue;
      const iv = inc.invites.find(i => i.vid === S.demoVolunteer && i.response === 'accepted' && i.role !== 'RELEASED');
      if (!iv) continue;
      const reported = S.reports.some(r => r.incId === inc.id && r.vid === S.demoVolunteer);
      if (!reported && (inc.status !== 'cancelled')) return { inc, iv };
    }
    return null;
  }
  function route() { return (location.hash.replace(/^#\/?/, '') || 'home').split('/'); }
  function go(h) { location.hash = '#/' + h; }

  /* ---------------- 版面 ---------------- */
  function chrome(title, back) {
    document.getElementById('appbar').innerHTML = (back ? '<a href="#/' + back + '" style="font-size:20px;color:var(--ink)">‹</a>' : RHUI.LOGO.replace('class="logo"', 'class="logo" style="width:26px;height:26px"')) +
      '<b class="grow">' + title + '</b>' + (logged ? '<span class="pill ' + (ME().onDuty ? 'good' : '') + '">' + (ME().onDuty ? '上線中' : '離線') + '</span>' : '');
    const r = route()[0];
    const unread = S.notifications.filter(n => n.vid === S.demoVolunteer && !n.read).length;
    document.getElementById('tabbar').innerHTML = logged ? [['home', '首頁', I.home], ['notices', '通知' + (unread ? '（' + unread + '）' : ''), I.bell], ['history', '任務紀錄', I.list], ['me', '我的', I.user]]
      .map(t => '<a href="#/' + t[0] + '" class="' + (r === t[0] ? 'on' : '') + '">' + t[2] + t[1] + '</a>').join('') : '';
  }

  /* ---------------- 畫面 ---------------- */
  const V = {};
  V.login = function () {
    chrome('接力心 志工 App');
    view.innerHTML = '<div class="center" style="padding:30px 0 10px">' + RHUI.LOGO.replace('class="logo"', 'style="width:72px;height:72px"') + '<h2 style="margin-top:10px">接力心 RelayHeart</h2><p class="muted small">在救護車抵達前，接力守護每一分鐘</p></div>' +
      '<div class="card stack"><h3>志工登入</h3><p class="small muted" style="margin:0">正式版以手機號碼＋簡訊驗證碼登入；本原型使用展示帳號。</p>' +
      '<div class="card flat"><b>林怡君</b>　<span class="pill good">CPR+AED 證書・有效</span><div class="tiny muted">志工編號 V001・大專學生</div></div>' +
      '<button class="btn primary block lg" id="login">以展示帳號登入</button></div>' +
      '<div class="card stack" style="margin-top:12px"><h3>還不是志工？</h3><p class="small muted" style="margin:0">年滿 18 歲、持有效 CPR＋AED 訓練證書即可申請，管理單位審核證書後開通（BR-08）。</p><button class="btn ghost block" id="apply">申請成為志工</button></div>';
  };
  V.home = function () {
    const me = ME(), now = RH.simNow(S), el = RH.eligibility(S, me, now), cs = RH.certState(me, now, S.settings);
    const al = pendingAlert(now), ms = myMission();
    chrome('嗨，' + me.name);
    const near = S.aeds.map(a => ({ a, d: RH.dist(a, me), av: RH.aedAvailability(a, now) })).sort((x, y) => x.d - y.d).slice(0, 4);
    view.innerHTML =
      (al ? alertCard(al, now) : '') +
      (ms && !al ? '<a href="#/mission/' + ms.inc.id + '" class="card" style="display:block;background:var(--ink);color:#fff;margin-bottom:12px"><div class="tiny" style="opacity:.7">執行中任務</div><b style="font-size:18px">' + ROLE_NAME[ms.iv.role] + '・' + esc(ms.inc.address) + '</b><div class="small" style="opacity:.8">點此查看導引 ›</div></a>' : '') +
      '<div class="card"><div class="row"><div class="grow"><b>值勤狀態</b><div class="small muted">' + (me.onDuty ? '上線中：系統會在附近發生心跳停止時通知您' : '離線：不分享位置，也不會收到召喚') + '</div></div><button class="toggle' + (me.onDuty ? ' on' : '') + '" id="duty" aria-label="上線切換"></button></div>' +
      '<div class="row small" style="margin-top:10px"><span class="pill ' + (el.ok ? 'good' : 'warn') + '">' + (el.ok ? '可被召喚' : el.reason) + '</span><span class="muted">位置僅在上線時以 100 公尺精度回傳</span></div></div>' +
      '<div class="card" style="margin-top:12px"><div class="row"><b class="grow">我的證照</b><span class="pill ' + cs.cls + '">' + cs.label + '</span></div><div class="small muted">' + esc(me.cert) + '・有效至 ' + me.certExpiry + '</div></div>' +
      '<div class="card" style="margin-top:12px"><b>我附近的 AED（此刻）</b>' + near.map(n => '<div class="vrow">' + I.aed + '<div class="grow">' + esc(n.a.name) + '<div class="tiny muted">' + esc(n.a.place) + '・' + RH.hoursText(n.a.hours) + '</div></div><div class="right center"><span class="pill ' + (n.av.ok ? 'good' : 'warn') + '">' + n.av.reason + '</span><div class="tiny muted">' + n.d + ' m</div></div></div>').join('') + '</div>' +
      '<div class="card flat" style="margin-top:12px"><div class="row"><b class="grow">累計出勤</b><span style="font-size:22px;font-weight:800">' + (me.missions || 0) + '</span> 次</div><div class="tiny muted">展示方式：在另一個分頁開「119 派遣台」，選地點 1 並啟動召喚，這裡就會收到通知。</div></div>';
  };
  function alertCard(al, now) {
    const left = Math.max(0, Math.ceil((al.iv.invitedAt + S.settings.acceptWindowSec * 1000 - now) / 1000));
    return '<div class="alertcard" style="margin-bottom:12px"><div class="row"><b style="font-size:18px">⚠ 緊急召喚：疑似心跳停止</b></div>' +
      '<div class="row" style="margin:10px 0"><div><div class="big">' + Math.round(al.iv.dist) + '<span style="font-size:18px"> 公尺</span></div><div class="small" style="opacity:.85">' + al.inc.placeType + '・步行約 ' + Math.ceil(al.iv.dist / S.settings.walkSpeed / 60) + ' 分鐘</div></div>' +
      '<div class="right center"><div class="big">' + left + '</div><div class="tiny" style="opacity:.85">秒內回應</div></div></div>' +
      '<div class="small" style="opacity:.9;margin-bottom:12px">接受後才會顯示詳細地址與您的任務（保護病患隱私）。救護車已同步出發。</div>' +
      '<div class="row"><button class="btn block" style="background:#fff;color:var(--red)" data-accept="' + al.inc.id + '">我可以前往</button><button class="btn" style="background:rgba(255,255,255,.18);color:#fff" data-decline="' + al.inc.id + '">無法前往</button></div></div>';
  }
  V.mission = function (id) {
    const inc = S.incidents.find(i => i.id === id); if (!inc) return go('home');
    const iv = inc.invites.find(i => i.vid === S.demoVolunteer);
    const now = RH.simNow(S);
    chrome('任務導引', 'home');
    if (!iv || iv.response !== 'accepted') { view.innerHTML = '<div class="card">您未參與此案件。</div>'; return; }
    if (iv.role === 'RELEASED') { view.innerHTML = '<div class="card center stack"><h3>感謝您的回應</h3><p class="muted">現場人力已足夠，本次無須前往。</p><a class="btn" href="#/home">回首頁</a></div>'; return; }
    const aed = iv.aedId ? S.aeds.find(a => a.id === iv.aedId) : null;
    const arrived = iv.arriveAt && iv.arriveAt <= now, picked = iv.aedPickedAt && iv.aedPickedAt <= now;
    const emsHere = inc.emsEta <= now, ended = inc.status === 'closed' || inc.status === 'cancelled';
    const steps = {
      AED: [['前往 AED：' + aed.name, '位置：' + aed.place, picked], ['取下 AED', '戶外箱開啟會自動警報，屬正常現象', picked], ['送到現場：' + inc.address, (inc.addrDetail || '') + '交給正在 CPR 的志工', arrived], ['打開 AED 電源，依語音指示操作', '貼片貼好、分析時所有人不要碰觸病患', arrived && emsHere]],
      CPR: [['前往現場：' + inc.address, '注意自身安全', arrived], ['確認無意識、無正常呼吸後開始壓胸', '胸部中央、5～6 公分深、每分鐘 100～120 下', arrived], ['持續按壓，每 2 分鐘與另一位志工換手', 'AED 送到後依語音指示', emsHere], ['救護人員到場後交接', '說明開始按壓時間、是否電擊', emsHere]],
      GUIDE: [['前往建築入口', inc.entrance ? '入口在 (' + inc.entrance.x + ', ' + inc.entrance.y + ')' : '現場附近路口', arrived], ['請管理員開門、按住電梯', '清出走道，方便擔架通過', arrived], ['看到救護車時揮手引導', '告知樓層與病患位置', emsHere]]
    }[iv.role];
    view.innerHTML =
      '<div class="card" style="border-top:5px solid ' + RHUI.ROLE_COLOR[iv.role] + '"><div class="row"><span class="pill role-' + iv.role + '" style="font-size:14px">' + ROLE_NAME[iv.role] + '</span><span class="right small muted">' + inc.id + '</span></div>' +
      '<h2 style="margin:8px 0 2px">' + esc(inc.address) + '</h2><div class="small muted">' + inc.placeType + (inc.callerNote ? '・' + esc(inc.callerNote) : '') + '</div>' +
      '<div class="statusbig" style="margin-top:10px"><div><span class="tiny muted">我' + (arrived ? '' : '預估') + '抵達</span><b>' + (arrived ? '已抵達' : RH.fmtDur(iv.arriveAt - now)) + '</b></div><div><span class="tiny muted">救護車</span><b style="color:var(--blue)">' + (emsHere ? '已到場' : RH.fmtDur(inc.emsEta - now)) + '</b></div></div></div>' +
      '<div class="card" style="margin-top:12px;padding:6px;height:300px">' + mapSVG(S, { incident: inc, focus: { x: inc.x, y: inc.y, r: 520 } }) + '</div>' +
      '<div class="card" style="margin-top:12px"><b>任務步驟</b><ul class="timeline" style="margin-top:8px">' + steps.map(s => '<li class="' + (s[2] ? 'accept' : '') + '"><b>' + esc(s[0]) + '</b>' + (s[2] ? ' ✓' : '') + '<div class="tiny muted">' + esc(s[1]) + '</div></li>').join('') + '</ul>' +
      '<div class="stack">' + (iv.role !== 'GUIDE' ? '<a class="btn primary block" href="#/cpr">開啟 CPR 節拍器</a>' : '') +
      (iv.role === 'AED' && !picked && !ended ? '<button class="btn ghost block" id="aedfail">回報：這台 AED 無法取用</button>' : '') +
      (emsHere || ended ? '<a class="btn green block" href="#/report/' + inc.id + '">結束任務並回報</a>' : '') + '</div></div>' +
      '<div class="tiny muted center" style="margin-top:10px">您的位置為示意模擬移動；正式版使用 GPS。善意施救受《緊急醫療救護法》第 14 條之 2 保障。</div>';
  };
  V.cpr = function () {
    chrome('CPR 節拍器', route()[1] ? 'mission/' + route()[1] : 'home');
    view.innerHTML = '<div class="card center"><p class="small muted" style="margin:0">跟著節拍用力、快速按壓胸部中央<br>每分鐘 110 下・深度 5～6 公分・讓胸部完全回彈</p>' +
      '<div class="metro" id="metro"><div style="font-size:42px" id="cnt">0</div><div class="small">點一下開始</div></div>' +
      '<div class="statusbig"><div><span class="tiny muted">已按壓時間</span><b id="ctime">0:00</b></div><div><span class="tiny muted">下次換手</span><b id="swap">2:00</b></div></div>' +
      '<p class="small muted">只做壓胸（Hands-only CPR）即可，不需要人工呼吸。AED 到達後，依語音指示貼上貼片。</p></div>';
    let timer = null, start = 0, n = 0;
    const m = document.getElementById('metro');
    m.onclick = () => {
      if (timer) { clearInterval(timer); timer = null; m.classList.remove('beat'); return; }
      start = Date.now(); n = 0; m.classList.add('beat');
      timer = setInterval(() => {
        n++; const sec = Math.floor((Date.now() - start) / 1000);
        const c = document.getElementById('cnt'); if (!c) { clearInterval(timer); return; }
        c.textContent = n; document.getElementById('ctime').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        const left = 120 - sec % 120; document.getElementById('swap').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
        if (sec > 0 && sec % 120 === 0 && n % 110 === 0) toast('已滿 2 分鐘，請與另一位施救者換手');
      }, 545);
    };
  };
  V.report = function (id) {
    const inc = S.incidents.find(i => i.id === id); if (!inc) return go('home');
    const iv = inc.invites.find(i => i.vid === S.demoVolunteer);
    chrome('任務回報', 'mission/' + id);
    view.innerHTML = '<div class="card stack"><div><b>' + esc(inc.address) + '</b><div class="tiny muted">' + inc.id + '・' + ROLE_NAME[iv.role] + '</div></div>' +
      '<div><label class="f">我做了哪些事</label><div class="stack">' +
      '<label class="check"><input type="checkbox" id="r_cpr" ' + (iv.role === 'CPR' ? 'checked' : '') + '><span>施行 CPR 壓胸</span></label>' +
      '<label class="check"><input type="checkbox" id="r_aed" ' + (iv.role === 'AED' ? 'checked' : '') + '><span>使用 AED</span></label>' +
      '<label class="check"><input type="checkbox" id="r_hand" checked><span>已交接給救護人員</span></label></div></div>' +
      '<div class="row"><div class="grow"><label class="f">AED 電擊次數</label><input type="number" id="r_shock" min="0" max="10" value="0"></div><div class="grow"><label class="f">接手後休息（不接召喚）</label><select id="r_rest"><option value="0">不需要</option><option value="12">12 小時</option><option value="24" selected>24 小時</option><option value="72">3 天</option></select></div></div>' +
      '<div><label class="f">您現在的身心狀況（1＝很不好，5＝很好）</label><div class="row" id="r_wb">' + [1, 2, 3, 4, 5].map(n => '<button class="btn grow' + (n === 4 ? ' blue' : '') + '" data-wb="' + n + '">' + n + '</button>').join('') + '</div></div>' +
      '<label class="check"><input type="checkbox" id="r_care"><span>我希望有專人聯繫關懷（目睹急救可能帶來壓力，這很正常）</span></label>' +
      '<div><label class="f">補充說明（選填）</label><textarea id="r_note" rows="2" placeholder="例：現場家屬已開始按壓"></textarea></div>' +
      '<button class="btn primary block lg" id="r_submit">送出回報</button><div class="tiny muted">回報內容只供急救品質分析與志工關懷，不會公開。</div></div>';
    let wb = 4;
    view.querySelectorAll('[data-wb]').forEach(b => b.onclick = () => { wb = Number(b.dataset.wb); view.querySelectorAll('[data-wb]').forEach(x => x.classList.toggle('blue', x === b)); });
    document.getElementById('r_submit').onclick = () => {
      S = RH.load(); const t = RH.simNow(S);
      const $ = id => document.getElementById(id);
      RH.submitReport(S, id, S.demoVolunteer, { didCPR: $('r_cpr').checked, usedAED: $('r_aed').checked, shocks: Number($('r_shock').value), handover: $('r_hand').checked, wellbeing: wb, wantCare: $('r_care').checked, restHours: Number($('r_rest').value), note: $('r_note').value, role: iv.role }, t);
      RH.audit(S, ME().name, '送出任務回報', id); RH.save(S);
      toast('回報已送出，謝謝您今天的勇氣', 'good');
      modal('<h3>謝謝您</h3><p>您的接力讓病患多了一分機會。目睹急救後出現失眠、反覆回想等反應是正常的；若需要協助，可撥打衛福部安心專線 <b>1925</b>（24 小時免付費）。</p><button class="btn primary block" data-close>回首頁</button>');
      go('home');
    };
  };
  V.notices = function () {
    chrome('通知');
    const list = S.notifications.filter(n => n.vid === S.demoVolunteer);
    view.innerHTML = list.length ? list.map(n => '<a class="card" style="display:block;margin-bottom:10px;color:inherit' + (n.read ? ';opacity:.7' : '') + '" href="#/' + (n.incId ? 'mission/' + n.incId : 'home') + '"><div class="row"><span class="pill ' + (n.kind === 'alert' ? 'bad' : n.kind === 'task' ? 'good' : 'info') + '">' + ({ alert: '召喚', task: '任務', info: '通知' }[n.kind] || '通知') + '</span><span class="tiny muted right">' + RH.fmtDateTime(n.t) + '</span></div><div style="margin-top:6px">' + esc(n.text) + '</div></a>').join('')
      : '<div class="card center muted">目前沒有通知</div>';
    S = RH.load(); S.notifications.forEach(n => { if (n.vid === S.demoVolunteer) n.read = true; }); RH.save(S);
  };
  V.history = function () {
    chrome('任務紀錄');
    const mine = S.incidents.filter(i => !i.simulated && i.invites.some(iv => iv.vid === S.demoVolunteer));
    view.innerHTML = '<div class="card flat small muted" style="margin-bottom:10px">列出您被召喚過的案件與回應。展示資料中的歷史案件不列入個人紀錄。</div>' +
      (mine.length ? mine.map(i => { const iv = i.invites.find(x => x.vid === S.demoVolunteer); const rep = S.reports.find(r => r.incId === i.id && r.vid === S.demoVolunteer);
        return '<a class="card" style="display:block;margin-bottom:10px;color:inherit" href="#/mission/' + i.id + '"><div class="row"><b class="grow">' + esc(i.address) + '</b><span class="pill ' + (iv.response === 'accepted' ? 'role-' + iv.role : '') + '">' + (iv.response === 'accepted' ? ROLE_NAME[iv.role] : iv.response === 'declined' ? '婉拒' : iv.response ? '逾時' : '待回應') + '</span></div><div class="tiny muted">' + i.id + '・' + RH.fmtDateTime(i.createdAt) + (rep ? '・已回報' : '') + '</div></a>'; }).join('') : '<div class="card center muted">尚無任務紀錄</div>');
  };
  V.me = function () {
    const me = ME(), now = RH.simNow(S), cs = RH.certState(me, now, S.settings);
    chrome('我的');
    view.innerHTML = '<div class="card"><div class="row"><div style="width:52px;height:52px;border-radius:50%;background:var(--red-l);display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--red);font-size:20px">' + esc(me.name[0]) + '</div><div class="grow"><b>' + esc(me.name) + '</b><div class="tiny muted">' + me.id + '・' + me.type + '・加入 ' + me.joinedAt + '</div></div></div></div>' +
      '<div class="card stack" style="margin-top:12px"><div class="row"><b class="grow">證照</b><span class="pill ' + cs.cls + '">' + cs.label + '</span></div><div class="small">' + esc(me.cert) + '・有效至 ' + me.certExpiry + '</div><div class="tiny muted">證照到期前 30 天會提醒複訓；過期後系統暫停召喚，上傳新證書並經審核後恢復。</div><button class="btn ghost" id="renew">上傳複訓證書（示範）</button></div>' +
      '<div class="card stack" style="margin-top:12px"><b>隱私與安全</b><div class="small">・只有「上線」時才回傳位置，精度 100 公尺；離線完全不追蹤。<br>・接受召喚前只看到距離與場所類型，接受後才顯示地址。<br>・任務結束 24 小時後，行進軌跡自動刪除，只保留抵達時間。</div></div>' +
      '<div class="card stack" style="margin-top:12px"><b>關懷資源</b><div class="small">衛福部安心專線 1925（24 小時）・志工關懷窗口：示範區消防局救護科</div></div>' +
      '<button class="btn ghost block" style="margin-top:12px" id="logout">登出</button>';
  };

  /* ---------------- 事件 ---------------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a'); if (!t) return;
    if (t.id === 'login') { logged = true; localStorage.setItem('rh.app.login', '1'); go('home'); render(); }
    else if (t.id === 'logout') { logged = false; localStorage.removeItem('rh.app.login'); render(); }
    else if (t.id === 'apply') modal('<h3>申請成為志工</h3><div class="stack"><div><label class="f">姓名</label><input type="text" id="ap_name" value="吳品睿"></div><div><label class="f">證書類別</label><select><option>CPR+AED 證書（衛福部認可訓練單位）</option><option>EMT-1／EMT-2 救護技術員</option><option>醫事人員</option></select></div><div><label class="f">證書有效期限</label><input type="date" value="2028-11-30"></div><div><label class="f">證書檔案</label><input type="text" value="CPR證書_2026-11.pdf"></div><label class="check"><input type="checkbox" checked><span>我已年滿 18 歲，並同意上線期間分享位置與隱私權政策</span></label><button class="btn primary block" data-close id="ap_ok">送出申請</button></div>', () => {});
    else if (t.id === 'ap_ok') toast('已送出，管理單位審核後會以簡訊通知（示範：後台「志工管理」可看到待審核申請）', 'good');
    else if (t.id === 'duty') {
      S = RH.load(); const me = ME(); me.onDuty = !me.onDuty; RH.audit(S, me.name, me.onDuty ? '上線' : '離線', me.id); RH.save(S);
      toast(me.onDuty ? '已上線，附近發生心跳停止時會通知您' : '已離線，停止分享位置'); render();
    } else if (t.dataset.accept || t.dataset.decline) {
      S = RH.load(); const id = t.dataset.accept || t.dataset.decline; const inc = S.incidents.find(i => i.id === id);
      RH.advanceIncident(S, inc, RH.simNow(S));
      const iv = RH.respond(S, inc, S.demoVolunteer, t.dataset.accept ? 'accepted' : 'declined', RH.simNow(S));
      RH.save(S);
      if (t.dataset.accept && iv && iv.response === 'accepted') go('mission/' + id); else { toast(iv && iv.response === 'timeout' ? '已超過回應時間' : '已回覆無法前往，謝謝'); render(); }
    } else if (t.id === 'aedfail') {
      const id = route()[1]; S = RH.load(); const inc = S.incidents.find(i => i.id === id);
      RH.reportAedUnavailable(S, inc, S.demoVolunteer, RH.simNow(S), '大門深鎖／找不到 AED'); RH.save(S);
      toast('已回報並通報管理單位，系統改派路線', 'good'); render();
    } else if (t.id === 'renew') {
      S = RH.load(); const me = ME(); me.certExpiry = '2028-12-31'; me.certPendingReview = true; RH.audit(S, me.name, '上傳複訓證書', me.id); RH.save(S); toast('已上傳，審核通過前沿用原證照效期', 'good'); render();
    }
  });

  let lastKey = '';
  function render() {
    S = RHUI.sync();
    if (!logged) { V.login(); return; }
    const r = route(); (V[r[0]] || V.home)(r[1]);
  }
  // 每秒刷新：有新召喚時自動跳回首頁顯示召喚卡
  setInterval(() => {
    S = RHUI.sync();
    if (!logged) return;
    const r = route()[0], now = RH.simNow(S), al = pendingAlert(now);
    const key = r + '|' + (al ? al.inc.id : '') + '|' + S.notifications.length;
    if (al && r !== 'home' && key !== lastKey) { lastKey = key; toast('收到緊急召喚！', 'bad'); go('home'); return; }
    lastKey = key;
    if (r === 'home' || r === 'mission') render();
  }, 1000);
  window.addEventListener('hashchange', render);
  RHUI.demoBar(() => S, () => render(), '<a class="btn" href="dispatch.html" target="_blank">開派遣台</a>');
  render();
})();
