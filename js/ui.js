/* 接力心 RelayHeart — 共用介面元件：圖示、示意地圖、展示控制列、提示訊息 */
(function (global) {
  'use strict';
  const RH = global.RH;

  /* ---------------- 圖示 ---------------- */
  const LOGO = '<svg class="logo" viewBox="0 0 32 32"><path fill="#d7263d" d="M16 28s-11-6.6-11-14.2C5 9.4 8.2 6 12 6c2 0 3.2 1 4 2.2C16.8 7 18 6 20 6c3.8 0 7 3.4 7 7.8C27 21.4 16 28 16 28z"/><path fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" d="M6 16h6l2-4 3 8 2-4h7"/></svg>';
  const I = {
    home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    bell: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    list: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    user: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
    aed: '<svg width="18" height="18" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="18" rx="4" fill="#14915a"/><path d="M12 18s-6-3.5-6-7.6C6 8 7.7 6.5 9.6 6.5c1.1 0 1.9.5 2.4 1.2.5-.7 1.3-1.2 2.4-1.2 1.9 0 3.6 1.5 3.6 3.9C18 14.5 12 18 12 18z" fill="#fff"/><path d="M12.6 8.5l-2 3.3h2l-1.2 3.4 3-4.2h-2l1.3-2.5z" fill="#14915a"/></svg>',
    pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="#d7263d"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>'
  };

  /* ---------------- 共用 ---------------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function toast(msg, kind) {
    let w = document.querySelector('.toast-wrap');
    if (!w) { w = document.createElement('div'); w.className = 'toast-wrap'; document.body.appendChild(w); }
    const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg; w.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  function modal(html, onMount) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal">' + html + '</div>';
    bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) bg.remove(); });
    document.body.appendChild(bg); if (onMount) onMount(bg.querySelector('.modal'), () => bg.remove());
    return bg;
  }
  const ROLE_NAME = { CPR: 'CPR 施救', AED: 'AED 取送', GUIDE: '入口引導', RELEASED: '已釋放' };
  const ROLE_COLOR = { CPR: '#d7263d', AED: '#14915a', GUIDE: '#d98a00', RELEASED: '#9aa1b5' };
  const STATUS_NAME = { dispatching: '召喚中', active: '志工前往中', closed: '已結案', cancelled: '已取消' };
  const pct = x => Math.round(x * 100) + '%';

  /* ---------------- 示意地圖 ---------------- */
  const MAP_W = 2400, MAP_H = 1600;
  const ROADS_H = [{ y: 200, n: '北環路' }, { y: 600, n: '和平路' }, { y: 1000, n: '光明路' }, { y: 1400, n: '南榮街' }];
  const ROADS_V = [{ x: 200, n: '文化路' }, { x: 600, n: '青年路' }, { x: 1000, n: '中山大道' }, { x: 1400, n: '仁愛街' }, { x: 1800, n: '自強路' }, { x: 2200, n: '東環路' }];

  function coverageAt(state, t, radius) {
    radius = radius || 300;
    const avail = state.aeds.filter(a => RH.aedAvailability(a, t).ok);
    let covered = 0, total = 0; const cells = [];
    for (let x = 50; x < MAP_W; x += 100) for (let y = 50; y < MAP_H; y += 100) {
      total++;
      const d = Math.min.apply(null, avail.map(a => RH.dist(a, { x, y })).concat([99999]));
      const ok = d <= radius; if (ok) covered++;
      cells.push({ x, y, d, ok });
    }
    return { rate: covered / total, cells, availCount: avail.length };
  }

  function mapSVG(state, o) {
    o = o || {};
    const t = o.t != null ? o.t : RH.simNow(state);
    const inc = o.incident || null;
    const out = [];
    const vb = o.focus ? [o.focus.x - o.focus.r * 1.4, o.focus.y - o.focus.r, o.focus.r * 2.8, o.focus.r * 2] : [-40, -40, MAP_W + 80, MAP_H + 80];
    out.push('<svg class="map" viewBox="' + vb.join(' ') + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">');
    out.push('<rect x="-40" y="-40" width="' + (MAP_W + 80) + '" height="' + (MAP_H + 80) + '" fill="#e9ece6"/>');
    // 街廓
    out.push('<rect x="600" y="1100" width="400" height="400" rx="20" fill="#cfe6c4"/><text x="800" y="1470" text-anchor="middle" font-size="36" fill="#5c8a4d" font-weight="700">中央公園</text>');
    out.push('<rect x="300" y="300" width="200" height="200" rx="10" fill="#f3e3c6"/><text x="400" y="340" text-anchor="middle" font-size="28" fill="#9b7a3e">文化國小</text>');
    out.push('<rect x="1100" y="700" width="200" height="200" rx="10" fill="#e8d9ec"/><text x="1200" y="740" text-anchor="middle" font-size="28" fill="#7d5a86">光明百貨</text>');
    // 覆蓋分析
    if (o.coverage) {
      const cv = coverageAt(state, t, o.coverage);
      cv.cells.forEach(c => out.push('<rect x="' + (c.x - 50) + '" y="' + (c.y - 50) + '" width="100" height="100" fill="' + (c.ok ? '#14915a' : '#d7263d') + '" opacity="' + (c.ok ? .16 : .2) + '"/>'));
    }
    // 道路
    for (let x = 0; x <= MAP_W; x += 100) out.push('<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + MAP_H + '" stroke="#fff" stroke-width="7"/>');
    for (let y = 0; y <= MAP_H; y += 100) out.push('<line x1="0" y1="' + y + '" x2="' + MAP_W + '" y2="' + y + '" stroke="#fff" stroke-width="7"/>');
    ROADS_H.forEach(r => out.push('<line x1="0" y1="' + r.y + '" x2="' + MAP_W + '" y2="' + r.y + '" stroke="#fffdf4" stroke-width="22"/><text x="20" y="' + (r.y - 16) + '" font-size="30" fill="#7a8098" font-weight="700">' + r.n + '</text>'));
    ROADS_V.forEach(r => out.push('<line x1="' + r.x + '" y1="0" x2="' + r.x + '" y2="' + MAP_H + '" stroke="#fffdf4" stroke-width="22"/><text x="' + (r.x + 16) + '" y="36" font-size="30" fill="#7a8098" font-weight="700">' + r.n + '</text>'));
    // 捷運
    out.push('<g transform="translate(1000,600)"><circle r="34" fill="#2d6cdf"/><text y="11" text-anchor="middle" font-size="32" fill="#fff" font-weight="800">M</text></g><text x="1045" y="575" font-size="28" fill="#2d6cdf" font-weight="700">捷運和平站</text>');
    // 消防分隊
    state.stations.forEach(s => out.push('<g transform="translate(' + s.x + ',' + s.y + ')"><rect x="-34" y="-34" width="68" height="68" rx="12" fill="#a81a2d"/><path d="M-6-20h12v14h14v12H6v14H-6V6h-14V-6h14z" fill="#fff"/></g><text x="' + s.x + '" y="' + (s.y + 66) + '" text-anchor="middle" font-size="26" fill="#a81a2d" font-weight="700">' + esc(s.name) + '</text>'));
    // 召喚範圍（曼哈頓距離 → 菱形）
    if (inc && inc.status !== 'closed' && inc.status !== 'cancelled') {
      [inc.radius].forEach(r => out.push('<polygon points="' + [[inc.x, inc.y - r], [inc.x + r, inc.y], [inc.x, inc.y + r], [inc.x - r, inc.y]].map(p => p.join(',')).join(' ') + '" fill="rgba(215,38,61,.06)" stroke="#d7263d" stroke-width="6" stroke-dasharray="24 14"/>'));
    }
    // AED
    state.aeds.forEach(a => {
      const av = RH.aedAvailability(a, t);
      const color = av.ok ? '#14915a' : (av.reason === '非開放時間' ? '#9aa1b5' : '#d98a00');
      const hl = inc && inc.invites.some(iv => iv.aedId === a.id);
      out.push('<g transform="translate(' + a.x + ',' + a.y + ')" data-aed="' + a.id + '">' + (hl ? '<circle r="54" fill="none" stroke="#14915a" stroke-width="8"/>' : '') +
        '<rect x="-30" y="-30" width="60" height="60" rx="14" fill="' + color + '" stroke="#fff" stroke-width="5"/>' +
        '<path d="M0 20s-16-9-16-20c0-6 4.5-10 9.5-10 3 0 5 1.3 6.5 3.3 1.5-2 3.5-3.3 6.5-3.3 5 0 9.5 4 9.5 10C16 11 0 20 0 20z" fill="#fff"/>' +
        '<path d="M2-6l-5 9h5l-3 9 8-11H2l3-7z" fill="' + color + '"/></g>');
      if (o.aedLabels) out.push('<text x="' + a.x + '" y="' + (a.y + 60) + '" text-anchor="middle" font-size="22" fill="' + color + '" font-weight="700">' + a.id + '</text>');
    });
    // 志工
    const inIncident = {};
    if (inc) inc.invites.forEach(iv => { inIncident[iv.vid] = iv; });
    if (o.volunteers !== false) state.volunteers.forEach(v => {
      if (inIncident[v.id] && inIncident[v.id].route) return; // 由路徑繪製
      const el = RH.eligibility(state, v, t);
      if (!v.onDuty && !o.allVolunteers) return;
      const iv = inIncident[v.id];
      let fill = el.ok ? '#2d6cdf' : '#b9bfd0';
      if (iv && iv.response === 'declined') fill = '#9aa1b5';
      if (iv && !iv.response) fill = '#7b4fd6';
      const me = v.id === state.demoVolunteer;
      out.push('<g transform="translate(' + v.x + ',' + v.y + ')">' + (me ? '<circle r="34" fill="none" stroke="#16213e" stroke-width="6"/>' : '') +
        '<circle r="20" fill="' + fill + '" stroke="#fff" stroke-width="6"/>' + (iv && !iv.response ? '<circle r="20" fill="none" stroke="#7b4fd6" stroke-width="6" class="pulse"/>' : '') + '</g>');
    });
    // 病患與路徑
    if (inc) {
      if (inc.entrance) out.push('<g transform="translate(' + inc.entrance.x + ',' + inc.entrance.y + ')"><rect x="-22" y="-22" width="44" height="44" rx="6" fill="#fff" stroke="#d98a00" stroke-width="6"/><text y="10" text-anchor="middle" font-size="28" fill="#d98a00" font-weight="800">門</text></g>');
      // 救護車
      const st = state.stations.find(s => s.id === inc.emsStation);
      const dep = inc.emsEta - (RH.dist(st, inc) / state.settings.emsSpeed) * 1000 - (inc.placeType === '住宅' ? state.settings.emsAccessSec * 1000 : 0);
      const er = RH.buildRoute(st, dep, [{ x: inc.x, y: inc.y }], state.settings.emsSpeed);
      out.push('<polyline points="' + er.map(p => p.x + ',' + p.y).join(' ') + '" fill="none" stroke="#2d6cdf" stroke-width="7" stroke-dasharray="4 16" stroke-linecap="round" opacity=".7"/>');
      const ep = RH.posAt(er, t);
      if (t >= inc.createdAt) out.push('<g transform="translate(' + ep.x + ',' + ep.y + ')"><rect x="-38" y="-24" width="76" height="48" rx="10" fill="#fff" stroke="#2d6cdf" stroke-width="6"/><path d="M-5-15h10v10h10V5H5v10H-5V5h-10V-5h10z" fill="#d7263d"/></g>');
      inc.invites.forEach(iv => {
        if (!iv.route) return;
        const c = ROLE_COLOR[iv.role] || '#888';
        out.push('<polyline points="' + iv.route.map(p => p.x + ',' + p.y).join(' ') + '" fill="none" stroke="' + c + '" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity=".35"/>');
        const done = iv.route.filter(p => p.t <= t).concat([RH.posAt(iv.route, t)]);
        out.push('<polyline points="' + done.map(p => p.x + ',' + p.y).join(' ') + '" fill="none" stroke="' + c + '" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>');
        const p = RH.posAt(iv.route, t), me = iv.vid === state.demoVolunteer;
        out.push('<g transform="translate(' + p.x + ',' + p.y + ')">' + (me ? '<circle r="36" fill="none" stroke="#16213e" stroke-width="6"/>' : '') + '<circle r="24" fill="' + c + '" stroke="#fff" stroke-width="6"/>' +
          '<text y="9" text-anchor="middle" font-size="24" fill="#fff" font-weight="800">' + ({ CPR: 'C', AED: 'A', GUIDE: 'G' }[iv.role] || '') + '</text></g>');
      });
      const live = inc.status !== 'closed' && inc.status !== 'cancelled';
      out.push('<g transform="translate(' + inc.x + ',' + inc.y + ')">' + (live ? '<circle r="40" fill="#d7263d" class="pulse"/>' : '') +
        '<circle r="30" fill="#d7263d" stroke="#fff" stroke-width="7"/><path d="M0 12s-12-7-12-15c0-4.5 3.3-7.5 7-7.5 2.3 0 4 1 5 2.5 1-1.5 2.7-2.5 5-2.5 3.7 0 7 3 7 7.5C12 5 0 12 0 12z" fill="#fff"/></g>');
    }
    if (o.pickable) PRESET_PINS(out);
    out.push('</svg>');
    return out.join('');
  }
  function PRESET_PINS(out) {
    RH.PRESET_LOCATIONS.forEach(p => out.push('<g transform="translate(' + p.x + ',' + p.y + ')" style="cursor:pointer" data-preset="' + p.key + '"><circle r="30" fill="#fff" stroke="#d7263d" stroke-width="6" stroke-dasharray="8 6"/><text y="10" text-anchor="middle" font-size="28" fill="#d7263d" font-weight="800">' + p.key.slice(1) + '</text></g>'));
  }
  // 由點擊位置換算地圖座標（四捨五入到 50 公尺）
  function svgPoint(svg, evt) {
    const pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(0, Math.min(MAP_W, Math.round(p.x / 50) * 50)), y: Math.max(0, Math.min(MAP_H, Math.round(p.y / 50) * 50)) };
  }

  /* ---------------- 展示控制列（模擬時鐘） ---------------- */
  function demoBar(getState, onChange, extraHtml) {
    const el = document.createElement('div'); el.className = 'demobar';
    const pref = localStorage.getItem('rh.demobar.min');
    if (pref === '1' || (pref === null && window.innerWidth < 700)) el.classList.add('min');
    document.body.appendChild(el);
    function render() {
      const S = getState(), now = RH.simNow(S), r = S.clock.rate;
      el.innerHTML = '<div class="hd"><div><div class="tiny" style="opacity:.7">展示控制台・模擬時間 <span class="tag">課堂原型</span></div><div class="clock">' + RH.fmtDateTime(now).replace(/(\d+:\d+)$/, '') + RH.fmtTime(now, true) + '</div></div><span style="opacity:.7">' + (el.classList.contains('min') ? '▲' : '▼') + '</span></div>' +
        '<div class="bd"><div>' + [0, 1, 5, 20].map(x => '<button class="btn' + (r === x ? ' on' : '') + '" data-rate="' + x + '">' + (x === 0 ? '暫停' : '×' + x) + '</button>').join('') +
        '<button class="btn" data-jump="30">+30 秒</button><button class="btn" data-jump="300">+5 分</button></div>' +
        '<div><button class="btn" data-tod="14:00">白天 14:00</button><button class="btn" data-tod="19:40">晚間 19:40</button><button class="btn" data-tod="03:00">深夜 03:00</button></div>' +
        '<div><span style="opacity:.7;width:100%">一鍵情境：</span><button class="btn" data-scene="alert">收到召喚</button><button class="btn" data-scene="live">志工前往中</button><button class="btn" data-scene="closed">已結案＋回報</button></div>' +
        '<div><button class="btn" data-reset>重設展示資料</button>' + (extraHtml || '') + '</div></div>';
    }
    el.addEventListener('click', e => {
      const S = getState();
      if (e.target.closest('.hd')) { el.classList.toggle('min'); localStorage.setItem('rh.demobar.min', el.classList.contains('min') ? '1' : '0'); render(); return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rate != null) RH.setRate(S, Number(b.dataset.rate));
      else if (b.dataset.jump) RH.jump(S, Number(b.dataset.jump) * 1000);
      else if (b.dataset.tod) {
        const [h, m] = b.dataset.tod.split(':').map(Number), now = RH.simNow(S), p = RH.twParts(now);
        let target = Date.UTC(p.y, p.mo - 1, p.d, h, m) - 8 * RH.HOUR; if (target < now) target += RH.DAY;
        RH.setSimTime(S, target);
      } else if (b.dataset.scene) { const r = RH.loadScene(b.dataset.scene, b.dataset.scene === 'closed' ? 900 : b.dataset.scene === 'live' ? 75 : 5); localStorage.setItem('rh.disp.sel', r.incident.id); onChange(r.state, false, r.incident); render(); toast('已載入情境：' + b.textContent, 'good'); return; }
      else if (b.dataset.reset != null) { if (!confirm('重設所有展示資料？（案件、志工、AED 狀態會回到初始狀態）')) return; const ns = RH.reset(); onChange(ns, true); render(); toast('已重設展示資料', 'good'); return; }
      else return;
      RH.save(S); onChange(S); render();
    });
    render(); setInterval(render, 1000);
    return { render };
  }

  /* 網址參數載入情境（截圖用）：?scene=live&adv=75&pause=1&login=1 */
  (function () {
    const q = new URLSearchParams(location.search);
    if (q.get('login')) localStorage.setItem('rh.app.login', '1');
    if (q.get('scene') && sessionStorage.getItem('rh.scene.done') !== location.search) {
      const r = RH.loadScene(q.get('scene'), q.get('adv') ? Number(q.get('adv')) : undefined, q.get('pause') === '1');
      localStorage.setItem('rh.disp.sel', r.incident.id);
      sessionStorage.setItem('rh.scene.done', location.search);
    }
    if (q.get('demobar') === '0') document.documentElement.classList.add('nodemobar');
  })();

  /* 讀取最新資料 → 推進模擬 → 有變動才存檔 */
  function sync() { const S = RH.load(); const r = RH.tick(S); if (r.changed) RH.save(S); return S; }

  global.RHUI = { LOGO, I, esc, toast, modal, ROLE_NAME, ROLE_COLOR, STATUS_NAME, pct, mapSVG, svgPoint, coverageAt, demoBar, sync, MAP_W, MAP_H };
})(window);
