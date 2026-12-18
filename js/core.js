/* =====================================================================
 * 接力心 RelayHeart — 核心資料模型、業務規則與派遣模擬引擎
 * ---------------------------------------------------------------------
 * 本檔案不碰 DOM，所有函式皆可在測試頁獨立呼叫（tests/index.html）。
 * 資料存在瀏覽器 localStorage，派遣台、志工 App、管理後台三個分頁共用同一份資料。
 * 地圖座標單位為公尺；示範區為棋盤式街道，因此路徑距離採曼哈頓距離 |dx|+|dy|。
 * 規則編號（BR-xx）對應計畫書第 3 章「業務規則」。
 * ===================================================================== */
(function (global) {
  'use strict';

  const KEY = 'relayheart.v1';
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const TZ = 8 * HOUR; // 台灣時間 UTC+8

  // 示範情境的起始時間：2026/12/18（五）19:40（學校、區公所已下班，用來展示 AED 可用性篩選）
  const DEMO_START = Date.UTC(2026, 11, 18, 11, 40, 0); // = 台灣 19:40

  /* ---------------- 預設參數（BR-01～BR-12，管理後台可調整） ---------------- */
  const DEFAULT_SETTINGS = {
    radius1: 500,          // BR-02 第一圈召喚半徑（公尺，路徑距離）
    radius2: 1000,         // BR-02 擴大後半徑
    expandAfterSec: 60,    // BR-02 召喚 60 秒內接受人數不足時擴大
    minAccept: 3,          // BR-02 目標接受人數
    maxInvite: 20,         // BR-03 每案最多召喚人數
    acceptWindowSec: 90,   // BR-04 志工回應期限
    walkSpeed: 2.0,        // 志工快走／小跑速度（公尺/秒）
    aedPickupSec: 30,      // 取下 AED 所需時間
    lonerDetourSec: 90,    // BR-06 第一位志工順路取 AED 可接受的延遲
    emsSpeed: 4.0,         // 救護車市區平均行駛速度（公尺/秒，約 14 km/h，含路口、尖峰與找路）
    emsPrepSec: 90,        // 救護車出勤準備（著裝、上車）
    emsAccessSec: 60,      // 救護人員抵達住宅後到病患身旁（停車、電梯、上樓）
    maxCPR: 2, maxAED: 1, maxGuide: 1, // BR-05 角色名額
    certWarnDays: 30       // BR-08 證照到期提醒
  };

  /* ---------------- 工具 ---------------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
  function twParts(t) {
    const d = new Date(t + TZ);
    return {
      y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(),
      dow: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(),
      minOfDay: d.getUTCHours() * 60 + d.getUTCMinutes()
    };
  }
  const pad = n => String(n).padStart(2, '0');
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  function fmtTime(t, sec) { const p = twParts(t); return pad(p.h) + ':' + pad(p.mi) + (sec ? ':' + pad(p.s) : ''); }
  function fmtDate(t) { const p = twParts(t); return p.y + '/' + pad(p.mo) + '/' + pad(p.d); }
  function fmtDateTime(t) { const p = twParts(t); return p.mo + '/' + p.d + '（' + WEEK[p.dow] + '）' + pad(p.h) + ':' + pad(p.mi); }
  function fmtDur(ms) {
    if (ms == null || isNaN(ms)) return '—';
    const neg = ms < 0; ms = Math.abs(Math.round(ms / 1000));
    const m = Math.floor(ms / 60), s = ms % 60;
    return (neg ? '−' : '') + m + ' 分 ' + pad(s) + ' 秒';
  }
  function dateFromStr(s) { // 'YYYY-MM-DD' → 台灣當日 00:00 的 ms
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d) - TZ;
  }

  /* ---------------- BR-07 AED 可用性 ---------------- */
  // hours: { always:true } 或 { week:[ [開,關]或null ×7（週日=0）] }，分鐘；關門可 >1440 表示跨夜
  function isOpenAt(hours, t) {
    if (!hours || hours.always) return true;
    const p = twParts(t);
    const today = hours.week[p.dow];
    if (today && p.minOfDay >= today[0] && p.minOfDay < today[1]) return true;
    const prev = hours.week[(p.dow + 6) % 7];
    if (prev && prev[1] > 1440 && p.minOfDay + 1440 < prev[1]) return true;
    return false;
  }
  function aedAvailability(aed, t) {
    if (aed.status === 'maintenance') return { ok: false, reason: '維修中' };
    if (aed.status === 'reported') return { ok: false, reason: '志工回報無法取用，待查' };
    if (dateFromStr(aed.padExpiry) <= t) return { ok: false, reason: '電極貼片過期' };
    if (dateFromStr(aed.batteryExpiry) <= t) return { ok: false, reason: '電池過期' };
    if (!isOpenAt(aed.hours, t)) return { ok: false, reason: '非開放時間' };
    return { ok: true, reason: '可用' };
  }
  function hoursText(hours) {
    if (!hours || hours.always) return '24 小時';
    const f = m => pad(Math.floor(m / 60) % 24 === 0 && m >= 1440 ? 24 : Math.floor(m / 60) % 24) + ':' + pad(m % 60);
    const groups = [];
    for (let i = 1; i <= 7; i++) {
      const d = i % 7, v = hours.week[d];
      const key = v ? f(v[0]) + '–' + f(v[1]) : '休';
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.days.push(d); else groups.push({ key, days: [d] });
    }
    return groups.map(g => {
      const a = WEEK[g.days[0]], b = WEEK[g.days[g.days.length - 1]];
      const k = g.key === '00:00–24:00' ? '24 小時' : g.key;
      if (g.days.length === 7) return '每日 ' + k;
      return (g.days.length > 1 ? '週' + a + '至' + b : '週' + a) + ' ' + k;
    }).join('；');
  }

  /* ---------------- BR-08 志工資格 ---------------- */
  function certState(v, t, s) {
    const exp = dateFromStr(v.certExpiry);
    if (exp <= t) return { ok: false, label: '證照已過期', cls: 'bad' };
    if (exp - t <= (s || DEFAULT_SETTINGS).certWarnDays * DAY) return { ok: true, label: '即將到期', cls: 'warn' };
    return { ok: true, label: '有效', cls: 'good' };
  }
  function volunteerBusy(state, vid, t) {
    return state.incidents.some(inc => inc.status !== 'closed' && inc.status !== 'cancelled' &&
      inc.invites.some(iv => iv.vid === vid && iv.response === 'accepted' && iv.role !== 'RELEASED' && !iv.doneAt));
  }
  function eligibility(state, v, t) {
    if (v.status === 'pending') return { ok: false, reason: '資格審核中' };
    if (v.status === 'suspended') return { ok: false, reason: '暫停服務' };
    if (!certState(v, t, state.settings).ok) return { ok: false, reason: '證照已過期' };
    if (!v.onDuty) return { ok: false, reason: '未上線（不分享位置）' };
    if (v.restUntil && v.restUntil > t) return { ok: false, reason: '任務後休息中' };
    if (volunteerBusy(state, v.id, t)) return { ok: false, reason: '執行其他任務中' };
    return { ok: true, reason: '可召喚' };
  }

  /* ---------------- 路徑（棋盤街道：先走 x 再走 y） ---------------- */
  function legPoints(a, b) { return (a.x === b.x || a.y === b.y) ? [b] : [{ x: b.x, y: a.y }, b]; }
  // 由起點、時間與一串目的地產生 [{t,x,y}]，pauseAt 為在某一點停留秒數
  function buildRoute(start, t0, stops, speed) {
    const pts = [{ t: t0, x: start.x, y: start.y }];
    let cur = { x: start.x, y: start.y }, t = t0;
    stops.forEach(st => {
      legPoints(cur, st).forEach(p => {
        t += dist(cur, p) / speed * 1000; cur = { x: p.x, y: p.y };
        pts.push({ t, x: cur.x, y: cur.y });
      });
      if (st.pauseSec) { t += st.pauseSec * 1000; pts.push({ t, x: cur.x, y: cur.y, tag: st.tag }); }
      else if (st.tag) pts[pts.length - 1].tag = st.tag;
    });
    return pts;
  }
  function posAt(route, t) {
    if (!route || !route.length) return null;
    if (t <= route[0].t) return { x: route[0].x, y: route[0].y };
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      if (t <= b.t) {
        const r = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
        return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r };
      }
    }
    const l = route[route.length - 1]; return { x: l.x, y: l.y };
  }
  function routeEnd(route) { return route[route.length - 1].t; }
  function routeTagTime(route, tag) { const p = route.find(r => r.tag === tag); return p ? p.t : null; }

  /* ---------------- EMS 預估 ---------------- */
  function emsEstimate(state, p) {
    const s = state.settings;
    let best = null;
    state.stations.forEach(st => {
      const sec = s.emsPrepSec + dist(st, p) / s.emsSpeed + (p.placeType === '住宅' ? s.emsAccessSec : 0);
      if (!best || sec < best.sec) best = { station: st, sec };
    });
    return best;
  }

  /* ---------------- BR-05/BR-06 角色分派 ---------------- */
  // 依「誰能最快把 AED 帶到現場」決定 AED 取送者，其餘依序為 CPR、門口引導，名額滿則釋放。
  function bestAedFor(state, from, patient, t, excludeIds) {
    const s = state.settings;
    let best = null;
    state.aeds.forEach(a => {
      if (excludeIds && excludeIds.indexOf(a.id) >= 0) return;
      if (!aedAvailability(a, t).ok) return;
      const sec = (dist(from, a) + dist(a, patient)) / s.walkSpeed + s.aedPickupSec;
      if (!best || sec < best.sec) best = { aed: a, sec };
    });
    return best;
  }
  function decideRole(state, inc, vol, t) {
    const s = state.settings;
    const taken = { CPR: 0, AED: 0, GUIDE: 0 };
    inc.invites.forEach(iv => { if (iv.response === 'accepted' && taken[iv.role] != null) taken[iv.role]++; });
    const direct = dist(vol, inc) / s.walkSpeed;
    if (t >= inc.emsEta) return { role: 'RELEASED', direct }; // 救護車已到場
    const bestA = bestAedFor(state, vol, inc, t, inc.failedAeds || []);
    const emsLeft = (inc.emsEta - t) / 1000;
    const aedUseful = bestA && bestA.sec < emsLeft - 30; // AED 必須比救護車早 30 秒以上到
    if (taken.AED < s.maxAED && aedUseful) {
      // 第一位接受者：只有在順路取 AED 增加的時間 ≤ lonerDetourSec 才去拿，否則先 CPR
      if (taken.CPR === 0 && bestA.sec - direct > s.lonerDetourSec) return { role: 'CPR', direct };
      return { role: 'AED', aed: bestA.aed, sec: bestA.sec, direct };
    }
    if (taken.CPR < s.maxCPR) return { role: 'CPR', direct };
    if (taken.GUIDE < s.maxGuide) return { role: 'GUIDE', direct };
    return { role: 'RELEASED', direct };
  }
  function routeForRole(state, inc, vol, t, d) {
    const s = state.settings;
    const entrance = inc.entrance || { x: inc.x, y: inc.y };
    if (d.role === 'AED') return buildRoute(vol, t, [
      { x: d.aed.x, y: d.aed.y, pauseSec: s.aedPickupSec, tag: 'aedPicked' },
      { x: inc.x, y: inc.y, tag: 'arrive' }], s.walkSpeed);
    if (d.role === 'GUIDE') return buildRoute(vol, t, [{ x: entrance.x, y: entrance.y, tag: 'arrive' }], s.walkSpeed);
    if (d.role === 'CPR') return buildRoute(vol, t, [{ x: inc.x, y: inc.y, tag: 'arrive' }], s.walkSpeed);
    return null;
  }

  /* ---------------- 事件（OHCA 案件）生命週期 ---------------- */
  function newIncidentId(state, t) {
    const p = twParts(t);
    const prefix = 'E' + p.y + pad(p.mo) + pad(p.d);
    const n = state.incidents.filter(i => i.id.indexOf(prefix) === 0).length + 1;
    return prefix + '-' + String(n).padStart(3, '0');
  }
  function log(inc, t, text, kind) { inc.log.push({ t, text, kind: kind || 'info' }); }

  // BR-01 啟動條件：派遣員確認「無意識、無正常呼吸、現場安全」才可召喚志工
  function canDispatch(checklist) {
    return !!(checklist && checklist.unresponsive && checklist.abnormalBreathing && checklist.sceneSafe);
  }

  function createIncident(state, p) {
    const t = p.t;
    if (!canDispatch(p.checklist)) throw new Error('未符合啟動條件：需確認無意識、無正常呼吸且現場安全');
    const ems = emsEstimate(state, p);
    const inc = {
      id: newIncidentId(state, t), createdAt: t, x: p.x, y: p.y,
      address: p.address || '示範區地點', addrDetail: p.addrDetail || '', placeType: p.placeType || '公共場所',
      entrance: p.entrance || null, checklist: p.checklist, callerNote: p.callerNote || '',
      status: 'dispatching', radius: state.settings.radius1, expandedAt: null,
      emsStation: ems.station.id, emsEta: t + ems.sec * 1000,
      invites: [], log: [], failedAeds: [], simulated: !!p.simulated, outcome: null
    };
    log(inc, t, '受理 119 報案，派遣員確認疑似 OHCA（無意識、無正常呼吸、現場安全）', 'call');
    log(inc, t, '派遣救護車（' + ems.station.name + '），預估 ' + fmtDur(ems.sec * 1000) + ' 抵達', 'ems');
    state.incidents.unshift(inc);
    inviteRound(state, inc, t, state.settings.radius1);
    return inc;
  }

  function inviteRound(state, inc, t, radius) {
    const s = state.settings;
    const already = new Set(inc.invites.map(i => i.vid));
    const cands = state.volunteers
      .filter(v => !already.has(v.id) && dist(v, inc) <= radius && eligibility(state, v, t).ok)
      .sort((a, b) => dist(a, inc) - dist(b, inc))
      .slice(0, Math.max(0, s.maxInvite - inc.invites.length));
    cands.forEach(v => {
      const iv = { vid: v.id, invitedAt: t, dist: dist(v, inc), response: null, respondedAt: null, role: null, aedId: null, route: null };
      if (v.id !== state.demoVolunteer || inc.simulated) simulateResponse(state, inc, iv);
      inc.invites.push(iv);
      if (v.id === state.demoVolunteer && !inc.simulated) notify(state, v.id, t, '緊急召喚：' + Math.round(iv.dist) + ' 公尺外疑似心跳停止，請在 ' + s.acceptWindowSec + ' 秒內回應', 'alert', inc.id);
    });
    log(inc, t, '召喚半徑 ' + radius + ' 公尺內合格志工 ' + cands.length + ' 人（排除證照過期、未上線、任務中）', 'dispatch');
    inc.radius = radius;
    return cands.length;
  }

  // 模擬其他志工的回應：以雜湊決定是否接受與反應時間，結果可重現
  function simulateResponse(state, inc, iv) {
    const h = hashStr(inc.id + '|' + iv.vid);
    const willAccept = (h % 100) < 45;
    const delay = 8000 + ((h >>> 8) % 45) * 1000; // 8～52 秒
    iv.plan = willAccept ? { response: 'accepted', at: iv.invitedAt + delay }
      : ((h >>> 16) % 3 === 0 ? { response: 'timeout', at: iv.invitedAt + state.settings.acceptWindowSec * 1000 }
        : { response: 'declined', at: iv.invitedAt + delay });
  }

  function respond(state, inc, vid, response, t) {
    const iv = inc.invites.find(i => i.vid === vid);
    if (!iv || iv.response) return null;
    if (t - iv.invitedAt > state.settings.acceptWindowSec * 1000) response = 'timeout';
    if (inc.status === 'closed' || inc.status === 'cancelled') response = 'timeout';
    const v = state.volunteers.find(x => x.id === vid);
    iv.response = response; iv.respondedAt = t;
    if (response !== 'accepted') { log(inc, t, v.name + (response === 'declined' ? ' 婉拒' : ' 未於時限內回應'), 'muted'); return iv; }
    const d = decideRole(state, inc, v, t);
    iv.role = d.role;
    if (d.role === 'RELEASED') {
      log(inc, t, v.name + ' 接受，但現場人力已足夠，系統致謝並釋放', 'muted');
      if (vid === state.demoVolunteer) notify(state, vid, t, '現場人力已足夠，感謝您的回應，本次無須前往', 'info', inc.id);
      return iv;
    }
    iv.aedId = d.aed ? d.aed.id : null;
    iv.route = routeForRole(state, inc, v, t, d);
    iv.arriveAt = routeTagTime(iv.route, 'arrive');
    iv.aedPickedAt = routeTagTime(iv.route, 'aedPicked');
    const roleText = { CPR: '直接前往現場施行 CPR', AED: '前往「' + (d.aed && d.aed.name) + '」取 AED 後送到現場', GUIDE: '到建築入口引導救護人員' }[d.role];
    log(inc, t, v.name + ' 接受（距離 ' + Math.round(iv.dist) + ' 公尺），分派：' + roleText + '，預估 ' + fmtDur(iv.arriveAt - t) + ' 抵達', 'accept');
    if (inc.status === 'dispatching') inc.status = 'active';
    if (vid === state.demoVolunteer) notify(state, vid, t, '已分派任務：' + roleText, 'task', inc.id);
    return iv;
  }

  // BR-09 志工回報 AED 無法取用：標記該 AED，改派下一台
  function reportAedUnavailable(state, inc, vid, t, reason) {
    const iv = inc.invites.find(i => i.vid === vid);
    if (!iv || iv.role !== 'AED') return null;
    const aed = state.aeds.find(a => a.id === iv.aedId);
    const here = posAt(iv.route, t);
    aed.status = 'reported'; aed.lastIssue = { t, by: vid, reason: reason || '現場無法取用' };
    inc.failedAeds.push(aed.id);
    log(inc, t, '志工回報「' + aed.name + '」無法取用（' + (reason || '現場無法取用') + '），已通報管理單位', 'warn');
    const next = bestAedFor(state, here, inc, t, inc.failedAeds);
    const emsLeft = (inc.emsEta - t) / 1000;
    if (next && next.sec < emsLeft - 30) {
      iv.aedId = next.aed.id;
      iv.route = iv.route.filter(p => p.t <= t).concat(buildRoute(here, t, [
        { x: next.aed.x, y: next.aed.y, pauseSec: state.settings.aedPickupSec, tag: 'aedPicked' },
        { x: inc.x, y: inc.y, tag: 'arrive' }], state.settings.walkSpeed).slice(1));
      log(inc, t, '改派前往「' + next.aed.name + '」取 AED', 'dispatch');
    } else {
      iv.role = 'CPR'; iv.aedId = null;
      iv.route = iv.route.filter(p => p.t <= t).concat(buildRoute(here, t, [{ x: inc.x, y: inc.y, tag: 'arrive' }], state.settings.walkSpeed).slice(1));
      log(inc, t, '附近無其他可在救護車前送達的 AED，改為直接前往現場 CPR', 'dispatch');
    }
    iv.arriveAt = routeTagTime(iv.route, 'arrive');
    iv.aedPickedAt = routeTagTime(iv.route, 'aedPicked');
    return iv;
  }

  // 依時間順序推進案件：模擬志工回應、擴大召喚、抵達、救護車到場與結案
  function advanceIncident(state, inc, now) {
    if (inc.status === 'closed' || inc.status === 'cancelled') return;
    const s = state.settings;
    for (let guard = 0; guard < 500; guard++) {
      const evs = [];
      inc.invites.forEach(iv => {
        if (!iv.response && iv.plan && iv.plan.at <= now) evs.push({ at: iv.plan.at, type: 'resp', iv });
        if (!iv.response && !iv.plan && iv.invitedAt + s.acceptWindowSec * 1000 <= now) evs.push({ at: iv.invitedAt + s.acceptWindowSec * 1000, type: 'timeout', iv });
      });
      const accepted = inc.invites.filter(i => i.response === 'accepted').length;
      const expandAt = inc.createdAt + s.expandAfterSec * 1000;
      if (!inc.expandedAt && inc.radius < s.radius2 && expandAt <= now) evs.push({ at: expandAt, type: 'expand' });
      const closeAt = inc.emsEta + 5 * MIN;
      if (closeAt <= now) evs.push({ at: closeAt, type: 'close' });
      if (!evs.length) break;
      evs.sort((a, b) => a.at - b.at);
      const e = evs[0];
      if (e.type === 'resp') respond(state, inc, e.iv.vid, e.iv.plan.response, e.at);
      else if (e.type === 'timeout') respond(state, inc, e.iv.vid, 'timeout', e.at);
      else if (e.type === 'expand') {
        inc.expandedAt = e.at;
        const acc = inc.invites.filter(i => i.response === 'accepted' && i.respondedAt <= e.at).length;
        if (acc < s.minAccept) { log(inc, e.at, s.expandAfterSec + ' 秒內接受人數 ' + acc + ' 人 < ' + s.minAccept + ' 人，擴大召喚範圍', 'warn'); inviteRound(state, inc, e.at, s.radius2); }
        else inc.radius = inc.radius; // 人數足夠，不擴大
      } else if (e.type === 'close') { closeIncident(state, inc, e.at); break; }
      void accepted;
    }
  }

  function summarize(state, inc) {
    const acc = inc.invites.filter(i => i.response === 'accepted' && i.role !== 'RELEASED' && i.arriveAt);
    const onScene = acc.filter(i => i.role === 'CPR' || i.role === 'AED');
    const first = onScene.length ? Math.min.apply(null, onScene.map(i => i.arriveAt)) : null;
    const aedIv = acc.find(i => i.role === 'AED');
    const aedAt = aedIv ? aedIv.arriveAt : null;
    return {
      invited: inc.invites.length,
      accepted: inc.invites.filter(i => i.response === 'accepted').length,
      firstArrival: first, aedArrival: aedAt, emsArrival: inc.emsEta,
      volunteerBeforeEms: !!(first && first < inc.emsEta),
      aedBeforeEms: !!(aedAt && aedAt < inc.emsEta),
      leadSec: first ? Math.round((inc.emsEta - first) / 1000) : null
    };
  }

  function closeIncident(state, inc, t) {
    inc.status = 'closed'; inc.closedAt = t;
    inc.outcome = summarize(state, inc);
    inc.invites.forEach(iv => { if (iv.response === 'accepted' && iv.role !== 'RELEASED' && !iv.doneAt) iv.doneAt = t; });
    log(inc, inc.emsEta, '救護人員抵達，志工交接病患', 'ems');
    log(inc, t, '案件結案：志工' + (inc.outcome.volunteerBeforeEms ? '比救護車早 ' + fmtDur(inc.outcome.leadSec * 1000) + ' 抵達' : '未早於救護車抵達') +
      (inc.outcome.aedBeforeEms ? '；AED 先於救護車送達' : ''), 'close');
    // BR-10 使用過的 AED 通知管理員補充耗材
    inc.invites.filter(iv => iv.role === 'AED' && iv.aedId).forEach(iv => {
      const a = state.aeds.find(x => x.id === iv.aedId);
      if (a && !inc.simulated) { a.needsRestock = true; a.lastUsed = t; }
    });
  }

  function cancelIncident(state, inc, t, reason) {
    inc.status = 'cancelled'; inc.closedAt = t;
    log(inc, t, '案件取消：' + (reason || '派遣員取消'), 'warn');
    inc.invites.forEach(iv => { if (iv.response === 'accepted' && iv.role !== 'RELEASED') iv.doneAt = t; });
    if (inc.invites.some(iv => iv.vid === state.demoVolunteer)) notify(state, state.demoVolunteer, t, '案件已取消，請停止前往。感謝您的協助', 'info', inc.id);
  }

  // BR-11 任務回報與關懷
  function submitReport(state, incId, vid, r, t) {
    const rep = Object.assign({ id: 'R' + (state.reports.length + 1).toString().padStart(4, '0'), incId, vid, t }, r);
    state.reports.unshift(rep);
    const v = state.volunteers.find(x => x.id === vid);
    v.missions = (v.missions || 0) + 1;
    if (r.wellbeing != null && (r.wellbeing <= 2 || r.wantCare)) {
      state.careTasks.unshift({ id: 'C' + (state.careTasks.length + 1), vid, incId, t, status: 'open', note: '志工自評身心狀況 ' + r.wellbeing + '/5' + (r.wantCare ? '，主動申請關懷聯繫' : '') });
    }
    if (r.restHours) v.restUntil = t + r.restHours * HOUR;
    return rep;
  }

  function notify(state, vid, t, text, kind, incId) {
    state.notifications.unshift({ id: 'N' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), vid, t, text, kind: kind || 'info', incId: incId || null, read: false });
  }

  /* ---------------- KPI（BR-12） ---------------- */
  function kpis(state) {
    const closed = state.incidents.filter(i => i.status === 'closed' && i.outcome);
    const n = closed.length || 1;
    const accRate = closed.reduce((a, i) => a + (i.outcome.invited ? i.outcome.accepted / i.outcome.invited : 0), 0) / n;
    const before = closed.filter(i => i.outcome.volunteerBeforeEms);
    const aedBefore = closed.filter(i => i.outcome.aedBeforeEms);
    const leads = before.map(i => i.outcome.leadSec);
    const avgLead = leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : 0;
    const firstArr = closed.filter(i => i.outcome.firstArrival).map(i => (i.outcome.firstArrival - i.createdAt) / 1000);
    return {
      cases: closed.length,
      acceptRate: accRate,
      volunteerFirstRate: before.length / n,
      aedFirstRate: aedBefore.length / n,
      avgLeadSec: avgLead,
      avgFirstArrivalSec: firstArr.length ? firstArr.reduce((a, b) => a + b, 0) / firstArr.length : 0,
      avgEmsSec: closed.reduce((a, i) => a + (i.emsEta - i.createdAt) / 1000, 0) / n
    };
  }

  /* ---------------- 示範資料 ---------------- */
  const W = (o, c) => [o, c];
  const WEEKDAY = (o, c) => [null, W(o, c), W(o, c), W(o, c), W(o, c), W(o, c), null];
  const EVERY = (o, c) => [W(o, c), W(o, c), W(o, c), W(o, c), W(o, c), W(o, c), W(o, c)];

  function seedAeds() {
    return [
      { id: 'A01', name: '捷運和平站 2 號出口', place: '站務室旁牆面', x: 1000, y: 600, hours: { week: EVERY(360, 1440) }, kind: '交通要衝' },
      { id: 'A02', name: '24h 便利商店 青年店', place: '櫃台後方', x: 600, y: 1000, hours: { always: true }, kind: '便利商店' },
      { id: 'A03', name: '文化國小', place: '健康中心', x: 400, y: 400, hours: { week: WEEKDAY(450, 1020) }, kind: '學校' },
      { id: 'A04', name: '示範區區公所', place: '1F 服務台', x: 1400, y: 400, hours: { week: WEEKDAY(480, 1050) }, kind: '公務機關' },
      { id: 'A05', name: '活力運動中心', place: '1F 櫃台', x: 1800, y: 1000, hours: { week: EVERY(360, 1380) }, kind: '運動場館' },
      { id: 'A06', name: '光明百貨', place: 'B1 服務台', x: 1200, y: 800, hours: { week: [W(660, 1320), W(660, 1290), W(660, 1290), W(660, 1290), W(660, 1290), W(660, 1320), W(660, 1320)] }, kind: '大型購物場所' },
      { id: 'A07', name: '中央公園 戶外 AED 箱', place: '公園東側廁所外（開箱即警報）', x: 800, y: 1200, hours: { always: true }, kind: '戶外箱' },
      { id: 'A08', name: '示範派出所', place: '值班台', x: 2000, y: 400, hours: { always: true }, kind: '警察機關' },
      { id: 'A09', name: '仁心診所', place: '掛號櫃台', x: 1600, y: 1200, hours: { week: [null, W(510, 1290), W(510, 1290), W(510, 1290), W(510, 1290), W(510, 1290), W(510, 720)] }, kind: '醫療院所' },
      { id: 'A10', name: '青年社區活動中心', place: '1F 管理室', x: 200, y: 800, hours: { week: EVERY(540, 1260) }, kind: '社區' },
      { id: 'A11', name: '24h 便利商店 東環店', place: '店門口內側', x: 2200, y: 1400, hours: { always: true }, kind: '便利商店' },
      { id: 'A12', name: '星光商務大樓', place: '1F 大廳管理台', x: 1400, y: 1400, hours: { week: [W(420, 1320), W(0, 1440), W(0, 1440), W(0, 1440), W(0, 1440), W(0, 1440), W(420, 1320)] }, kind: '辦公大樓' },
      { id: 'A13', name: '24h 便利商店 光明店', place: '店內飲料櫃旁', x: 1200, y: 1000, hours: { always: true }, kind: '便利商店' }
    ].map((a, i) => Object.assign(a, {
      status: 'normal',
      padExpiry: i === 8 ? '2026-11-30' : (i % 3 === 0 ? '2027-03-31' : '2028-06-30'),
      batteryExpiry: '2029-12-31', lastCheck: i % 4 === 0 ? '2026-10-02' : '2026-12-01',
      manager: a.name + ' 管理員', needsRestock: false
    }));
  }

  const SURN = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周';
  const GIVEN = ['冠廷', '怡君', '家豪', '雅婷', '承恩', '詩涵', '柏翰', '思妤', '宇軒', '佳穎', '俊宏', '欣怡', '品睿', '郁婷', '冠宇', '筱涵', '子傑', '宜蓁', '彥廷', '心怡', '建宏', '靜宜', '昱辰', '芷晴', '哲維', '若瑜', '文傑', '珮瑜'];
  function seedVolunteers() {
    const rnd = mulberry32(20261218);
    const types = ['一般民眾', '一般民眾', '一般民眾', '醫護人員', '非值勤消防員', '一般民眾', '大專學生'];
    const list = [];
    for (let i = 0; i < 28; i++) {
      const x = Math.round(rnd() * 22 + 1) * 100, y = Math.round(rnd() * 14 + 1) * 100;
      const expY = 2027 + Math.floor(rnd() * 2), expM = 1 + Math.floor(rnd() * 12);
      list.push({
        id: 'V' + String(i + 1).padStart(3, '0'),
        name: SURN[i % SURN.length] + GIVEN[i],
        type: types[i % types.length], cert: i % 5 === 3 ? 'EMT-1 救護技術員' : 'CPR+AED 證書',
        certExpiry: expY + '-' + pad(expM) + '-15',
        status: i === 26 ? 'pending' : 'active', onDuty: rnd() < 0.78, x, y,
        missions: Math.floor(rnd() * 6), joinedAt: '2026-0' + (1 + (i % 9)) + '-10'
      });
    }
    // 展示用志工（志工 App 登入者）：固定在現場附近、證照有效
    Object.assign(list[0], { name: '林怡君', type: '大專學生', cert: 'CPR+AED 證書', certExpiry: '2027-09-30', onDuty: true, x: 1300, y: 1000, missions: 2, status: 'active' });
    Object.assign(list[1], { certExpiry: '2026-11-20', onDuty: true }); // 證照過期示範
    Object.assign(list[2], { certExpiry: '2027-01-05' });              // 即將到期示範
    list[26].name = '吳品睿'; list[26].certFile = 'CPR證書_2026-11.pdf';
    return list;
  }

  const PRESET_LOCATIONS = [
    { key: 'p1', label: '光明路 騎樓（近中山大道）', address: '光明路 88 號前騎樓', placeType: '公共場所', x: 1100, y: 1000 },
    { key: 'p2', label: '中央公園 籃球場', address: '中央公園籃球場', placeType: '公共場所', x: 700, y: 1300 },
    { key: 'p3', label: '和平路 住宅大樓 7F', address: '和平路 126 號 7 樓', placeType: '住宅', x: 1500, y: 700, entrance: { x: 1500, y: 600 } },
    { key: 'p4', label: '捷運和平站 月台', address: '捷運和平站 B2 月台', placeType: '公共場所', x: 1000, y: 650 },
    { key: 'p5', label: '和平路 老人公寓 3F（深夜情境）', address: '和平路 151 巷 3 號 3 樓', placeType: '住宅', x: 300, y: 700, entrance: { x: 300, y: 600 } }
  ];

  function seedHistory(state) {
    const rnd = mulberry32(777);
    const saveUser = state.demoVolunteer;
    state.demoVolunteer = '__none__';
    for (let k = 0; k < 30; k++) {
      const daysAgo = 60 - k * 2 - Math.floor(rnd() * 2);
      const minuteOfDay = Math.floor(rnd() * 1440);
      const t = DEMO_START - daysAgo * DAY - (19 * 60 + 40) * MIN + minuteOfDay * MIN;
      const x = Math.round(rnd() * 20 + 2) * 100, y = Math.round(rnd() * 12 + 2) * 100;
      const inc = createIncident(state, {
        t, x, y, address: '示範區（歷史案件）', placeType: rnd() < 0.55 ? '住宅' : '公共場所',
        checklist: { unresponsive: true, abnormalBreathing: true, sceneSafe: true }, simulated: true
      });
      advanceIncident(state, inc, t + 30 * MIN);
    }
    state.demoVolunteer = saveUser;
    state.incidents.sort((a, b) => b.createdAt - a.createdAt);
  }

  function seed() {
    const state = {
      version: 1,
      settings: Object.assign({}, DEFAULT_SETTINGS),
      clock: { simBase: DEMO_START, realBase: Date.now(), rate: 1 },
      stations: [
        { id: 'F1', name: '示範消防分隊', x: 2300, y: 200 },
        { id: 'F2', name: '和平消防分隊', x: 100, y: 1500 }
      ],
      aeds: seedAeds(), volunteers: seedVolunteers(), incidents: [], reports: [],
      notifications: [], careTasks: [], audit: [],
      demoVolunteer: 'V001'
    };
    seedHistory(state);
    state.notifications = [];
    return state;
  }

  /* ---------------- 示範情境（展示與截圖用） ---------------- */
  function loadScene(name, advSec, pause) {
    const s = seed();
    if (name === 'night') { s.clock.simBase = DEMO_START + (7 * 60 + 20) * MIN; } // 隔天 03:00
    const t = s.clock.simBase;
    const loc = PRESET_LOCATIONS.find(p => p.key === (name === 'night' ? 'p5' : 'p1'));
    const inc = createIncident(s, Object.assign({ t, checklist: { unresponsive: true, abnormalBreathing: true, sceneSafe: true }, callerNote: '騎樓下，路人已開始按壓' }, loc));
    const adv = (advSec == null ? 60 : advSec) * 1000;
    if (name !== 'alert') {
      advanceIncident(s, inc, t + 15000);
      if (inc.invites.some(i => i.vid === s.demoVolunteer)) respond(s, inc, s.demoVolunteer, 'accepted', t + 15000);
    }
    advanceIncident(s, inc, t + adv);
    if (name === 'closed') {
      submitReport(s, inc.id, s.demoVolunteer, { didCPR: true, usedAED: true, shocks: 1, handover: true, wellbeing: 2, wantCare: true, restHours: 24, note: '家屬在旁，情緒激動', role: 'AED' }, t + adv);
    }
    s.clock = { simBase: t + adv, realBase: Date.now(), rate: pause ? 0 : 1 };
    save(s);
    return { state: s, incident: inc };
  }

  /* ---------------- 模擬時鐘 ---------------- */
  function simNow(state) { const c = state.clock; return c.simBase + (Date.now() - c.realBase) * c.rate; }
  function setRate(state, rate) { const n = simNow(state); state.clock = { simBase: n, realBase: Date.now(), rate }; }
  function jump(state, ms) { const n = simNow(state); state.clock = { simBase: n + ms, realBase: Date.now(), rate: state.clock.rate }; }
  function setSimTime(state, t) { state.clock = { simBase: t, realBase: Date.now(), rate: state.clock.rate }; }

  /* ---------------- 儲存 ---------------- */
  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s.version === 1) return s; } } catch (e) { /* 重新建立 */ }
    const s = seed(); save(s); return s;
  }
  function save(state) { localStorage.setItem(KEY, JSON.stringify(state)); }
  function reset() { const s = seed(); save(s); return s; }
  function audit(state, who, action, target) { state.audit.unshift({ t: simNow(state), who, action, target }); if (state.audit.length > 300) state.audit.length = 300; }

  // 推進所有進行中案件並存檔
  function tick(state) {
    const now = simNow(state);
    let changed = false;
    state.incidents.forEach(inc => {
      if (inc.status === 'dispatching' || inc.status === 'active') {
        const before = inc.log.length + inc.status;
        advanceIncident(state, inc, now);
        if (inc.log.length + inc.status !== before) changed = true;
      }
    });
    return { now, changed };
  }

  global.RH = {
    KEY, MIN, HOUR, DAY, DEMO_START, DEFAULT_SETTINGS, PRESET_LOCATIONS, WEEK,
    mulberry32, hashStr, dist, twParts, fmtTime, fmtDate, fmtDateTime, fmtDur, dateFromStr,
    isOpenAt, aedAvailability, hoursText, certState, eligibility, volunteerBusy,
    buildRoute, posAt, routeEnd, routeTagTime, emsEstimate, bestAedFor, decideRole,
    canDispatch, createIncident, inviteRound, respond, reportAedUnavailable, advanceIncident,
    closeIncident, cancelIncident, summarize, submitReport, notify, kpis,
    seed, load, save, reset, tick, loadScene, audit, simNow, setRate, jump, setSimTime
  };
})(typeof window !== 'undefined' ? window : globalThis);
