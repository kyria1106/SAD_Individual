/* 計畫管理後台：成效儀表板、案件、志工資格、AED 狀態、覆蓋缺口分析、志工關懷、參數設定、稽核紀錄 */
(function () {
  'use strict';
  const { esc, toast, modal, mapSVG, ROLE_NAME, STATUS_NAME, pct, coverageAt } = RHUI;
  document.getElementById('brand').innerHTML = RHUI.LOGO + '接力心 <small>RelayHeart</small>';
  let S = RHUI.sync();
  const main = document.getElementById('main');
  const WHO = '救護科 專員 A-02';

  const NAV = [
    ['dashboard', '成效儀表板'], ['incidents', '案件紀錄'], ['volunteers', '志工管理'], ['aeds', 'AED 管理'],
    ['coverage', 'AED 覆蓋缺口'], ['care', '志工關懷'], ['settings', '派遣參數'], ['audit', '稽核紀錄']
  ];
  function route() { return (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/'); }
  function side() {
    const now = RH.simNow(S), r = route()[0];
    const badge = {
      volunteers: S.volunteers.filter(v => v.status === 'pending' || v.certPendingReview).length,
      aeds: S.aeds.filter(a => !RH.aedAvailability(a, now).ok && RH.aedAvailability(a, now).reason !== '非開放時間' || a.needsRestock).length,
      care: S.careTasks.filter(c => c.status === 'open').length
    };
    document.getElementById('side').innerHTML = NAV.map(n => '<a href="#/' + n[0] + '" class="' + (r === n[0] ? 'on' : '') + '">' + n[1] + (badge[n[0]] ? '<span class="badge">' + badge[n[0]] + '</span>' : '') + '</a>').join('') +
      '<div class="tiny muted" style="padding:14px 12px">資料為模擬資料，僅供課堂展示。</div>';
  }

  /* ---------------- 圖表 ---------------- */
  function arrivalChart(list) {
    const W = 760, H = 230, pad = 36, n = list.length, bw = (W - pad * 2) / Math.max(n, 1);
    const max = 600;
    const y = s => H - pad - Math.min(s, max) / max * (H - pad * 2);
    let g = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto">';
    [0, 120, 240, 360, 480, 600].forEach(s => { g += '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y(s) + '" y2="' + y(s) + '" stroke="#eceef4"/><text x="' + (pad - 6) + '" y="' + (y(s) + 4) + '" font-size="11" text-anchor="end" fill="#6b7491">' + s / 60 + '分</text>'; });
    list.forEach((inc, i) => {
      const x = pad + i * bw + bw * .15, w = bw * .7;
      const ems = (inc.emsEta - inc.createdAt) / 1000;
      const v = inc.outcome.firstArrival ? (inc.outcome.firstArrival - inc.createdAt) / 1000 : null;
      g += '<rect x="' + x + '" y="' + y(ems) + '" width="' + w + '" height="' + (H - pad - y(ems)) + '" fill="#cddaf6" rx="2"><title>' + inc.id + ' 救護車 ' + RH.fmtDur(ems * 1000) + '</title></rect>';
      if (v != null) g += '<circle cx="' + (x + w / 2) + '" cy="' + y(v) + '" r="4.5" fill="' + (v < ems ? '#d7263d' : '#9aa1b5') + '"><title>第一位志工 ' + RH.fmtDur(v * 1000) + '</title></circle>';
    });
    g += '<text x="' + pad + '" y="' + (H - 10) + '" font-size="11" fill="#6b7491">← 較早案件　　　　每一欄＝一件案件（藍柱＝救護車抵達時間；紅點＝第一位志工比救護車早到；灰點＝晚到）　　　　較新案件 →</text></svg>';
    return g;
  }
  function hourCoverageChart() {
    const W = 760, H = 220, pad = 36;
    const base = RH.twParts(RH.simNow(S));
    const dayStart = (dow) => { const diff = (dow - base.dow + 7) % 7; return Date.UTC(base.y, base.mo - 1, base.d) - 8 * RH.HOUR + diff * RH.DAY; };
    const series = [[3, '#d7263d', '週三'], [0, '#2d6cdf', '週日']].map(([dow, c, name]) => {
      const pts = []; for (let h = 0; h < 24; h++) pts.push(coverageAt(S, dayStart(dow) + h * RH.HOUR + 30 * RH.MIN, S.settings.coverageRadius || 300).rate);
      return { c, name, pts };
    });
    const x = h => pad + h * (W - pad * 2) / 23, y = r => H - pad - r * (H - pad * 2);
    let g = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto">';
    [0, .25, .5, .75, 1].forEach(r => { g += '<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y(r) + '" y2="' + y(r) + '" stroke="#eceef4"/><text x="' + (pad - 6) + '" y="' + (y(r) + 4) + '" font-size="11" text-anchor="end" fill="#6b7491">' + r * 100 + '%</text>'; });
    for (let h = 0; h < 24; h += 3) g += '<text x="' + x(h) + '" y="' + (H - 14) + '" font-size="11" text-anchor="middle" fill="#6b7491">' + h + ':00</text>';
    series.forEach(s => { g += '<polyline fill="none" stroke="' + s.c + '" stroke-width="2.5" points="' + s.pts.map((r, h) => x(h) + ',' + y(r)).join(' ') + '"/>'; g += '<text x="' + (W - pad + 4) + '" y="' + (y(s.pts[23]) + 4) + '" font-size="12" fill="' + s.c + '" font-weight="700">' + s.name + '</text>'; });
    return g + '</svg>';
  }
  // 貪婪法：找出新增一台 24 小時 AED 時，覆蓋率提升最多的位置（以深夜 03:00 計）
  function suggestAed(t, radius) {
    const base = coverageAt(S, t, radius);
    let best = null;
    for (let x = 100; x < RHUI.MAP_W; x += 100) for (let y = 100; y < RHUI.MAP_H; y += 100) {
      let gain = 0; base.cells.forEach(c => { if (!c.ok && RH.dist(c, { x, y }) <= radius) gain++; });
      if (!best || gain > best.gain) best = { x, y, gain };
    }
    return { base, best, newRate: (base.cells.filter(c => c.ok).length + best.gain) / base.cells.length };
  }

  /* ---------------- 畫面 ---------------- */
  const V = {};
  V.dashboard = function () {
    const k = RH.kpis(S), now = RH.simNow(S);
    const closed = S.incidents.filter(i => i.status === 'closed' && i.outcome).slice(0, 30).reverse();
    const expiring = S.volunteers.filter(v => v.status === 'active' && RH.certState(v, now, S.settings).cls !== 'good');
    const aedIssue = S.aeds.filter(a => { const av = RH.aedAvailability(a, now); return (!av.ok && av.reason !== '非開放時間') || a.needsRestock; });
    const live = S.incidents.filter(i => i.status === 'dispatching' || i.status === 'active');
    const night = coverageAt(S, nextAt(3, 0), 300), day = coverageAt(S, nextAt(14, 0), 300);
    main.innerHTML = '<div class="row"><h2 style="margin:0">成效儀表板</h2><span class="muted small right">統計近 60 天已結案案件（含模擬歷史資料）・模擬時間 ' + RH.fmtDateTime(now) + '</span></div>' +
      (live.length ? '<div class="card" style="margin-top:12px;border-left:5px solid var(--red)"><b>進行中案件 ' + live.length + ' 件</b>：' + live.map(i => esc(i.address)).join('、') + '　<a href="dispatch.html" target="_blank">開啟派遣台 ›</a></div>' : '') +
      '<div class="kpis" style="margin-top:12px">' +
      kpi(k.cases, '已結案案件') + kpi(pct(k.acceptRate), '志工召喚接受率') + kpi(pct(k.volunteerFirstRate), '志工比救護車早到的案件比例') +
      kpi(RH.fmtDur(k.avgLeadSec * 1000), '早到案件平均提前時間') + kpi(pct(k.aedFirstRate), 'AED 比救護車先到的比例') + kpi(RH.fmtDur(k.avgEmsSec * 1000), '救護車平均抵達時間') + '</div>' +
      '<div class="card" style="margin-top:16px"><h3>每件案件：第一位志工 vs. 救護車抵達時間</h3>' + arrivalChart(closed) + '</div>' +
      '<div class="grid2" style="margin-top:16px">' +
      '<div class="card"><h3>待處理事項</h3>' +
      todo(S.volunteers.filter(v => v.status === 'pending' || v.certPendingReview).length, '件志工資格／複訓證書待審核', 'volunteers') +
      todo(expiring.length, '位志工證照已過期或 30 天內到期', 'volunteers') +
      todo(aedIssue.length, '台 AED 異常、過期或需補充耗材', 'aeds') +
      todo(S.careTasks.filter(c => c.status === 'open').length, '件志工關懷待聯繫', 'care') + '</div>' +
      '<div class="card"><h3>AED 300 公尺覆蓋率</h3><div class="statusbig"><div><span class="tiny muted">白天 14:00</span><b>' + pct(day.rate) + '</b><span class="tiny muted">' + day.availCount + ' 台可用</span></div><div><span class="tiny muted">深夜 03:00</span><b style="color:var(--red)">' + pct(night.rate) + '</b><span class="tiny muted">' + night.availCount + ' 台可用</span></div></div>' +
      '<p class="small muted">深夜多數場所關門，AED 無法取用。<a href="#/coverage">查看缺口分析與建議設置點 ›</a></p></div></div>';
  };
  function nextAt(h, m) { const now = RH.simNow(S), p = RH.twParts(now); let t = Date.UTC(p.y, p.mo - 1, p.d, h, m) - 8 * RH.HOUR; if (t < now) t += RH.DAY; return t; }
  function kpi(v, l) { return '<div class="kpi"><div class="v">' + v + '</div><div class="l">' + l + '</div></div>'; }
  function todo(n, text, link) { return '<a class="vrow" href="#/' + link + '" style="color:inherit"><span class="pill ' + (n ? 'bad' : 'good') + '">' + n + '</span><span class="grow">' + text + '</span>›</a>'; }

  V.incidents = function () {
    main.innerHTML = '<h2>案件紀錄</h2><div class="card"><table class="t"><tr><th>案件編號</th><th>時間</th><th>地點</th><th>狀態</th><th>召喚／接受</th><th>第一位志工</th><th>AED 送達</th><th>救護車</th><th></th></tr>' +
      S.incidents.map(i => { const o = i.outcome || RH.summarize(S, i);
        const rel = t => t ? RH.fmtDur(t - i.createdAt) : '—';
        return '<tr><td class="mono">' + i.id + (i.simulated ? '<div class="tiny muted">模擬歷史</div>' : '') + '</td><td>' + RH.fmtDateTime(i.createdAt) + '</td><td>' + esc(i.address) + '<div class="tiny muted">' + i.placeType + '</div></td><td><span class="pill ' + (i.status === 'closed' ? '' : 'bad') + '">' + STATUS_NAME[i.status] + '</span></td><td>' + o.invited + '／' + o.accepted + '</td><td' + (o.volunteerBeforeEms ? ' style="color:var(--red);font-weight:700"' : '') + '>' + rel(o.firstArrival) + '</td><td>' + rel(o.aedArrival) + '</td><td>' + rel(i.emsEta) + '</td><td><button class="btn sm" data-inc="' + i.id + '">詳細</button></td></tr>'; }).join('') + '</table></div>';
  };
  function incidentModal(id) {
    const inc = S.incidents.find(i => i.id === id), vname = v => (S.volunteers.find(x => x.id === v) || {}).name;
    modal('<div class="row"><h3 style="margin:0">' + inc.id + '</h3><button class="btn sm right" data-close>關閉</button></div><div class="small muted">' + esc(inc.address) + '・' + RH.fmtDateTime(inc.createdAt) + '</div>' +
      '<div style="height:260px;margin:10px 0">' + mapSVG(S, { incident: inc, t: inc.closedAt || RH.simNow(S), volunteers: false }) + '</div>' +
      '<table class="t"><tr><th>志工</th><th>距離</th><th>回應</th><th>角色</th><th>抵達</th></tr>' + inc.invites.map(iv => '<tr><td>' + esc(vname(iv.vid)) + '</td><td>' + Math.round(iv.dist) + ' m</td><td>' + ({ accepted: '接受', declined: '婉拒', timeout: '逾時' }[iv.response] || '—') + '</td><td>' + (iv.role ? '<span class="pill role-' + iv.role + '">' + ROLE_NAME[iv.role] + '</span>' : '') + '</td><td>' + (iv.arriveAt ? RH.fmtDur(iv.arriveAt - inc.createdAt) : '—') + '</td></tr>').join('') + '</table>' +
      '<h4 style="margin-top:12px">時間軸</h4><ul class="timeline">' + inc.log.slice().sort((a, b) => a.t - b.t).map(l => '<li class="' + l.kind + '"><span class="tm">' + RH.fmtTime(l.t, true) + '</span>' + esc(l.text) + '</li>').join('') + '</ul>');
  }

  V.volunteers = function () {
    const now = RH.simNow(S);
    const pend = S.volunteers.filter(v => v.status === 'pending' || v.certPendingReview);
    main.innerHTML = '<h2>志工管理</h2>' +
      (pend.length ? '<div class="card" style="margin-bottom:16px;border-left:5px solid var(--amber)"><h3>待審核</h3>' + pend.map(v => '<div class="vrow"><div class="grow"><b>' + esc(v.name) + '</b>　' + (v.status === 'pending' ? '新申請' : '複訓證書更新') + '<div class="tiny muted">' + esc(v.cert) + '・有效至 ' + v.certExpiry + (v.certFile ? '・附件 ' + esc(v.certFile) : '') + '</div></div><button class="btn sm green" data-approve="' + v.id + '">核准</button><button class="btn sm" data-reject="' + v.id + '">退件</button></div>').join('') + '</div>' : '') +
      '<div class="card"><div class="row"><span class="small muted">共 ' + S.volunteers.length + ' 位志工；上線 ' + S.volunteers.filter(v => v.onDuty).length + ' 位；此刻可召喚 ' + S.volunteers.filter(v => RH.eligibility(S, v, now).ok).length + ' 位</span><button class="btn sm right" id="remind">寄送複訓提醒給即將到期者</button></div>' +
      '<table class="t" style="margin-top:8px"><tr><th>編號</th><th>姓名</th><th>身分</th><th>證照</th><th>有效期限</th><th>狀態</th><th>可否召喚</th><th>出勤</th><th></th></tr>' +
      S.volunteers.map(v => { const cs = RH.certState(v, now, S.settings), el = RH.eligibility(S, v, now);
        return '<tr><td class="mono">' + v.id + '</td><td>' + esc(v.name) + (v.id === S.demoVolunteer ? ' <span class="tiny muted">（展示帳號）</span>' : '') + '</td><td>' + v.type + '</td><td>' + esc(v.cert) + '</td><td>' + v.certExpiry + ' <span class="pill ' + cs.cls + '">' + cs.label + '</span></td><td>' + ({ active: '啟用', pending: '待審核', suspended: '暫停' }[v.status]) + '</td><td><span class="pill ' + (el.ok ? 'good' : '') + '">' + el.reason + '</span></td><td>' + (v.missions || 0) + '</td><td>' + (v.status === 'active' ? '<button class="btn sm" data-suspend="' + v.id + '">暫停</button>' : v.status === 'suspended' ? '<button class="btn sm" data-approve="' + v.id + '">恢復</button>' : '') + '</td></tr>'; }).join('') + '</table></div>';
  };

  V.aeds = function () {
    const now = RH.simNow(S);
    main.innerHTML = '<h2>AED 管理</h2><p class="small muted">資料欄位參考衛福部公共場所 AED 資料庫與各縣市開放資料（場所、放置地點、經緯度、週一至週日開放時間）。系統依「此刻開放時間＋耗材效期＋回報狀態」判斷可否派志工去取。</p>' +
      '<div class="card"><table class="t"><tr><th>編號</th><th>場所／放置地點</th><th>開放時間</th><th>電極貼片</th><th>電池</th><th>上次檢查</th><th>此刻</th><th>處理</th></tr>' +
      S.aeds.map(a => { const av = RH.aedAvailability(a, now), padOk = RH.dateFromStr(a.padExpiry) > now;
        return '<tr><td class="mono">' + a.id + '</td><td><b>' + esc(a.name) + '</b><div class="tiny muted">' + esc(a.place) + '・' + a.kind + '</div>' + (a.lastIssue ? '<div class="tiny" style="color:var(--amber)">志工回報：' + esc(a.lastIssue.reason) + '（' + RH.fmtDateTime(a.lastIssue.t) + '）</div>' : '') + (a.needsRestock ? '<div class="tiny" style="color:var(--red)">剛使用過，需補充貼片並檢查</div>' : '') + '</td><td class="small">' + RH.hoursText(a.hours) + '</td><td><span class="pill ' + (padOk ? 'good' : 'bad') + '">' + a.padExpiry + '</span></td><td>' + a.batteryExpiry + '</td><td>' + a.lastCheck + '</td><td><span class="pill ' + (av.ok ? 'good' : av.reason === '非開放時間' ? '' : 'warn') + '">' + av.reason + '</span></td><td>' +
          (a.status !== 'normal' || a.needsRestock || !padOk ? '<button class="btn sm green" data-fix="' + a.id + '">已檢修・恢復可用</button>' : '<button class="btn sm" data-maint="' + a.id + '">設為維修中</button>') + '</td></tr>'; }).join('') + '</table></div>';
  };

  V.coverage = function () {
    const p = RH.twParts(RH.simNow(S));
    const st = V.coverage.state || (V.coverage.state = { dow: 3, h: 3, r: 300 });
    const t = Date.UTC(p.y, p.mo - 1, p.d) - 8 * RH.HOUR + ((st.dow - p.dow + 7) % 7) * RH.DAY + st.h * RH.HOUR + 30 * RH.MIN;
    const sg = suggestAed(t, st.r);
    main.innerHTML = '<h2>AED 覆蓋缺口分析</h2><p class="small muted">「覆蓋」＝街道路徑距離 ' + st.r + ' 公尺內有一台「此刻可取用」的 AED（志工快走約 2.5 分鐘可取到）。綠色格＝已覆蓋，紅色格＝缺口。資料可作為新增 24 小時戶外 AED 箱的選址依據。</p>' +
      '<div class="card row wrap"><label class="f" style="margin:0">星期</label><select id="cv_dow" style="width:90px">' + [1, 2, 3, 4, 5, 6, 0].map(d => '<option value="' + d + '"' + (d === st.dow ? ' selected' : '') + '>週' + RH.WEEK[d] + '</option>').join('') + '</select>' +
      '<label class="f" style="margin:0">時段</label><input type="range" id="cv_h" min="0" max="23" value="' + st.h + '" style="width:220px"><b>' + st.h + ':30</b>' +
      '<label class="f" style="margin:0 0 0 12px">半徑</label><select id="cv_r" style="width:100px">' + [200, 300, 400, 500].map(r => '<option' + (r === st.r ? ' selected' : '') + '>' + r + '</option>').join('') + '</select>' +
      '<span class="right"><b style="font-size:22px">' + pct(sg.base.rate) + '</b> <span class="muted small">覆蓋率・可用 ' + sg.base.availCount + '/' + S.aeds.length + ' 台</span></span></div>' +
      '<div class="grid2" style="margin-top:12px;grid-template-columns:3fr 2fr"><div class="card" style="padding:8px;height:430px" id="cvmap"></div>' +
      '<div class="stack"><div class="card"><h3>建議新增設置點</h3><p class="small">若在 <b>(' + sg.best.x + ', ' + sg.best.y + ')</b> 附近新增一台 24 小時戶外 AED 箱，此時段覆蓋率可由 <b>' + pct(sg.base.rate) + '</b> 提升到 <b style="color:var(--green)">' + pct(sg.newRate) + '</b>（多覆蓋 ' + sg.best.gain + ' 個 100m 街廓）。</p><p class="tiny muted">演算法：逐一試算每個街口新增 AED 後的覆蓋增量，取最大者（貪婪法）。</p></div>' +
      '<div class="card"><h3>全天覆蓋率（週三 vs 週日）</h3>' + hourCoverageChart() + '<p class="tiny muted">半徑 300 公尺。夜間與假日覆蓋率下降，原因是學校、機關、診所的 AED 隨場所關門而無法取用。</p></div></div></div>';
    const m = document.getElementById('cvmap'); m.innerHTML = mapSVG(S, { t, coverage: st.r, volunteers: false, aedLabels: true });
    m.querySelector('svg').insertAdjacentHTML('beforeend', '<g transform="translate(' + sg.best.x + ',' + sg.best.y + ')"><circle r="46" fill="none" stroke="#16213e" stroke-width="8" stroke-dasharray="14 8"/><text y="-60" text-anchor="middle" font-size="30" font-weight="800" fill="#16213e">建議設置</text></g>');
  };

  V.care = function () {
    const vname = v => (S.volunteers.find(x => x.id === v) || {}).name;
    main.innerHTML = '<h2>志工關懷</h2><p class="small muted">目睹急救可能造成心理壓力。志工回報身心狀況 ≤ 2 分，或主動勾選需要關懷時，系統自動建立關懷任務（BR-11），由專人於 24 小時內聯繫。</p>' +
      '<div class="card"><table class="t"><tr><th>編號</th><th>志工</th><th>案件</th><th>建立時間</th><th>說明</th><th>狀態</th><th></th></tr>' +
      (S.careTasks.length ? S.careTasks.map(c => '<tr><td>' + c.id + '</td><td>' + esc(vname(c.vid)) + '</td><td class="mono">' + c.incId + '</td><td>' + RH.fmtDateTime(c.t) + '</td><td>' + esc(c.note) + '</td><td><span class="pill ' + (c.status === 'open' ? 'bad' : 'good') + '">' + (c.status === 'open' ? '待聯繫' : '已聯繫') + '</span></td><td>' + (c.status === 'open' ? '<button class="btn sm green" data-care="' + c.id + '">標記已聯繫</button>' : '') + '</td></tr>').join('') : '<tr><td colspan="7" class="muted center">目前沒有關懷任務。可在志工 App 完成任務後，回報身心狀況 1～2 分來產生。</td></tr>') + '</table></div>' +
      '<div class="card" style="margin-top:16px"><h3>任務回報</h3><table class="t"><tr><th>回報</th><th>志工</th><th>案件</th><th>角色</th><th>CPR</th><th>AED／電擊</th><th>身心</th><th>備註</th></tr>' +
      (S.reports.length ? S.reports.map(r => '<tr><td>' + r.id + '</td><td>' + esc(vname(r.vid)) + '</td><td class="mono">' + r.incId + '</td><td><span class="pill role-' + r.role + '">' + ROLE_NAME[r.role] + '</span></td><td>' + (r.didCPR ? '✓' : '') + '</td><td>' + (r.usedAED ? '✓／' + r.shocks + ' 次' : '') + '</td><td>' + r.wellbeing + '/5</td><td>' + esc(r.note || '') + '</td></tr>').join('') : '<tr><td colspan="8" class="muted center">尚無回報</td></tr>') + '</table></div>';
  };

  V.settings = function () {
    const s = S.settings;
    const f = (k, label, unit, br) => '<tr><td>' + label + '<div class="tiny muted">' + br + '</div></td><td style="width:160px"><input type="number" step="any" data-set="' + k + '" value="' + s[k] + '"></td><td class="small muted">' + unit + '</td></tr>';
    main.innerHTML = '<h2>派遣參數</h2><p class="small muted">參數皆為規劃假設（計畫書以 ★ 標示），試辦後依實際資料調整。修改後只影響之後建立的案件。</p><div class="card"><table class="t">' +
      f('radius1', '第一圈召喚半徑', '公尺（街道路徑距離）', 'BR-02') + f('radius2', '擴大後召喚半徑', '公尺', 'BR-02') + f('expandAfterSec', '幾秒內接受人數不足就擴大', '秒', 'BR-02') + f('minAccept', '目標接受人數', '人', 'BR-02') +
      f('maxInvite', '每案最多召喚', '人', 'BR-03') + f('acceptWindowSec', '志工回應期限', '秒', 'BR-04') + f('maxCPR', 'CPR 施救名額', '人', 'BR-05') + f('lonerDetourSec', '第一位志工順路取 AED 可接受延遲', '秒', 'BR-06') +
      f('walkSpeed', '志工移動速度', '公尺／秒', '模擬假設') + f('emsSpeed', '救護車市區平均速度', '公尺／秒', '模擬假設') + f('certWarnDays', '證照到期提醒', '天前', 'BR-08') +
      '</table><button class="btn primary" style="margin-top:12px" id="saveSet">儲存參數</button></div>';
  };

  V.audit = function () {
    main.innerHTML = '<h2>稽核紀錄</h2><p class="small muted">所有派遣、資格審核、AED 狀態變更與參數修改都會留下紀錄（不可刪除），作為個資存取與責任追溯的依據。</p><div class="card"><table class="t"><tr><th>時間</th><th>操作者</th><th>動作</th><th>對象</th></tr>' +
      (S.audit.length ? S.audit.map(a => '<tr><td>' + RH.fmtDateTime(a.t) + '</td><td>' + esc(a.who) + '</td><td>' + esc(a.action) + '</td><td class="mono">' + esc(a.target) + '</td></tr>').join('') : '<tr><td colspan="4" class="muted center">尚無紀錄</td></tr>') + '</table></div>';
  };

  /* ---------------- 事件 ---------------- */
  function mutate(fn, msg) { S = RH.load(); fn(S); RH.save(S); if (msg) toast(msg, 'good'); render(); }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.inc) incidentModal(d.inc);
    else if (d.approve) mutate(s => { const v = s.volunteers.find(x => x.id === d.approve); v.status = 'active'; v.certPendingReview = false; RH.audit(s, WHO, '核准志工資格', v.id); }, '已核准');
    else if (d.reject) mutate(s => { const v = s.volunteers.find(x => x.id === d.reject); if (v.status === 'pending') v.status = 'suspended'; v.certPendingReview = false; RH.audit(s, WHO, '退件', v.id); }, '已退件並通知補件');
    else if (d.suspend) mutate(s => { const v = s.volunteers.find(x => x.id === d.suspend); v.status = 'suspended'; RH.audit(s, WHO, '暫停志工', v.id); }, '已暫停');
    else if (d.fix) mutate(s => { const a = s.aeds.find(x => x.id === d.fix); a.status = 'normal'; a.needsRestock = false; a.lastIssue = null; if (RH.dateFromStr(a.padExpiry) <= RH.simNow(s)) a.padExpiry = '2028-12-31'; a.lastCheck = RH.fmtDate(RH.simNow(s)).replace(/\//g, '-'); RH.audit(s, WHO, 'AED 檢修完成', a.id); }, '已恢復可用');
    else if (d.maint) mutate(s => { const a = s.aeds.find(x => x.id === d.maint); a.status = 'maintenance'; RH.audit(s, WHO, 'AED 設為維修中', a.id); }, '已設為維修中，派遣時會自動排除');
    else if (d.care) mutate(s => { const c = s.careTasks.find(x => x.id === d.care); c.status = 'done'; RH.audit(s, WHO, '完成志工關懷聯繫', c.vid); }, '已標記');
    else if (b.id === 'remind') mutate(s => { const now = RH.simNow(s); s.volunteers.filter(v => RH.certState(v, now, s.settings).cls === 'warn').forEach(v => RH.notify(s, v.id, now, '您的證照將於 ' + v.certExpiry + ' 到期，請安排複訓', 'info')); RH.audit(s, WHO, '寄送複訓提醒', '即將到期志工'); }, '已寄送複訓提醒');
    else if (b.id === 'saveSet') mutate(s => { document.querySelectorAll('[data-set]').forEach(i => { s.settings[i.dataset.set] = Number(i.value); }); RH.audit(s, WHO, '修改派遣參數', 'settings'); }, '參數已儲存');
  });
  document.addEventListener('change', e => {
    const st = V.coverage.state;
    if (e.target.id === 'cv_dow') { st.dow = Number(e.target.value); render(); }
    if (e.target.id === 'cv_r') { st.r = Number(e.target.value); render(); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'cv_h') { V.coverage.state.h = Number(e.target.value); render(); } });

  function render() { S = RHUI.sync(); side(); const r = route(); (V[r[0]] || V.dashboard)(r[1]); }
  window.addEventListener('hashchange', render);
  window.addEventListener('storage', () => { if (route()[0] === 'dashboard' || route()[0] === 'incidents') render(); else side(); });
  RHUI.demoBar(() => S, () => render(), '<a class="btn" href="dispatch.html" target="_blank">開派遣台</a>');
  render();
})();
