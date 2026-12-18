/* 接力心 RelayHeart 自動化測試 */
(function () {
  'use strict';
  const results = [];
  function T(id, type, rule, name, fn) {
    const checks = []; let error = null;
    const expect = (cond, msg) => checks.push({ ok: !!cond, msg });
    try { fn(expect); } catch (e) { error = e; }
    const ok = !error && checks.length > 0 && checks.every(c => c.ok);
    results.push({ id, type, rule, name, checks, ok, error });
  }
  const CL = { unresponsive: true, abnormalBreathing: true, sceneSafe: true };
  const TW = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h, mi || 0) - 8 * RH.HOUR; // 台灣時間
  function fresh() { const s = RH.seed(); s.incidents = []; s.notifications = []; return s; }
  function only(s, vols) { // 只保留指定志工（其餘離線），方便控制情境
    s.volunteers.forEach(v => { v.onDuty = false; });
    vols.forEach(o => { const v = s.volunteers.find(x => x.id === o.id); Object.assign(v, { onDuty: true, status: 'active', certExpiry: '2028-01-01', restUntil: null }, o); });
    return s;
  }
  const T0 = RH.DEMO_START; // 2026/12/18（五）19:40

  /* ---------- 單元測試：規則 ---------- */
  T('TC-01', '單元', 'BR-01', '三項啟動條件皆確認才可召喚志工', ex => {
    ex(RH.canDispatch(CL), '三項皆勾選 → 可啟動');
    ex(!RH.canDispatch({ unresponsive: true, abnormalBreathing: true, sceneSafe: false }), '現場不安全 → 不可啟動');
    ex(!RH.canDispatch({ unresponsive: false, abnormalBreathing: true, sceneSafe: true }), '仍有意識 → 不可啟動');
    let threw = false; try { RH.createIncident(fresh(), { t: T0, x: 0, y: 0, checklist: { unresponsive: true } }); } catch (e) { threw = true; }
    ex(threw, '條件不足時建立案件會被拒絕');
  });
  T('TC-02', '單元', 'BR-07', 'AED 依開放時間判斷（平日場所）', ex => {
    const school = { week: [null, [450, 1020], [450, 1020], [450, 1020], [450, 1020], [450, 1020], null] };
    ex(!RH.isOpenAt(school, TW(2026, 12, 18, 19, 40)), '週五 19:40 學校已關門');
    ex(RH.isOpenAt(school, TW(2026, 12, 16, 10, 0)), '週三 10:00 開放');
    ex(!RH.isOpenAt(school, TW(2026, 12, 19, 10, 0)), '週六 10:00 不開放');
    ex(RH.isOpenAt(school, TW(2026, 12, 16, 7, 30)) && !RH.isOpenAt(school, TW(2026, 12, 16, 17, 0)), '邊界：07:30 開、17:00 關');
  });
  T('TC-03', '單元', 'BR-07', 'AED 跨夜營業時間', ex => {
    const bar = { week: [null, null, null, null, null, [1200, 1560], null] }; // 週五 20:00～隔天 02:00
    ex(RH.isOpenAt(bar, TW(2026, 12, 18, 23, 0)), '週五 23:00 開放');
    ex(RH.isOpenAt(bar, TW(2026, 12, 19, 1, 0)), '週六 01:00（前一天延續）開放');
    ex(!RH.isOpenAt(bar, TW(2026, 12, 19, 3, 0)), '週六 03:00 關閉');
  });
  T('TC-04', '單元', 'BR-07', 'AED 耗材效期與狀態', ex => {
    const base = { hours: { always: true }, status: 'normal', padExpiry: '2028-01-01', batteryExpiry: '2028-01-01' };
    ex(RH.aedAvailability(base, T0).ok, '正常 → 可用');
    ex(RH.aedAvailability(Object.assign({}, base, { padExpiry: '2026-11-30' }), T0).reason === '電極貼片過期', '貼片過期 → 不可用');
    ex(RH.aedAvailability(Object.assign({}, base, { batteryExpiry: '2026-12-18' }), T0).reason === '電池過期', '電池當天到期 → 不可用');
    ex(RH.aedAvailability(Object.assign({}, base, { status: 'maintenance' }), T0).reason === '維修中', '維修中 → 不可用');
    ex(RH.aedAvailability(Object.assign({}, base, { status: 'reported' }), T0).ok === false, '志工回報異常 → 不可用');
  });
  T('TC-05', '單元', 'BR-08', '證照效期與到期提醒', ex => {
    const s = RH.DEFAULT_SETTINGS;
    ex(RH.certState({ certExpiry: '2026-12-01' }, T0, s).ok === false, '已過期 → 不可召喚');
    ex(RH.certState({ certExpiry: '2027-01-05' }, T0, s).cls === 'warn', '30 天內到期 → 提醒');
    ex(RH.certState({ certExpiry: '2027-06-01' }, T0, s).cls === 'good', '效期充足 → 有效');
  });
  T('TC-06', '單元', 'BR-08', '志工可否被召喚（資格、上線、休息、任務中）', ex => {
    const s = fresh(), v = s.volunteers[0];
    Object.assign(v, { status: 'active', onDuty: true, certExpiry: '2028-01-01' });
    ex(RH.eligibility(s, v, T0).ok, '合格且上線 → 可召喚');
    ex(RH.eligibility(s, Object.assign({}, v, { onDuty: false }), T0).reason.indexOf('未上線') === 0, '離線 → 排除');
    ex(RH.eligibility(s, Object.assign({}, v, { status: 'pending' }), T0).reason === '資格審核中', '待審核 → 排除');
    ex(RH.eligibility(s, Object.assign({}, v, { restUntil: T0 + RH.HOUR }), T0).reason === '任務後休息中', '休息期間 → 排除');
    ex(RH.eligibility(s, Object.assign({}, v, { certExpiry: '2026-01-01' }), T0).reason === '證照已過期', '證照過期 → 排除');
  });
  T('TC-07', '單元', 'FR-03', '棋盤街道路徑與移動時間', ex => {
    const r = RH.buildRoute({ x: 0, y: 0 }, 0, [{ x: 300, y: 400, tag: 'arrive' }], 2);
    ex(RH.routeTagTime(r, 'arrive') === 350000, '700 公尺 ÷ 2 m/s = 350 秒');
    const mid = RH.posAt(r, 150000);
    ex(mid.x === 300 && mid.y === 0, '先走 x 方向再走 y 方向');
    const r2 = RH.buildRoute({ x: 0, y: 0 }, 0, [{ x: 100, y: 0, pauseSec: 30, tag: 'aedPicked' }, { x: 0, y: 0, tag: 'arrive' }], 2);
    ex(RH.routeTagTime(r2, 'aedPicked') === 80000 && RH.routeTagTime(r2, 'arrive') === 130000, '取 AED 停留 30 秒');
  });
  T('TC-08', '單元', '模擬假設', '救護車預估抵達時間', ex => {
    const s = fresh();
    const a = RH.emsEstimate(s, { x: 2300, y: 600, placeType: '公共場所' });
    ex(a.station.id === 'F1', '選擇距離最近的分隊');
    ex(Math.round(a.sec) === 90 + 400 / 4, '出勤準備 90 秒＋路程 400 m ÷ 4 m/s');
    const b = RH.emsEstimate(s, { x: 2300, y: 600, placeType: '住宅' });
    ex(Math.round(b.sec - a.sec) === 60, '住宅另加 60 秒（電梯、上樓）');
  });

  /* ---------- 整合測試：派遣流程 ---------- */
  T('TC-09', '整合', 'BR-02/BR-03', '只召喚範圍內合格志工，依距離排序', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }, { id: 'V002', x: 1100, y: 1400 }, { id: 'V003', x: 1100, y: 1700 }, { id: 'V004', x: 1000, y: 1000, certExpiry: '2026-01-01' }]);
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    const ids = inc.invites.map(i => i.vid);
    ex(ids.join() === 'V001,V002', '500 m 內兩位合格志工，近者在前（得到 ' + ids.join() + '）');
    ex(ids.indexOf('V003') < 0, '700 m 外不在第一圈');
    ex(ids.indexOf('V004') < 0, '證照過期者不召喚');
  });
  T('TC-10', '整合', 'BR-03', '每案召喚人數上限', ex => {
    const s = fresh(); s.settings.maxInvite = 3;
    s.volunteers.forEach((v, i) => Object.assign(v, { onDuty: true, status: 'active', certExpiry: '2028-01-01', x: 1100 + (i % 4) * 100, y: 1000 }));
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    ex(inc.invites.length === 3, '最多召喚 3 人（實際 ' + inc.invites.length + '）');
  });
  T('TC-11', '整合', 'BR-02', '60 秒內接受不足 3 人時擴大到 1 公里', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }, { id: 'V002', x: 1100, y: 1800 }]);
    s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    ex(inc.invites.length === 1, '第一圈只有 1 人');
    RH.advanceIncident(s, inc, T0 + 61000);
    ex(inc.radius === 1000 && inc.invites.length === 2, '61 秒後擴大並召喚 800 m 外的志工');
  });
  T('TC-12', '整合', 'BR-02', '接受人數足夠時不擴大', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }, { id: 'V005', x: 1100, y: 1100 }, { id: 'V006', x: 1000, y: 1000 }, { id: 'V002', x: 1100, y: 1800 }]);
    s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    ['V001', 'V005', 'V006'].forEach((id, k) => { inc.invites.find(i => i.vid === id).plan = null; RH.respond(s, inc, id, 'accepted', T0 + 10000 + k * 1000); });
    RH.advanceIncident(s, inc, T0 + 61000);
    ex(inc.radius === 500 && !inc.invites.some(i => i.vid === 'V002'), '已有 3 人接受，不再擴大');
  });
  T('TC-13', '整合', 'BR-04', '超過 90 秒回應視為逾時', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    const iv = RH.respond(s, inc, 'V001', 'accepted', T0 + 91000);
    ex(iv.response === 'timeout' && !iv.route, '逾時後按接受無效，不分派任務');
  });
  T('TC-14', '整合', 'BR-06', '第一位接受者順路取 AED（延遲 ≤ 90 秒）', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    const iv = RH.respond(s, inc, 'V001', 'accepted', T0 + 15000);
    ex(iv.role === 'AED' && iv.aedId === 'A13', '途經 100 m 處的 24h 便利商店 AED → 分派取 AED（得到 ' + iv.role + ' ' + iv.aedId + '）');
    ex(iv.aedPickedAt < iv.arriveAt, '先取 AED 再抵達現場');
  });
  T('TC-15', '整合', 'BR-06', '第一位接受者繞路太遠 → 先 CPR', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1500, y: 700 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1500, y: 700, checklist: CL, placeType: '住宅' });
    const iv = RH.respond(s, inc, 'V001', 'accepted', T0 + 15000);
    ex(iv.role === 'CPR', '人就在現場，取 AED 會延誤 > 90 秒 → CPR（得到 ' + iv.role + '）');
  });
  T('TC-16', '整合', 'BR-05', '角色名額：AED 1、CPR 2、引導 1，其餘釋放', ex => {
    const pos = [[1300, 1000], [1100, 1100], [1000, 1000], [1100, 900], [1200, 1100], [1000, 1100]];
    const ids = ['V001', 'V005', 'V006', 'V007', 'V008', 'V010'];
    const s = only(fresh(), ids.map((id, k) => ({ id, x: pos[k][0], y: pos[k][1] }))); s.demoVolunteer = 'none';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    ids.forEach((id, k) => { const iv = inc.invites.find(i => i.vid === id); iv.plan = null; RH.respond(s, inc, id, 'accepted', T0 + 10000 + k * 1000); });
    const c = r => inc.invites.filter(i => i.role === r).length;
    ex(c('AED') === 1 && c('CPR') === 2 && c('GUIDE') === 1 && c('RELEASED') === 2, 'AED=' + c('AED') + ' CPR=' + c('CPR') + ' GUIDE=' + c('GUIDE') + ' RELEASED=' + c('RELEASED'));
  });
  T('TC-17', '整合', 'BR-07', '深夜只派人去取 24 小時 AED', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 400, y: 300 }]); s.demoVolunteer = 'V001';
    const t = TW(2026, 12, 19, 3, 0);
    const inc = RH.createIncident(s, { t, x: 400, y: 500, checklist: CL });
    const iv = RH.respond(s, inc, 'V001', 'accepted', t + 10000);
    ex(iv.aedId !== 'A03', '凌晨 3 點文化國小 AED（順路、最近）已關門，不會被指派（得到 ' + iv.role + ' ' + iv.aedId + '）');
    const s2 = only(fresh(), [{ id: 'V001', x: 400, y: 300 }]); s2.demoVolunteer = 'V001';
    const t2 = TW(2026, 12, 16, 10, 0);
    const inc2 = RH.createIncident(s2, { t: t2, x: 400, y: 500, checklist: CL });
    const iv2 = RH.respond(s2, inc2, 'V001', 'accepted', t2 + 10000);
    ex(iv2.role === 'AED' && iv2.aedId === 'A03', '對照：同地點週三 10:00 → 派去取文化國小 AED（得到 ' + iv2.role + ' ' + iv2.aedId + '）');
  });
  T('TC-18', '整合', 'BR-06', 'AED 無法比救護車早 30 秒送達時不指派', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 2300, y: 300 }, { id: 'V005', x: 2300, y: 400 }]); s.demoVolunteer = 'none';
    const inc = RH.createIncident(s, { t: T0, x: 2300, y: 300, checklist: CL }); // 消防分隊旁
    ['V001', 'V005'].forEach((id, k) => { const iv = inc.invites.find(i => i.vid === id); iv.plan = null; RH.respond(s, inc, id, 'accepted', T0 + 10000 + k * 1000); });
    ex(!inc.invites.some(i => i.role === 'AED'), '救護車 1 分 55 秒就到 → 不派人取 AED');
  });
  T('TC-19', '整合', 'BR-09', '回報 AED 無法取用 → 標記異常並改派下一台', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    RH.respond(s, inc, 'V001', 'accepted', T0 + 15000);
    const iv = RH.reportAedUnavailable(s, inc, 'V001', T0 + 70000, '鐵門已拉下');
    ex(s.aeds.find(a => a.id === 'A13').status === 'reported', 'A13 標記為「回報異常」');
    ex(iv.aedId && iv.aedId !== 'A13' && iv.role === 'AED', '改派到另一台 AED（' + iv.aedId + '）');
    ex(RH.posAt(iv.route, T0 + 70000).x === 1200, '新路線從目前位置出發');
  });
  T('TC-20', '整合', 'BR-09', '沒有其他可及時送達的 AED → 改為 CPR', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    s.aeds.forEach(a => { if (a.id !== 'A13') a.status = 'maintenance'; });
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    RH.respond(s, inc, 'V001', 'accepted', T0 + 15000);
    const iv = RH.reportAedUnavailable(s, inc, 'V001', T0 + 70000);
    ex(iv.role === 'CPR' && iv.aedId === null, '角色改為 CPR');
  });
  T('TC-21', '整合', 'FR-09', '救護車到場 5 分鐘後結案並計算成效', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    RH.respond(s, inc, 'V001', 'accepted', T0 + 15000);
    RH.advanceIncident(s, inc, inc.emsEta + 4 * RH.MIN);
    ex(inc.status !== 'closed', '到場 4 分鐘仍未結案');
    RH.advanceIncident(s, inc, inc.emsEta + 5 * RH.MIN);
    ex(inc.status === 'closed' && inc.outcome.volunteerBeforeEms && inc.outcome.aedBeforeEms, '結案；志工與 AED 皆早於救護車');
    ex(s.aeds.find(a => a.id === 'A13').needsRestock, '使用過的 AED 標記需補充耗材（BR-10）');
  });
  T('TC-22', '整合', 'FR-08', '派遣員取消案件並通知志工', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, checklist: CL });
    RH.respond(s, inc, 'V001', 'accepted', T0 + 15000);
    RH.cancelIncident(s, inc, T0 + 40000, '病患恢復意識');
    ex(inc.status === 'cancelled' && inc.invites[0].doneAt, '案件取消、志工任務結束');
    ex(s.notifications[0].text.indexOf('取消') >= 0, '志工收到停止前往通知');
    ex(RH.eligibility(s, s.volunteers[0], T0 + 41000).ok, '志工立即恢復可召喚');
  });
  T('TC-23', '整合', 'NFR 隱私', '召喚通知不含詳細地址', ex => {
    const s = only(fresh(), [{ id: 'V001', x: 1300, y: 1000 }]); s.demoVolunteer = 'V001';
    const inc = RH.createIncident(s, { t: T0, x: 1100, y: 1000, address: '光明路 88 號 5 樓', checklist: CL });
    const n = s.notifications.find(x => x.kind === 'alert');
    ex(n && n.text.indexOf('光明路') < 0 && n.text.indexOf('公尺') > 0, '通知只說距離：「' + (n && n.text) + '」');
    void inc;
  });
  T('TC-24', '整合', 'BR-11', '任務回報觸發關懷與休息', ex => {
    const s = fresh();
    RH.submitReport(s, 'E1', 'V001', { wellbeing: 2, wantCare: false, restHours: 24, role: 'CPR' }, T0);
    ex(s.careTasks.length === 1, '身心 2 分 → 建立關懷任務');
    RH.submitReport(s, 'E2', 'V001', { wellbeing: 4, wantCare: true, restHours: 0, role: 'CPR' }, T0);
    ex(s.careTasks.length === 2, '主動申請 → 建立關懷任務');
    RH.submitReport(s, 'E3', 'V002', { wellbeing: 5, wantCare: false, restHours: 0, role: 'CPR' }, T0);
    ex(s.careTasks.length === 2, '狀況良好 → 不建立');
    const v = s.volunteers.find(x => x.id === 'V001'); Object.assign(v, { onDuty: true, certExpiry: '2028-01-01', restUntil: T0 + 24 * RH.HOUR });
    ex(RH.eligibility(s, v, T0 + RH.HOUR).reason === '任務後休息中', '休息期間不召喚');
  });
  T('TC-25', '整合', 'FR-12', 'AED 覆蓋率：深夜低於白天；模擬結果可重現', ex => {
    const s = fresh();
    const day = RHUI.coverageAt(s, TW(2026, 12, 16, 14, 0), 300).rate, night = RHUI.coverageAt(s, TW(2026, 12, 17, 3, 0), 300).rate;
    ex(night < day, '深夜 ' + Math.round(night * 100) + '% < 白天 ' + Math.round(day * 100) + '%');
    const a = RH.seed(), b = RH.seed();
    ex(JSON.stringify(a.incidents.map(i => i.outcome)) === JSON.stringify(b.incidents.map(i => i.outcome)), '同一種子產生相同的歷史案件結果');
    const k = RH.kpis(a);
    ex(k.cases === 30 && k.acceptRate > 0 && k.acceptRate < 1, 'KPI 計算：30 件、接受率介於 0～1');
  });

  /* ---------- 輸出 ---------- */
  const tb = document.getElementById('results');
  results.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td class="mono">' + r.id + '</td><td>' + r.type + '</td><td>' + r.rule + '</td><td>' + r.name + '<div class="detail">' + r.checks.map(c => (c.ok ? '✓ ' : '✗ ') + c.msg).join('<br>') + (r.error ? '<br>錯誤：' + r.error.message : '') + '</div></td><td>' + r.checks.length + '</td><td class="' + (r.ok ? 'pass' : 'fail') + '">' + (r.ok ? '通過' : '失敗') + '</td>';
    tb.appendChild(tr);
  });
  const pass = results.filter(r => r.ok).length, checks = results.reduce((a, r) => a + r.checks.length, 0);
  document.getElementById('summary').innerHTML = '<b style="font-size:20px">' + pass + ' / ' + results.length + ' 個測試案例通過</b>　<span class="muted">共 ' + checks + ' 項檢查・執行於 ' + new Date().toLocaleString('zh-TW') + '・' + navigator.userAgent.match(/(Chrome|Safari|Firefox)\/[\d.]+/)?.[0] + '</span>';
  document.body.dataset.result = pass + '/' + results.length;
  window.TEST_RESULTS = results;
})();
