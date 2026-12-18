/* 119 派遣台：受理疑似 OHCA、啟動志工召喚、監看志工與救護車動態 */
(function () {
  'use strict';
  const { esc, toast, mapSVG, svgPoint, ROLE_NAME, STATUS_NAME } = RHUI;
  document.getElementById('brand').innerHTML = RHUI.LOGO + '接力心 <small>RelayHeart</small>';

  let S = RHUI.sync();
  let draft = { preset: 'p1', x: null, y: null, address: '', placeType: '公共場所', entrance: null, unresponsive: false, abnormalBreathing: false, sceneSafe: false, note: '' };
  let sel = localStorage.getItem('rh.disp.sel') || null;
  let mode = sel ? 'view' : 'new';
  applyPreset('p1');

  function applyPreset(key) {
    const p = RH.PRESET_LOCATIONS.find(x => x.key === key); if (!p) return;
    Object.assign(draft, { preset: key, x: p.x, y: p.y, address: p.address, placeType: p.placeType, entrance: p.entrance || null });
  }
  function current() { return S.incidents.find(i => i.id === sel) || null; }

  /* ---------------- 左欄：受理表單＋案件清單 ---------------- */
  function renderLeft() {
    const L = document.getElementById('left');
    const live = S.incidents.filter(i => i.status === 'dispatching' || i.status === 'active');
    const recent = S.incidents.filter(i => !i.simulated && (i.status === 'closed' || i.status === 'cancelled')).slice(0, 5);
    const ok = draft.unresponsive && draft.abnormalBreathing && draft.sceneSafe;
    L.innerHTML =
      '<div class="row"><h3 style="margin:0">受理新案件</h3>' + (mode === 'view' ? '<button class="btn sm right" id="toNew">＋ 新案件</button>' : '') + '</div>' +
      (mode === 'new' ? (
        '<p class="small muted" style="margin:6px 0 10px">119 來電者描述後，派遣員一邊進行電話指導 CPR（DA-CPR），一邊在此啟動志工召喚。可選預設地點，或直接點地圖選點。</p>' +
        '<label class="f">發生地點（示範地點）</label><select id="preset">' + RH.PRESET_LOCATIONS.map(p => '<option value="' + p.key + '"' + (draft.preset === p.key ? ' selected' : '') + '>' + p.key.slice(1) + '. ' + esc(p.label) + '</option>').join('') + (draft.preset === 'custom' ? '<option value="custom" selected>地圖選點</option>' : '') + '</select>' +
        '<div class="row" style="margin-top:8px"><div class="grow"><label class="f">地址</label><input type="text" id="addr" value="' + esc(draft.address) + '"></div>' +
        '<div style="width:110px"><label class="f">場所類型</label><select id="ptype"><option' + (draft.placeType === '公共場所' ? ' selected' : '') + '>公共場所</option><option' + (draft.placeType === '住宅' ? ' selected' : '') + '>住宅</option></select></div></div>' +
        '<div class="small muted" style="margin:4px 0 10px">座標 (' + draft.x + ', ' + draft.y + ')' + (draft.entrance ? '・建築入口 (' + draft.entrance.x + ', ' + draft.entrance.y + ')' : '') + '</div>' +
        '<label class="f">啟動條件（三項皆須確認，BR-01）</label><div class="stack" style="margin-top:6px">' +
        chk('unresponsive', '病患無意識（叫不醒、拍肩無反應）') + chk('abnormalBreathing', '無呼吸或呼吸不正常（喘息、嘆息式）') + chk('sceneSafe', '現場安全（非車禍車道、暴力或火災現場）') + '</div>' +
        '<label class="f" style="margin-top:10px">備註（給志工的現場資訊）</label><input type="text" id="note" placeholder="例：騎樓下、旁人已開始按壓" value="' + esc(draft.note) + '">' +
        '<button class="btn primary block lg" style="margin-top:12px" id="go"' + (ok ? '' : ' disabled') + '>啟動志工召喚</button>' +
        (ok ? '' : '<div class="tiny muted center" style="margin-top:6px">未確認三項條件前，只派遣救護車，不召喚志工</div>')
      ) : '<p class="small muted">正在監看案件 ' + esc(sel) + '。</p>') +
      '<h3 style="margin-top:20px">進行中案件</h3>' + (live.length ? live.map(itemRow).join('') : '<div class="small muted">目前沒有進行中案件</div>') +
      '<h3 style="margin-top:16px">本班已結案</h3>' + (recent.length ? recent.map(itemRow).join('') : '<div class="small muted">—</div>');
  }
  function chk(k, text) { return '<label class="check' + (draft[k] ? ' on' : '') + '"><input type="checkbox" data-k="' + k + '"' + (draft[k] ? ' checked' : '') + '><span>' + text + '</span></label>'; }
  function itemRow(i) {
    return '<div class="vrow" style="cursor:pointer" data-sel="' + i.id + '"><span class="pill ' + (i.status === 'closed' ? '' : i.status === 'cancelled' ? 'warn' : 'bad') + '">' + STATUS_NAME[i.status] + '</span><div class="grow"><b>' + esc(i.address) + '</b><div class="tiny muted">' + i.id + '・' + RH.fmtTime(i.createdAt) + '</div></div></div>';
  }

  /* ---------------- 地圖 ---------------- */
  function renderMap() {
    const inc = mode === 'view' ? current() : null;
    const m = document.getElementById('map');
    m.innerHTML = mapSVG(S, { incident: inc, pickable: mode === 'new' });
    if (mode === 'new' && draft.x != null) {
      const svg = m.querySelector('svg');
      svg.insertAdjacentHTML('beforeend', '<g transform="translate(' + draft.x + ',' + draft.y + ')"><circle r="44" fill="none" stroke="#d7263d" stroke-width="8"/><circle r="14" fill="#d7263d"/></g>' +
        '<polygon points="' + [[draft.x, draft.y - S.settings.radius1], [draft.x + S.settings.radius1, draft.y], [draft.x, draft.y + S.settings.radius1], [draft.x - S.settings.radius1, draft.y]].map(p => p.join(',')).join(' ') + '" fill="none" stroke="#d7263d" stroke-width="5" stroke-dasharray="20 12" opacity=".6"/>');
    }
  }

  /* ---------------- 右欄：案件狀態 ---------------- */
  function renderRight() {
    const R = document.getElementById('right');
    const inc = mode === 'view' ? current() : null;
    const now = RH.simNow(S);
    if (!inc) {
      const elig = S.volunteers.filter(v => RH.eligibility(S, v, now).ok).length;
      const aedOk = S.aeds.filter(a => RH.aedAvailability(a, now).ok).length;
      const preview = draft.x != null ? S.volunteers.filter(v => RH.eligibility(S, v, now).ok && RH.dist(v, draft) <= S.settings.radius1).length : 0;
      const ems = draft.x != null ? RH.emsEstimate(S, draft) : null;
      R.innerHTML = '<h3>示範區即時概況</h3><div class="statusbig"><div><span class="tiny muted">可召喚志工</span><b>' + elig + ' 人</b></div><div><span class="tiny muted">此刻可用 AED</span><b>' + aedOk + ' / ' + S.aeds.length + '</b></div></div>' +
        (ems ? '<h3 style="margin-top:16px">選定地點預估</h3><div class="statusbig"><div><span class="tiny muted">500 m 內可召喚</span><b>' + preview + ' 人</b></div><div><span class="tiny muted">救護車預估</span><b>' + RH.fmtDur(ems.sec * 1000) + '</b><span class="tiny muted">' + esc(ems.station.name) + '</span></div></div>' : '') +
        '<h3 style="margin-top:16px">AED 此刻狀態</h3>' + S.aeds.map(a => { const av = RH.aedAvailability(a, now); return '<div class="vrow"><span class="pill ' + (av.ok ? 'good' : av.reason === '非開放時間' ? '' : 'warn') + '">' + av.reason + '</span><div class="grow">' + esc(a.name) + '<div class="tiny muted">' + RH.hoursText(a.hours) + '</div></div></div>'; }).join('');
      return;
    }
    const sm = RH.summarize(S, inc);
    const live = inc.status === 'dispatching' || inc.status === 'active';
    const elapsed = (live ? now : inc.closedAt) - inc.createdAt;
    const emsLeft = inc.emsEta - now;
    const invited = inc.invites.length, acc = inc.invites.filter(i => i.response === 'accepted').length, pend = inc.invites.filter(i => !i.response).length;
    const vname = id => (S.volunteers.find(v => v.id === id) || {}).name || id;
    R.innerHTML =
      '<div class="row"><h3 style="margin:0">' + esc(inc.address) + '</h3><span class="pill ' + (live ? 'bad' : '') + ' right">' + STATUS_NAME[inc.status] + '</span></div>' +
      '<div class="tiny muted" style="margin:2px 0 10px">' + inc.id + '・' + inc.placeType + (inc.callerNote ? '・' + esc(inc.callerNote) : '') + '</div>' +
      '<div class="statusbig">' +
      '<div><span class="tiny muted">報案後經過</span><b>' + RH.fmtDur(elapsed) + '</b></div>' +
      '<div><span class="tiny muted">救護車' + (emsLeft > 0 ? '預估抵達' : '') + '</span><b style="color:#2d6cdf">' + (emsLeft > 0 ? RH.fmtDur(emsLeft) : '已到場') + '</b></div>' +
      '<div><span class="tiny muted">召喚／接受／待回應</span><b>' + invited + '／' + acc + '／' + pend + '</b></div>' +
      '<div><span class="tiny muted">第一位志工' + (sm.firstArrival && sm.firstArrival > now ? '預估' : '') + '抵達</span><b style="color:#d7263d">' + (sm.firstArrival ? (sm.firstArrival > now ? RH.fmtDur(sm.firstArrival - now) : '已到場') : '—') + '</b></div>' +
      '<div style="grid-column:span 2"><span class="tiny muted">AED 送達</span><b style="color:#14915a">' + (sm.aedArrival ? (sm.aedArrival > now ? '預估 ' + RH.fmtDur(sm.aedArrival - now) + (sm.aedBeforeEms ? '（比救護車早 ' + RH.fmtDur(inc.emsEta - sm.aedArrival) + '）' : '') : '已送達現場') : (acc ? '<span style="font-size:14px">無人分派取 AED：附近沒有能比救護車更早送達的可用 AED</span>' : '<span style="font-size:14px;color:var(--muted)">等待志工接受後分派</span>')) + '</b></div></div>' +
      '<h3 style="margin-top:14px">志工動態</h3>' +
      (inc.invites.length ? inc.invites.slice().sort((a, b) => (a.response === 'accepted' ? 0 : 1) - (b.response === 'accepted' ? 0 : 1)).map(iv => {
        const st = !iv.response ? '<span class="pill" style="background:#efe7fd;color:#7b4fd6">等待回應</span>' : iv.response === 'accepted' ? '<span class="pill role-' + iv.role + '">' + ROLE_NAME[iv.role] + '</span>' : '<span class="pill">' + (iv.response === 'declined' ? '婉拒' : '逾時') + '</span>';
        const eta = iv.arriveAt ? (iv.arriveAt > now ? '約 ' + RH.fmtDur(iv.arriveAt - now) + ' 後抵達' : '已抵達') : '';
        const aed = iv.aedId ? '・取 ' + esc((S.aeds.find(a => a.id === iv.aedId) || {}).name) + (iv.aedPickedAt && iv.aedPickedAt <= now ? '（已取得）' : '') : '';
        return '<div class="vrow">' + st + '<div class="grow"><b>' + esc(vname(iv.vid)) + '</b>' + (iv.vid === S.demoVolunteer ? ' <span class="tiny muted">（展示帳號）</span>' : '') + '<div class="tiny muted">距離 ' + Math.round(iv.dist) + ' m' + aed + (eta ? '・' + eta : '') + '</div></div></div>';
      }).join('') : '<div class="small muted">尚未召喚</div>') +
      (live ? '<div class="row" style="margin-top:12px"><button class="btn ghost sm" id="cancel">取消案件（誤報／病患恢復意識）</button></div>' : '') +
      '<h3 style="margin-top:16px">案件時間軸</h3><ul class="timeline">' + inc.log.slice().sort((a, b) => a.t - b.t).map(l => '<li class="' + l.kind + '"><span class="tm">' + RH.fmtTime(l.t, true) + '</span>' + esc(l.text) + '</li>').join('') + '</ul>';
  }

  function renderAll() { renderLeft(); renderMap(); renderRight(); }

  /* ---------------- 事件 ---------------- */
  document.addEventListener('change', e => {
    if (e.target.id === 'preset') { applyPreset(e.target.value); renderAll(); }
    if (e.target.id === 'ptype') draft.placeType = e.target.value;
    if (e.target.dataset.k) { draft[e.target.dataset.k] = e.target.checked; renderLeft(); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'addr') draft.address = e.target.value; if (e.target.id === 'note') draft.note = e.target.value; });
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-sel]');
    if (s) { sel = s.dataset.sel; mode = 'view'; localStorage.setItem('rh.disp.sel', sel); renderAll(); return; }
    if (e.target.id === 'toNew') { mode = 'new'; sel = null; localStorage.removeItem('rh.disp.sel'); renderAll(); return; }
    if (e.target.id === 'go') {
      S = RH.load();
      try {
        const inc = RH.createIncident(S, { t: RH.simNow(S), x: draft.x, y: draft.y, address: draft.address, placeType: draft.placeType, entrance: draft.entrance,
          checklist: { unresponsive: draft.unresponsive, abnormalBreathing: draft.abnormalBreathing, sceneSafe: draft.sceneSafe }, callerNote: draft.note });
        RH.audit(S, '派遣員 D-07', '建立案件並啟動召喚', inc.id);
        RH.save(S); sel = inc.id; mode = 'view'; localStorage.setItem('rh.disp.sel', sel);
        Object.assign(draft, { unresponsive: false, abnormalBreathing: false, sceneSafe: false, note: '' });
        toast('已召喚 ' + inc.invites.length + ' 位志工', 'good');
      } catch (err) { toast(err.message, 'bad'); }
      renderAll(); return;
    }
    if (e.target.id === 'cancel') {
      if (!confirm('確定取消此案件？已出發的志工會收到停止前往通知。')) return;
      S = RH.load(); const inc = S.incidents.find(i => i.id === sel); RH.cancelIncident(S, inc, RH.simNow(S), '派遣員確認病患恢復意識／誤報'); RH.audit(S, '派遣員 D-07', '取消案件', inc.id); RH.save(S); renderAll(); return;
    }
    const pin = e.target.closest('[data-preset]');
    if (pin && mode === 'new') { applyPreset(pin.dataset.preset); renderAll(); return; }
    const svg = e.target.closest('#map svg');
    if (svg && mode === 'new') {
      const p = svgPoint(svg, e);
      Object.assign(draft, { preset: 'custom', x: p.x, y: p.y, address: '地圖選點（' + p.x + ', ' + p.y + '）', entrance: null });
      renderAll();
    }
  });

  RHUI.demoBar(() => S, (ns, reset, inc) => { S = ns; if (reset) { sel = null; mode = 'new'; localStorage.removeItem('rh.disp.sel'); } if (inc) { sel = inc.id; mode = 'view'; } renderAll(); },
    '<a class="btn" href="app.html" target="_blank">開志工 App</a><a class="btn" href="admin.html" target="_blank">開管理後台</a>');
  renderAll();
  setInterval(() => { S = RHUI.sync(); renderMap(); renderRight(); }, 500);
  let lastLeft = '';
  setInterval(() => { const k = S.incidents.map(i => i.id + i.status).join(); if (k !== lastLeft) { lastLeft = k; renderLeft(); } }, 1000);
})();
