// 꿀매 레이더 웹 — 화면(웹 조작 1판). 보기는 웹 2판 그대로(앱이 판정한 묶음을 그림), 조작은 잠근 명령을 보내고 앱이 처리한 결과가
// 다음 묶음으로 오면 바뀌어요(디자인 결정 2: 그때까지 옛 값 + '바꾸는 중'). 꼴: docs/bundle-v1.md · docs/command-v1.md
// 콘텐츠 보안 정책(L-2)을 지키려고 페이지 안 스크립트·onerror 없이 이 파일 하나로 둬요.
(function () {
  'use strict';
  const RV = window.RadarView, BOX = window.JunggoBox, C = window.RadarCmd;
  const { esc, won, man, ago, clock, placeText, MARKET, MARK } = RV;
  const $ = (s) => document.querySelector(s);
  const now = () => Date.now();
  const arr = RV.arr, str = RV.str;

  // ---------- 어디서 받나 ----------
  // GitHub 판: 비공개 데이터 저장소(기본 <주인>/junggo-dash-data)의 view 가지 radar.enc 를 웹 토큰으로 받아요.
  // 시험용: ?src=./폴더 → 그 폴더의 radar.json(잠그지 않은 디버그 묶음) 또는 radar.enc — 이때는 명령을 보내지 않아요
  const OWNER = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '20130721pk-a11y';
  const DEFAULT_REPO = `${OWNER}/junggo-dash-data`;
  const LOCAL_SRC = (() => {
    const s = new URLSearchParams(location.search).get('src') || '';
    return /^\.\/[\w./-]*$/.test(s) && !s.includes('..') ? s.replace(/\/$/, '') : '';
  })();
  const PULL_MS = 5 * 60e3; // 창이 열려 있으면 5분마다 (초안)

  // ---------- 이 기기 저장 ----------
  const store = (kind) => ({
    get(k) { try { const v = window[kind].getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
    set(k, v) { try { window[kind].setItem(k, JSON.stringify(v)); } catch { /* 못 해도 이번엔 돼요 */ } },
    del(k) { try { window[kind].removeItem(k); } catch { /* 그대로 */ } },
  });
  const LS = store('localStorage'), SS = store('sessionStorage');
  const K_KEY = 'jd.key', K_TOK = 'jd.rtok', K_CMDS = 'jd.cmds';
  const SS_PLAIN = 'jd.plain', SS_ADHOC = 'jd.adhocq';

  // ---------- 상태 ----------
  const S = {
    phase: 'loading', // loading | lock | first | version | token | ready
    bundle: null, box: null, key: null, salt: '', token: '', repo: '', lastCt: '', pulledAt: 0, level: '',
    needToken: false, lockErr: '', busy: false,
    tab: 'home', pid: '', ptab: 'list', mkSel: '', cond: '', area: 'all', withUnknown: true, sort: 'low', q: '', variant: '', vpid: '', allDaangn: false,
    searchText: '', adhocQ: SS.get(SS_ADHOC) || '', adhocSwap: '',
    dlg: null, opener: null, menu: null, toast: null, why: null, // why = 0.8.2 사유 창 { key, g, back(연 배지) } — 판단 창 위에도 떠요
    sent: [], iss: {}, plain: SS.get(SS_PLAIN) || {}, cmdKey: null, ro: false, pend: null, pollUntil: 0, lastSt: {}, doneSeen: {}, dismissed: {},
    recentHidden: new Set(), readLocal: new Set(), readAll: 0,
  };

  // ---------- 작은 도우미 ----------
  const ico = (id, cls) => `<svg class="ico ${cls || ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const mkMark = (m, sm) => MARK[m] ? `<span class="mk mk-${m} ${sm ? 'sm' : ''}" aria-hidden="true">${MARK[m]}</span><span class="sr">${MARKET[m]}</span>` : '';
  function thumb(l, size) {
    const src = RV.safeUrl(l && l.thumb);
    const img = src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
    const m = l && MARK[l.m] ? `<span class="mk mk-${l.m}">${MARK[l.m]}</span>` : '';
    return `<span class="thumb ${size || ''} ${src ? 'has-img' : ''}" aria-hidden="true">${img}${m}</span>`;
  }
  const ext = (l) => { const u = RV.safeUrl(l && l.url); return u ? `href="${esc(u)}" target="_blank" rel="noopener noreferrer"` : ''; };
  const B = () => S.bundle;
  const live = () => RV.liveState(B(), now());
  const late = () => !!S.bundle && live().late;
  const day = () => !!S.bundle && live().day;
  const prods = () => arr(B() && B().products);
  const prod = (id) => prods().find((p) => p.id === id);
  const listOf = (p) => arr(p && p.listings);
  const findL = (p, key) => listOf(p).find((l) => l.key === key);
  const isIos = () => B() && B().platform === 'ios';
  const confirmedOf = (p) => (p && typeof p.confirmed === 'boolean' ? p.confirmed : p && p.cfg ? p.cfg.confirmed !== false : true);
  function anyListing(key) {
    for (const p of prods()) { const l = findL(p, key); if (l) return { l, p }; }
    for (const a of arr(B() && B().adhoc)) { const l = arr(a.listings).find((x) => x.key === key); if (l) return { l, p: null, adhoc: a }; }
    // 0.8.7: 묶인 줄(칩으로 거르면 대표 줄이 됨) · 피드·알림함이 함께 실은 매물(물건 매물 줄 밖 — 앱은 어디서 눌러도 판단 화면)
    for (const p of prods()) for (const l of listOf(p)) { const d = arr(l && l.dupRows).find((x) => x && x.key === key); if (d) return { l: d, p }; }
    for (const a of arr(B() && B().adhoc)) for (const l of arr(a.listings)) { const d = arr(l && l.dupRows).find((x) => x && x.key === key); if (d) return { l: d, p: null, adhoc: a }; }
    for (const f of arr(B() && B().feed)) if (f && f.listing && f.listing.key === key) return { l: f.listing, p: prod(f.pid) };
    for (const w of arr(B() && B().watches)) if (w && w.listing && w.listing.key === key) return { l: w.listing, p: prod(w.pid) };
    for (const i of arr(B() && B().inbox)) if (i && i.listing && i.listing.key === key) return { l: i.listing, p: prod(i.pid) };
    return null;
  }
  // key 를 주면 0.8.2 ⚠ 배지(사유 있음)는 단추 — 누르면 사유 창(줄 누름 = 판단 창보다 먼저 받음, 디자인 덧붙임 4-7)
  function badge(g, compact, key) {
    const b = RV.badge(g, compact);
    if (!b) return '';
    if (b.why && key) return `<button type="button" class="badge ${b.cls} bwhy" data-act="why" data-key="${esc(key)}" aria-label="${esc(b.aria)}" aria-haspopup="dialog">${esc(b.text)}</button>`;
    const then = late() && g.k === 'honey' ? ' <span class="then">그때 기준</span>' : '';
    return `<span class="badge ${b.cls}"${b.aria && !b.why ? ` aria-label="${esc(b.aria)}"` : ''}>${b.icon ? ico(b.icon) : ''}${esc(b.text)}</span>${then}`;
  }
  // 판단 창 사유 목록(앱 ListingSheet — 갈래 이름 없이 판매자 → 글 → 가격, 꼬리는 회색 줄)
  function reasonList(rs) {
    return `<ul class="rlist">${rs.map((r) => `<li><span class="rt1">${esc(r.t)}</span>${r.sub ? `<span class="rsub">${esc(r.sub)}</span>` : ''}</li>`).join('')}</ul>`;
  }
  function spark(vals, h, w) {
    vals = arr(vals);
    const pts = vals.map((v, i) => [i, v]).filter((p) => Number.isFinite(p[1]));
    if (pts.length < 2) return '';
    const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
    const span = Math.max(hi - lo, 1), n = Math.max(vals.length - 1, 1);
    const X = (i) => (w * i / n).toFixed(1), Y = (v) => (h - 4 - (h - 8) * ((v - lo) / span)).toFixed(1);
    const d = pts.map((p, k) => (k ? 'L' : 'M') + X(p[0]) + ' ' + Y(p[1])).join(' ');
    const last = pts[pts.length - 1];
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="최근 30일 최저가 추이, 가장 낮은 값 ${esc(man(lo))}, 오늘 ${esc(man(last[1]))}">
      <path d="${d}" fill="none" style="stroke:var(--brand-bright)" stroke-opacity=".85" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${X(last[0])}" cy="${Y(last[1])}" r="3" style="fill:var(--brand-bright)"/></svg>`;
  }
  const mlows = (o, big) => ['j', 'd', 'b'].filter((m) => o && Number.isFinite(o[m])).map((m) => `<span class="mlow"${big ? ' style="font-size:var(--fs-body-lg)"' : ''}>${mkMark(m, !big)}${esc(man(o[m]))}</span>`).join('');
  // 0.8.5 T6·T8 마켓 표시 — 글은 앱(GapText)이 보낸 그대로(short·line·sub·speech), 웹은 만들지 않아요
  const gapsOf = (src) => arr(src && src.gaps).filter((g) => g && MARKET[g.m] && str(g.line));
  // 카드 마켓 줄: 중·당·번 자리마다 가격 또는 짧은 표시(회색 밑줄). 표시가 하나라도 있으면 줄 전체가 단추 → 까닭 창
  function gapRowHTML(p) {
    const gs = gapsOf(p);
    const lows = p.marketLows || {};
    // 0.8.6 U-5: 매물은 있는데 모두 ⚠ 인 마켓 자리 글(앱 GapText.CAUTION_ONLY 그대로 — 묶음 marketCaution). 누르지 않는 회색
    const mc = p.marketCaution && typeof p.marketCaution === 'object' ? p.marketCaution : {};
    const cells = ['j', 'd', 'b'].map((m) => {
      const g = gs.find((x) => x.m === m);
      if (g && str(g.short)) return { m, mark: str(g.short) };
      if (Number.isFinite(lows[m])) return { m, price: lows[m] };
      return str(mc[m]) ? { m, caution: str(mc[m]) } : null;
    }).filter(Boolean);
    const cellHTML = (c) => `<span class="mlow">${mkMark(c.m, true)}${c.mark ? `<span class="gmark">${esc(c.mark)}</span>` : c.caution ? `<span class="muted">${esc(c.caution)}</span>` : esc(man(c.price))}</span>`;
    // 줄을 보일지·누를지는 그대로(가격 2곳 이상 또는 까닭 표시 · 까닭 표시만 단추)
    if (!cells.some((c) => c.mark)) {
      if (!(mlows(lows) && cells.filter((c) => c.price != null).length >= 2)) return '';
      return cells.some((c) => c.caution) ? `<div class="lines">${cells.map(cellHTML).join('')}</div>` : `<div class="lines">${mlows(lows)}</div>`;
    }
    const inner = cells.map(cellHTML).join('');
    return `<button type="button" class="lines gaprow" data-act="gap" data-pid="${esc(p.id)}" aria-haspopup="dialog" aria-label="${esc(str(p.gapLabel) || '마켓별 최저가')}, 까닭 보기">${inner}</button>`;
  }
  // 결과(물건) 화면 맨 위 줄: 마켓마다 한 덩이 — 줄 글(Ink2) / 꼬리(Ink3). 누르지 않아요
  function gapTopHTML(src) {
    const gs = gapsOf(src);
    if (!gs.length || src.state === 'paused' || src.state === 'rebase') return '';
    return `<div class="gaptop" role="status" aria-live="polite">${gs.map((g) => `<div class="gtl" aria-label="${esc(str(g.speech) || g.line)}">${mkMark(g.m, true)}<div><p class="gl">${esc(g.line)}</p>${str(g.sub) ? `<p class="gs">${esc(g.sub)}</p>` : ''}</div></div>`).join('')}</div>`;
  }
  // 변형·모델별 최저 알약(앱 홈 카드 — 다섯 개까지, 누르면 그 매물 판단 창). 셋째 값 = 매물 키(0.8.7 묶음)
  const vlows = (a, pid) => arr(a).filter((x) => Array.isArray(x) && Number.isFinite(x[1])).slice(0, 5).map(([v, n, k]) => (str(k) && pid
    ? `<button class="pill" data-act="sheet" data-pid="${esc(pid)}" data-key="${esc(k)}">${esc(v)} ${esc(man(n))}</button>`
    : `<span class="pill">${esc(v)} ${esc(man(n))}</span>`)).join('');
  const factHi = (f) => !!f && (!!f.icon || /^\d+일 만에 최저/.test(str(f.t)));
  const facts = (a) => arr(a).map((f) => (factHi(f) ? `<span class="fact-hi">${f.icon ? ico(f.icon === 'target' ? 'target' : 'trend', f.icon === 'target' ? 't' : '') : ''}${esc(f.t)}</span>` : esc(f && f.t))).join(' · ');
  const soldMaybe = (txt) => (day() ? ` · <span class="sold-maybe">${txt || '팔렸을 수 있어요'}</span>` : '');
  const dis = (on) => (on ? ' disabled' : '');

  // ---------- 토스트 (6초, 되돌리기 단추) ----------
  function toast(text, act) {
    S.toast = { text, act: act || null, until: now() + C.TOAST_MS };
    renderToast();
    clearTimeout(toast.h);
    toast.h = setTimeout(() => { S.toast = null; renderToast(); }, C.TOAST_MS);
  }
  function renderToast() {
    const el = $('#toast');
    if (!S.toast) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = `<span>${esc(S.toast.text)}</span>${S.toast.act ? `<button class="btn btn-text btn-sm" data-act="toast">${esc(S.toast.act.label)}</button>` : ''}`;
  }

  /* =====================================================================
   * 명령 (docs/command-v1.md)
   * ===================================================================== */
  function loadSent() { S.sent = C.pruneSent(LS.get(K_CMDS), now()); }
  function saveSent() { S.sent = C.pruneSent(S.sent, now()); LS.set(K_CMDS, S.sent); }
  function savePlain() {
    const keep = {};
    for (const r of S.sent) if (S.plain[r.id]) keep[r.id] = S.plain[r.id];
    S.plain = keep; SS.set(SS_PLAIN, keep);
  }
  const stOf = (r) => C.stateOf(r, B(), S.iss[r.n]);
  const visRecs = () => S.sent.filter((r) => !S.dismissed[r.id] && !C.QUIET.includes(r.type));
  function openRecs() { return S.sent.filter((r) => !C.QUIET.includes(r.type) && C.isOpen(stOf(r).st)); }
  const locked = () => S.ro || LOCAL_SRC || openRecs().length >= C.OPEN_MAX || !!(B() && B().cmdLock && B().cmdLock.until > now());
  function lockWhy() {
    if (LOCAL_SRC) return '시험 묶음(?src=)이라 명령을 보낼 수 없어요';
    if (S.ro) return "지금 토큰은 읽기만 돼요 — 웹에서 바꾸려면 '읽기 + 이슈 쓰기' 토큰으로 바꿔 주세요";
    if (B() && B().cmdLock && B().cmdLock.until > now()) return '앱이 명령 받기를 잠시 멈췄어요';
    return '앱이 아직 앞 명령을 못 받았어요';
  }
  const lk = () => (locked() ? ` disabled title="${esc(lockWhy())}"` : '');
  function namesFor(r) {
    const pl = S.plain[r.id] || {};
    const p = r.pid ? prod(r.pid) : null;
    const hit = r.key ? anyListing(r.key) : null;
    const card = pl.card ? (arr(B() && B().cards).find((c) => c.id === pl.card) || C.QUICK.find((c) => c.id === pl.card)) : null;
    return { product: p ? p.name : '', title: hit ? hit.l.title : '', q: pl.q || '', card: card ? card.title : '', word: pl.word || '' };
  }
  function whatOf(r) {
    const s = stOf(r);
    if (s.row && str(s.row.what)) return s.row.what;
    return C.what({ ...r, ...(S.plain[r.id] || {}) }, namesFor(r));
  }
  // 그 자리 한 줄에 보일 기록: 열린 것 · 못 한 것(닫기 전) · 끝난 지 30초 안
  function showRec(r) {
    if (!r || S.dismissed[r.id] || C.QUIET.includes(r.type)) return false;
    const st = stOf(r).st;
    if (st === 'cancel') return false;
    if (st === 'done') { const seen = S.doneSeen[r.id] || 0; return now() - seen < C.DONE_FOLD_MS; }
    return true;
  }
  function lastRec(pred) {
    for (let i = S.sent.length - 1; i >= 0; i--) { const r = S.sent[i]; if (pred(r) && showRec(r)) return r; }
    return null;
  }
  function cmdLine(r, o) {
    if (!r) return '';
    o = o || {};
    const s = stOf(r);
    const L = C.lineOf(r, s, { appOff: late() });
    if (!L) return '';
    const role = L.cls === 'bad' ? 'alert' : 'status';
    const agoT = s.st === 'sent' ? ` · ${esc(ago(r.at, now()))}` : s.st === 'done' ? ' · 방금' : '';
    const ios = isIos() && s.st === 'sent' ? '<span class="ios"> · 앱을 열면 처리해요</span>' : '';
    const acts = [];
    if (L.cancel && r.n) acts.push(`<button class="btn btn-text gray btn-sm" data-act="cancel" data-id="${esc(r.id)}">취소</button>`);
    if (L.reopen && r.pid && prod(r.pid)) acts.push(`<button class="btn btn-text btn-sm" data-act="edit" data-pid="${esc(r.pid)}" data-reopen="${esc(r.id)}">새 값으로 조건 열기</button>`);
    if (L.retry && S.plain[r.id]) acts.push(`<button class="btn btn-text btn-sm" data-act="retry" data-id="${esc(r.id)}">다시 보내기</button>`);
    if (C.isBad(s.st)) acts.push(`<button class="btn btn-text gray btn-sm" data-act="dismiss" data-id="${esc(r.id)}">닫기</button>`);
    const label = o.label ? `<span class="muted">${esc(whatOf(r))} · </span>` : '';
    const body = L.lead ? `<b>${esc(L.lead)}</b> — ${esc(L.text)}` : esc(L.text);
    return `<div class="cmd ${L.cls}${o.boxed ? ' boxed' : ''}" role="${role}" data-cmd="${esc(r.id)}">${ico(L.icon)}${label}<span>${body}<span class="ago">${agoT}</span>${ios}</span>${acts.length ? `<span class="acts">${acts.join('')}</span>` : ''}</div>`;
  }
  const removingPid = (pid) => S.sent.some((r) => r.type === 'remove' && r.pid === pid && ['sent', 'running', 'done'].includes(stOf(r).st));
  const pendingPid = (pid, types) => S.sent.some((r) => r.pid === pid && (!types || types.includes(r.type)) && C.isOpen(stOf(r).st));
  const chgPill = '<span class="chg-pill">바꾸는 중</span>';
  // 잠시 끄기(R7): 앱이 끈 물건은 묶음 state 'paused'(+ pausedAt). 웹은 회색 카드만 그리고 판정·가격은 그리지 않아요
  const isPaused = (p) => !!p && p.state === 'paused';
  const allPaused = () => { const ps = prods(); return ps.length > 0 && ps.every(isPaused); };
  // 보내기 전 6초(되돌리기를 기다림) 또는 앱이 아직 처리하지 않은 pause 명령 — 카드 머리 '끄는 중'/'켜는 중'
  function pauseRec(pid) {
    for (let i = S.sent.length - 1; i >= 0; i--) { const r = S.sent[i]; if (r.type === 'pause' && r.pid === pid && C.isOpen(stOf(r).st)) return r; }
    return null;
  }
  const pausePending = (pid) => !!(S.pauseWait && S.pauseWait[pid]) || !!pauseRec(pid);
  const pausePill = (p) => (pausePending(p.id) ? `<span class="pill line" role="status">${esc(isPaused(p) ? C.PAUSE.resuming : C.PAUSE.pausing)}</span>` : '');

  // 탭마다 한 번 비밀번호(L-1) → 열쇠는 메모리에만
  async function ensureKey() {
    if (S.cmdKey) return true;
    return false;
  }
  async function send(type, fields, o) {
    o = o || {};
    if (S.phase !== 'ready' || !S.box) return null;
    if (LOCAL_SRC || S.ro) { toast(lockWhy()); render(); return null; }
    if (!C.QUIET.includes(type) && openRecs().length >= C.OPEN_MAX) { toast('앱이 아직 앞 명령을 못 받았어요'); return null; }
    if (!(await ensureKey())) {
      S.pend = { type, fields, o };
      openDlg({ kind: 'pw' });
      return null;
    }
    let c;
    try { c = C.make(type, fields, now()); } catch { toast('보내지 못했어요 — 새로고침한 뒤 다시 해 주세요'); return null; }
    // 그냥 검색은 대기 1개: 앞 것이 아직 안 받혔으면 닫고 바꿔요(command-v1 8장)
    if (type === 'adhoc') {
      for (const r of S.sent) {
        if (r.type === 'adhoc' && r.n && stOf(r).st === 'sent') {
          const prevQ = (S.plain[r.id] || {}).q || '';
          await cancel(r, true);
          if (prevQ && prevQ !== fields.q) S.adhocSwap = `'${prevQ}' 검색을 '${fields.q}'로 바꿨어요`;
        }
      }
    }
    let box;
    try { box = await C.seal(c, S.cmdKey, S.box.salt, S.box.iter || BOX.ITER); } catch { toast('잠그지 못했어요 — 비밀번호를 다시 넣어 주세요'); S.cmdKey = null; return null; }
    const res = await C.createIssue({ repo: S.repo, token: S.token, body: JSON.stringify(box) });
    if (!res.ok) {
      if (res.why === 'readonly') { S.ro = true; const rt = LS.get(K_TOK); if (rt) LS.set(K_TOK, { ...rt, ro: true }); render(); return null; }
      if (res.why === 'token') { S.bundle = null; setPhase('token'); return null; }
      toast(res.why === 'rate' ? 'GitHub 요청 한도에 걸렸어요 — 몇 분 뒤 다시 해 주세요' : '보내지 못했어요 — 인터넷 연결을 확인해 주세요');
      return null;
    }
    const rec = C.slim(c, res.number);
    S.sent.push(rec); saveSent();
    S.lastSt[rec.id] = 'sent';
    const pl = {};
    for (const k of ['q', 'card', 'word', 'pid', 'key', 'set', 'base', 'variantPick', 'on', 'op', 'dir', 'ids', 'hours', 'everyMin', 'url', 'all', 'ref']) if (c[k] !== undefined) pl[k] = c[k];
    S.plain[rec.id] = { type, ...pl }; savePlain();
    S.pollUntil = now() + C.POLL_FOR_MS;
    if (!o.quiet) render();
    return rec;
  }
  async function cancel(r, quiet) {
    if (!r || !r.n) return;
    const res = await C.closeIssue({ repo: S.repo, token: S.token, number: r.n });
    if (res.ok) { r.cancel = true; r.cancelSent = true; saveSent(); }
    else if (!quiet) toast('취소하지 못했어요 — 앱이 이미 받았을 수 있어요');
    if (!quiet) render();
  }
  async function retry(r) {
    const pl = S.plain[r.id];
    if (!pl) return;
    const { type, ...fields } = pl;
    S.dismissed[r.id] = true;
    await send(type, fields);
  }
  async function refreshIssues() {
    if (!S.token || LOCAL_SRC) return;
    const open = S.sent.filter((r) => r.n && !r.cancel && stOf(r).st === 'sent').slice(-10);
    await Promise.all(open.map(async (r) => {
      const g = await C.getIssue({ repo: S.repo, token: S.token, number: r.n });
      if (g.ok) S.iss[r.n] = { state: g.state, reason: g.reason };
    }));
  }
  // 묶음이 바뀐 뒤: 끝난 명령을 처음 본 때 · 토스트(디자인 결정 2 — 모으기 끝나면 토스트만)
  function afterBundle() {
    for (const r of S.sent) {
      const st = stOf(r).st;
      const was = S.lastSt[r.id];
      if (st === 'done' && !S.doneSeen[r.id]) S.doneSeen[r.id] = was ? now() : now() - C.DONE_FOLD_MS; // 처음 열 때 이미 끝난 것은 접어 둠
      if (was && was !== st && st === 'done' && (r.type === 'add' || r.type === 'saveAdhoc')) {
        const row = stOf(r).row;
        const p = row && row.pid ? prod(row.pid) : null;
        if (p && !confirmedOf(p)) toast(`${p.name} 을 모았어요 · 물건 정하기`, { label: '물건 정하기', run: () => openIdentify(p.id) });
      }
      S.lastSt[r.id] = st;
    }
  }

  /* =====================================================================
   * 머리 · 띠
   * ===================================================================== */
  function renderHead() {
    const el = $('#live');
    let dot = 'gray', long = '—', short = '—';
    if (S.phase === 'loading') { long = short = '불러오는 중…'; }
    else if (S.phase === 'ready') {
      const b = B(), st = live(), t = now();
      const when = `마지막 판정 ${clock(b.made, t)}(${ago(b.made, t)})`;
      const dev = esc(str(b.device) || '내 안드로이드');
      if (b.stall) { dot = 'coral'; long = `확인 멈춤 · ${when} · ${dev}`; short = '멈춤'; }
      else if (st.late) { long = `${when} · ${dev}`; short = esc(ago(b.made, t)); }
      // 모두 잠시 꺼 뒀으면 민트 '감시 중' 대신 회색 '모두 잠시 꺼 둠'(R7 — 앱 홈 머리와 같은 글)
      else if (allPaused()) { long = `${esc(C.PAUSE.headAll)} · ${when} · ${dev}`; short = esc(C.PAUSE.headAll); }
      else { dot = ''; long = `감시 중 · ${when} · ${dev}`; short = `감시 중 · ${esc(ago(b.made, t))}`; }
    }
    // 명령 알약(디자인 5-1 ①): 상한 > 못 함 > 하는 중 > 기다림
    let pill = '';
    if (S.phase === 'ready') {
      const rs = visRecs().map((r) => stOf(r).st);
      const open = openRecs().length;
      const bad = rs.filter(C.isBad).length, run = rs.filter((x) => x === 'running').length, wait = rs.filter((x) => x === 'sent').length;
      if (open >= C.OPEN_MAX) pill = `<button class="cmdpill bad" data-act="cmds">${ico('alert')}앱이 아직 앞 명령을 못 받았어요</button>`;
      else if (bad) pill = `<button class="cmdpill bad" data-act="cmds">${ico('alert')}못 한 명령 ${bad}개</button>`;
      else if (run) pill = `<button class="cmdpill run" data-act="cmds">${ico('refresh')}앱이 하는 중 ${run}개</button>`;
      else if (wait) pill = `<button class="cmdpill" data-act="cmds">${ico('clock')}명령 ${wait}개 기다리는 중</button>`;
    }
    $('#cmdPill').innerHTML = pill;
    el.innerHTML = `<span class="dot ${dot}" aria-hidden="true"></span><span class="sr">${dot === '' ? '감시 중' : dot === 'coral' ? '확인 멈춤' : S.phase === 'ready' && !live().late && allPaused() ? '' : '늦음'}</span><span class="live-long">${long}</span><span class="live-short">${short}</span>`;
    const ready = S.phase === 'ready';
    $('#tabs').hidden = !ready;
    const cur = S.tab === 'product' || S.tab === 'adhoc' ? 'home' : S.tab;
    document.querySelectorAll('.tab').forEach((x) => {
      if (x.dataset.go === cur) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current');
    });
    const unread = ready ? inboxUnread() : 0;
    $('#inboxCnt').hidden = !unread;
    $('#inboxCnt').textContent = unread > 99 ? '99+' : String(unread);
    $('#oldView').hidden = S.phase === 'lock' || S.phase === 'loading';
    const out = [];
    const ban = (title, sub, btn, cls, icon) => `<div class="banner ${cls || ''}" role="status">${ico(icon || 'alert')}<div><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>${btn || ''}</div>`;
    if (ready) {
      const b = B(), st = live(), t = now();
      const waiting = S.sent.filter((r) => !C.QUIET.includes(r.type) && stOf(r).st === 'sent');
      if (st.late) {
        if (waiting.length) {
          // 앱 꺼짐 띠(디자인 5-1): 늦음 띠와 합쳐 하나로
          const list = waiting.slice(-3).reverse().map((r) => `<li>${esc(whatOf(r))} · 보냄 · ${esc(ago(r.at, t))}</li>`).join('');
          out.push(`<div class="banner" role="status">${ico('alert')}<div><b>폰이 ${esc(RV.dur(st.age))}째 결과를 안 올렸어요</b><span>보낸 명령은 앱이 켜지면 처리해요${isIos() ? ' · 아이폰은 앱을 열면 처리해요' : ''}</span><ul>${list}</ul></div><button class="btn btn-text btn-sm" data-act="cmds">모두 보기</button></div>`);
        } else {
          const head = `폰이 ${clock(b.made, t)} 뒤로 결과를 올리지 않았어요(${ago(b.made, t)}). 아래는 그때 기준이에요.`;
          out.push(ban(esc(head), st.day ? '하루가 넘어 팔린 매물이 섞여 있을 수 있어요.' : '폰이 켜져 있는지, 앱의 결과 올리기가 켜져 있는지 확인해 주세요.'));
        }
      }
      // 0.8.7: 묶음이 커서 앱이 줄을 줄여 올렸으면(앱 WebBundle.trim — 글은 앱이 만든 그대로)
      if (b.trimmed && str(b.trimmed.text)) out.push(ban(esc(b.trimmed.text)));
      if (S.ro) out.push(ban('지금 토큰은 읽기만 돼요', "웹에서 바꾸려면 '읽기 + 이슈 쓰기' 토큰으로 바꿔 주세요. 보기는 그대로 돼요.", '<button class="btn btn-sm" data-act="retok">토큰 바꾸기</button>', '', 'key'));
      if (b.cmdLock && b.cmdLock.until > t) out.push(ban('앱이 웹 명령 받기를 잠시 멈췄어요', esc(str(b.cmdLock.why) || '열 수 없는 명령이 많이 왔어요 — GitHub 에서 웹 토큰을 지우고 새로 만들어 주세요')));
      if (b.stall && typeof b.stall === 'object') out.push(ban(esc(b.stall.title), esc(b.stall.text)));
      // 알림 띠(0.8.4 T11): 앱이 띠 글(notifBanner)을 보내면 그대로 — '모름'(확인하지 못함)도 띠. 옛 묶음은 꺼짐만
      if (str(b.notifBanner)) out.push(ban(esc(b.notifBanner), str(b.notifLine) && str(b.notifLine) !== str(b.notifBanner) ? esc(str(b.notifLine).replace(str(b.notifBanner), '').replace(/^\s*—\s*/, '')) : ''));
      else if (b.notifOn === false) out.push(ban('폰 알림이 꺼져 있어요 — 꿀매가 떠도 폰이 울리지 않아요. 폰 설정에서 켜 주세요'));
      for (const m of arr(b.markets)) {
        if (m && m.bad) out.push(ban(esc(m.banner || `${MARKET[m.m] || ''} 확인이 막힌 것 같아요`), esc(str(m.bannerSub) || m.text), '<button class="btn btn-sm" data-go="settings">수집 상태 보기</button>'));
      }
      const fp = b.focusPlan;
      if ((S.tab === 'home') && fp && arr(fp.ids).length && fp.until > t) {
        const names = arr(fp.ids).map((id) => (prod(id) || {}).name).filter(Boolean).join(' · ');
        out.push(ban(`집중 감시 중 · ${esc(names)}`, `${esc(fp.everyMin)}분마다 확인해요 · ${esc(clock(fp.until, t))}까지 · 누르면 설정`, '<button class="btn btn-text btn-sm" data-go="settings">설정</button>', 'brand', 'target'));
      }
    }
    $('#banners').innerHTML = out.join('');
  }

  /* =====================================================================
   * 홈 (C-1)
   * ===================================================================== */
  function recentList() {
    return arr(B() && B().recent).filter((q) => typeof q === 'string' && q.trim() && !S.recentHidden.has(q) && !S.recentHidden.has('*')).slice(0, 10);
  }
  function searchBlock(activeQ) {
    const t = now();
    const u = C.adhocUse(B(), S.sent, t);
    const cached = S.searchText.trim() && C.adhocCached(B(), S.searchText, t);
    const chips = recentList();
    return `<form class="searchrow" role="search" id="searchForm">
        <label class="search">${ico('search')}<span class="sr">세 마켓 한 번에 찾기</span><input type="search" id="q" autocomplete="off" placeholder="세 마켓 한 번에 찾기 (쉼표로 여러 표기)" value="${esc(S.searchText)}"></label>
        <button class="btn btn-fill" type="submit" id="qGo"${dis(!S.searchText.trim() || (u.full && !cached))}${locked() && !cached ? ` title="${esc(lockWhy())}"` : ''}>찾기</button>
      </form>
      <div class="recent">${chips.length ? '<span class="lbl">최근</span>' : ''}
        ${chips.map((c) => `<span class="rchip${c === activeQ ? ' on' : ''}"><button class="rq" data-act="recentGo" data-q="${esc(c)}">${esc(c)}</button><button class="x" data-act="recentDel" data-q="${esc(c)}" aria-label="'${esc(c)}' 검색 기록 지우기">${ico('x')}</button></span>`).join('')}
        ${chips.length ? `<button class="btn btn-text gray btn-sm" data-act="recentClear"${lk()}>지우기</button>` : ''}
        <span class="quota${u.full ? ' full' : ''}" id="quota">${u.full ? `1시간에 ${u.limit}번까지예요 — ${u.waitMin}분 뒤에` : `이번 1시간 ${u.used}/${u.limit}번`}</span>
      </div>
      <p class="under" id="qUnder"${cached ? '' : ' hidden'}>30분 안에 찾은 검색어라 모아 둔 결과로 바로 보여 드려요(횟수에 안 세요)</p>`;
  }
  function homeQueueText(p) {
    const hq = B() && B().homeQueue;
    if (!hq || !arr(hq.ids).includes(p.id)) return '';
    return `<p class="note brand">${ico('refresh')}새 동네로 다시 모으는 중 · ${esc(hq.done)}/${esc(hq.total)}</p>`;
  }
  function cardHTML(p, i, n) {
    const t = now();
    const removing = removingPid(p.id) && S.sent.find((r) => r.type === 'remove' && r.pid === p.id && ['sent', 'running', 'done'].includes(stOf(r).st));
    if (removing) {
      return `<article class="card ghost" aria-label="${esc(p.name)} 지우는 중"><div class="card-head"><span class="chip-name">${esc(p.name)}</span><span class="pill line">지우는 중</span></div>${cmdLine(removing) || '<div class="cmd" role="status">' + ico('clock') + '<span>지우는 중 · 보냈어요</span></div>'}</article>`;
    }
    if (isPaused(p)) return pausedCardHTML(p, i, n);
    const when = !(p.checkedAt > 0) ? '아직 확인 전' : late() ? `${clock(p.checkedAt, t)} 확인` : ago(p.checkedAt, t);
    const pend = pendingPid(p.id, ['edit', 'identify', 'unhideAll', 'excludeWord']);
    const head = `<div class="card-head"><div class="pills">
      <span class="chip-name">${esc(p.name)}</span>
      ${Number.isFinite(p.pct) ? `<span class="pill">꿀매 -${esc(p.pct)}%</span>` : ''}${pend ? chgPill : ''}${pausePill(p)}
      ${p.honey > 0 ? `<span class="pill honey">${ico('drop')}꿀매 ${esc(p.honey)}</span>` : ''}
      ${p.focus ? `<span class="pill brand" title="집중 감시 중">${ico('target')}<span class="sr">집중 감시 중</span></span>` : ''}
      ${isModel(p) && str(p.baseVariant) ? `<span class="pill">${esc(p.baseVariant)} 기준</span>` : ''}</div>
      <span class="when">${esc(when)} · ${esc(p.count || 0)}건</span>
      <button class="iconbtn" aria-haspopup="menu" aria-label="${esc(p.name)} 메뉴" data-act="menu" data-pid="${esc(p.id)}" data-i="${i}" data-n="${n}" id="menu-${esc(p.id)}">${ico('more')}</button></div>`;
    const rec = lastRec((r) => r.pid === p.id && ['edit', 'identify', 'check', 'move', 'unhideAll', 'excludeWord', 'pause'].includes(r.type));
    let body = '';
    const low = (p.state === 'ok' || p.state === 'unknown') ? findL(p, p.lowKey) : null;
    if (p.state === 'allCaution') body = `<p class="state-text ink2">${esc(p.stateCard)}</p>`;
    // 다시 내는 중(물건 정한 직후) · 다시 켠 뒤 기준을 잡는 중(R7 — stateSub '이번 확인은 알림 없이 기준만 잡아요')
    else if (p.state === 'rebase') body = `<div role="status"><p class="state-text" style="color:var(--brand-bright)">${esc(p.stateCard)}</p>${p.stateSub ? `<p class="facts">${esc(p.stateSub)}</p>` : ''}</div>`;
    else if (!low) body = `<p class="state-text muted">${esc(p.stateCard || '조건에 맞는 매물이 없어요')}</p>${gapsOf(p).some((g) => str(g.short)) ? gapRowHTML(p) : ''}`;
    else {
      body = `<div class="low" data-act="sheet" data-pid="${esc(p.id)}" data-key="${esc(low.key)}" tabindex="0" role="button" aria-label="지금 최저가 ${esc(low.title)} 판단 보기">${thumb(low)}<div style="min-width:0">
          <p class="ltitle">${esc(low.title)}</p>
          <div class="price-row"><span class="price">${esc(won(low.price))}</span>${badge(low.grade, true, low.key)}${p.change && !late() ? `<span class="chg ${p.change.dir === 'up' ? 'up' : 'down'}">${esc(p.change.text)}</span>` : ''}</div>
          <p class="meta" style="margin:2px 0 0">${esc(MARKET[low.m])} · ${esc(placeText(low.place))} · ${esc(ago(low.updated, t))}${soldMaybe()}</p>
        </div></div>
        ${arr(p.facts).length ? `<p class="facts">${facts(p.facts)}</p>` : ''}
        ${spark(p.spark, 28, 300) ? `<div style="height:28px">${spark(p.spark, 28, 300)}</div>` : ''}
        ${gapRowHTML(p)}
        ${vlows(p.variantLows) ? `<div class="lines">${vlows(p.variantLows, p.id)}</div>` : ''}
        ${p.cautionCard ? `<button class="note link" data-act="jump" data-pid="${esc(p.id)}" data-key="${esc(p.cautionKey || '')}">${esc(p.cautionCard)}</button>` : ''}
        ${p.nearText ? `<p class="facts">${esc(p.nearText)}</p>` : ''}`;
    }
    // 0.8.5: 카드 맨 아래 날 글 줄은 지움 — 못 받은 마켓은 마켓 줄 짧은 표시 + 까닭 창(옛 묶음(gaps 없음)만 예전처럼 한 줄)
    const note = !Array.isArray(p.gaps) && !Array.isArray(p.info) && arr(p.notes)[0] ? `<p class="facts">${esc(p.notes[0])}</p>` : '';
    const idPill = !confirmedOf(p) ? `<button class="pill brand" data-act="identify" data-pid="${esc(p.id)}"${lk()}>물건 정하기</button>` : '<span></span>';
    return `<article class="card ${p.honey > 0 ? 'has-honey' : ''}" aria-label="${esc(p.name)}">${head}${cmdLine(rec, { label: true })}${homeQueueText(p)}${body}${note}
      <div class="card-foot">${idPill}<button class="btn btn-text btn-sm" data-open="${esc(p.id)}">결과 전체 보기 ›</button></div></article>`;
  }
  // 잠시 끈 물건 카드(R7, 디자인 4-3) — 바탕 없음 · 실선 테두리 · 회색 이름표 · '잠시 꺼 둠 · {날짜}부터 · 기록은 그대로' · 다시 켜기 · ⋯.
  // 가격·등급·꿀골드·민트는 없어요(끈 뒤 값은 낡아서 '지금 최저가'가 아님). 몸 '결과 전체 보기'는 끌 때 결과
  function pausedCardHTML(p, i, n) {
    const day = C.pauseDay(Number(p.pausedAt) || now(), now());
    const rec = lastRec((r) => r.pid === p.id && r.type === 'pause');
    const busy = pausePending(p.id);
    return `<article class="card paused" aria-label="${esc(C.PAUSE.cardLabel(p.name, day))}"><div class="card-head">
      <span class="chip-name">${esc(p.name)}</span>${pausePill(p)}
      <button class="btn btn-text btn-sm" style="margin-left:auto" data-act="resume" data-pid="${esc(p.id)}" aria-label="${esc(p.name)} ${esc(C.PAUSE.resume)}"${lk() || dis(busy)}>${esc(C.PAUSE.resume)}</button>
      <button class="iconbtn" aria-haspopup="menu" aria-label="${esc(p.name)} 메뉴" data-act="menu" data-pid="${esc(p.id)}" data-i="${i}" data-n="${n}" id="menu-${esc(p.id)}">${ico('more')}</button></div>
      ${cmdLine(rec, { label: true })}
      <p class="facts">${esc(C.PAUSE.cardLine(day))}</p>
      <div class="card-foot"><span></span><button class="btn btn-text btn-sm" data-open="${esc(p.id)}">결과 전체 보기 ›</button></div></article>`;
  }
  // 웹에서 추가했는데 앱이 아직 만들지 않은 물건 — 자리 카드(점선)
  function ghostCards() {
    return S.sent.filter((r) => r.type === 'add' && showRec(r)).map((r) => {
      const s = stOf(r);
      if (s.row && s.row.pid && prod(s.row.pid)) return '';
      if (C.isBad(s.st) || s.st === 'done') {
        if (s.st === 'done' && !(s.row && s.row.why)) return '';
      }
      const n = namesFor(r);
      const name = n.card || C.firstAlt(n.q) || '새 물건';
      return `<article class="card ghost" aria-label="${esc(name)} 추가 보냄"><div class="card-head"><span class="chip-name">${esc(name)}</span><span class="pill line">웹에서 추가</span></div>
        ${cmdLine(r)}<p class="facts">앱이 만들면 세 마켓을 모은 뒤 여기에 지금 최저가가 보여요</p></article>`;
    }).join('');
  }
  function renderHome() {
    const b = B(), t = now();
    const feed = arr(b.feed).map((f) => {
      const p = prod(f.pid), hit = p ? anyListing(f.key) : null, l = findL(p, f.key) || (hit && hit.l) || f.listing;
      if (!p || !l) return '';
      const fresh = f.fresh && !late();
      return `<div class="feed-row ${fresh ? 'fresh' : ''}" data-act="sheet" data-pid="${esc(p.id)}" data-key="${esc(l.key)}" tabindex="0" role="button">${thumb(l)}
        <div style="min-width:0"><div class="top-line"><span class="chip-name">${esc(p.name)}</span>${fresh ? '<span class="pill brand">새로</span>' : ''}<span class="meta">${esc(ago(f.at, t))}</span></div>
        <p class="ltitle" style="margin-top:8px;font-weight:600">${esc(l.title)}</p>
        <div class="price-row" style="margin-top:4px"><span class="price" style="font-size:var(--fs-price-sm)">${esc(won(l.price))}</span>${badge(l.grade, true, l.key)}</div>
        <p class="meta" style="margin:4px 0 0">${esc(l.grade ? l.grade.why : '')} · ${esc(MARKET[l.m])}</p></div></div>`;
    }).join('');
    const ps = prods();
    const ghosts = ghostCards();
    const wait = C.checkAllWait(b, S.sent, t);
    const allRec = lastRec((r) => r.type === 'check' && r.all);
    // 잠시 끈 물건(R7)은 켜 둔 카드 아래 '잠시 끈 물건 n' 묶음(같은 section 안 — 디자인 4-3)
    const onPs = ps.filter((p) => !isPaused(p)), offPs = ps.filter(isPaused);
    const offBlock = offPs.length ? `<h2 class="sec-title" style="margin-top:20px">${esc(C.PAUSE.sectionTitle(offPs.length))}</h2><p class="sec-sub" style="margin-bottom:12px">${esc(C.PAUSE.sectionSub)}</p>
        <div class="cards">${offPs.map((p) => cardHTML(p, ps.indexOf(p), ps.length)).join('')}</div>` : '';
    const noneOn = !onPs.length && offPs.length && !ghosts ? `<p class="muted">${esc(C.PAUSE.noneOn)}</p>` : '';
    const cards = ps.length || ghosts ? `${noneOn}${onPs.length || ghosts ? `<div class="cards">${onPs.map((p) => cardHTML(p, ps.indexOf(p), ps.length)).join('')}${ghosts}</div>` : ''}${offBlock}`
      : `<div class="empty-home"><h2 class="sec-title">지켜볼 물건이 아직 없어요</h2><p class="sec-sub">물건을 추가하면 레이더가 세 마켓의 최저가를 계속 지켜보다가 진짜 꿀매가 뜨면 알려 드려요.</p>
         <button class="btn btn-fill" data-act="add"${lk()}>${ico('plus')}물건 추가하기</button></div>`;
    return `${searchBlock('')}
      <div class="home ${day() ? 'stale-day' : ''}">
      <section aria-labelledby="hTitle">
        <div class="home-head"><div class="grow"><h1 class="sec-title" id="hTitle">${late() ? '그때 최저가' : '지금 최저가'}</h1>
        <p class="sec-sub">같은 물건 · 3사 최저가 · 뜨면 바로</p></div>
        <button class="btn" data-act="checkAll"${locked() || wait > 0 ? ` disabled title="${esc(wait > 0 ? `${wait}분 뒤에 다시 할 수 있어요` : lockWhy())}"` : ''}>${ico('refresh')}지금 모두 확인</button>
        <button class="btn btn-fill" data-act="add"${lk()}>${ico('plus')}물건</button></div>
        ${wait > 0 ? `<p class="under" style="text-align:right">${esc(wait)}분 뒤에 다시 할 수 있어요</p>` : ''}
        ${allRec ? cmdLine(allRec, { boxed: true, label: true }) : ''}
        ${cards}
      </section>
      <aside aria-labelledby="fTitle">
        <h2 class="sec-title" id="fTitle">새로 뜬 꿀매</h2>
        <p class="sec-sub" style="margin-bottom:12px">꿀매 기준을 넘은 매물이 처음 보인 순서예요(3일)</p>
        <div class="feed">${feed || '<p class="muted">아직 새 꿀매가 없어요. 레이더가 계속 지켜보고 있어요.</p>'}</div>
      </aside></div>`;
  }

  /* =====================================================================
   * 결과 화면 공통 (C-2 · C-3)
   * ===================================================================== */
  const AREA_LABEL = { all: '전체', near: '가까운 동네만', 3: '3km 안', 5: '5km 안', 10: '10km 안', 20: '20km 안' };
  const SORT_LABEL = { low: '싼 순', seen: '처음 본 순', near: '가까운 순' };
  function variantFor(id) {
    if (S.vpid !== id) { S.vpid = id; S.variant = ''; S.cond = ''; S.mkSel = ''; S.allDaangn = false; }
    return S.variant;
  }
  const mkObj = () => (S.mkSel ? { j: S.mkSel === 'j', d: S.mkSel === 'd', b: S.mkSel === 'b' } : { j: true, d: true, b: true });
  // 매물 줄 재료: 그냥 검색은 근처 밖 당근 줄을 앱 기본 보기·'전체 보기'대로 거른 것(0.8.6 W-1), 저장한 물건은 그대로
  function rowsOf(src, id) {
    if (!String(id || '').startsWith('adhoc:')) return listOf(src);
    variantFor(id); // 다른 검색으로 옮겼으면 '전체 보기'부터 풀고
    return RV.daangnFar(src, S.allDaangn).rows;
  }
  function visibleRows(list, id) {
    const b = B();
    return RV.filterListings(list, { mk: mkObj(), area: b.base ? S.area : 'all', withUnknown: S.withUnknown, q: S.q, sort: S.sort, variant: variantFor(id), cond: S.cond });
  }
  function marketChips() {
    return `<div class="chiprow" role="radiogroup" aria-label="마켓"><button class="mchip all" role="radio" aria-checked="${!S.mkSel}" data-act="mk" data-m="">전체</button>${['j', 'd', 'b'].map((m) => `<button class="mchip ${m}" role="radio" aria-checked="${S.mkSel === m}" data-act="mk" data-m="${m}"><span class="mk mk-${m}" aria-hidden="true">${MARK[m]}</span>${MARKET[m]}</button>`).join('')}</div>`;
  }
  function chipRows(all, f) {
    const vchips = RV.variantChips(all);
    // 칩 글 = '이름 건수'(대표 결정 2 — 모델·변형 둘 다, 디자인 G-1: 이름 600 · 건수 400, 색은 같음). '모델 모름'은 늘 맨 뒤(G-2)
    const vn = RV.variantCounts(all);
    const anyNew = all.some((l) => l && l.unopened);
    let out = '';
    if (vchips.length >= 2 || anyNew) {
      out += `<div class="chiprow">${vchips.length >= 2 ? vchips.map((v) => `<button class="cchip vchip" aria-pressed="${v === f.variant}" data-act="variant" data-v="${esc(v)}"><span>${esc(v)} <span class="vn">${esc(vn.get(v) || 0)}</span></span></button>`).join('') + '<span class="gap"></span>' : ''}
        <button class="cchip" aria-pressed="${S.cond === 'new'}" data-act="cond" data-c="new">미개봉</button><button class="cchip" aria-pressed="${S.cond === 'used'}" data-act="cond" data-c="used">중고</button></div>`;
    }
    if (B().base) {
      out += `<div class="chiprow" role="radiogroup" aria-label="지역">${RV.AREAS.map((a) => `<button class="cchip" role="radio" aria-checked="${S.area === a}" data-act="area" data-a="${a}">${AREA_LABEL[a]}</button>`).join('')}
        ${S.area !== 'all' ? `<span class="gap"></span><button class="cchip" aria-pressed="${S.withUnknown}" data-act="withUnknown">지역 모르는 매물도 함께 보기</button>` : ''}</div>`;
    } else if (all.some((l) => l && (l.m === 'j' || l.m === 'b'))) {
      // 앱 Nearby.BLANK_LINE 과 같은 글(R8 — 번개장터도 동네를 앎)
      out += '<p class="info">설정에서 내 동네를 정하면 가까운 중고나라·번개장터 매물을 볼 수 있어요</p>';
    }
    return out;
  }
  function toolsRight(ns) {
    return `<span class="webonly">웹만</span><label class="sel"><span class="sr">정렬</span><select id="fSort">${['low', 'seen', 'near'].map((s) => `<option value="${s}"${S.sort === s ? ' selected' : ''}>${SORT_LABEL[s]}</option>`).join('')}</select></label>
      <label class="sr" for="fQ">결과 안에서 찾기</label><input class="find" id="fQ" type="search" placeholder="결과 안에서 찾기" value="${esc(S.q)}"><button class="btn btn-sm" data-act="csv" data-ns="${esc(ns)}">CSV</button>`;
  }
  // R12 모델 물건: 묶음 term 'model'(앱이 넓은 검색어를 모델로 나눔). 다섯 갈래('variant')·나누지 않음(null)은 지금 그대로
  const isModel = (src) => !!src && src.term === 'model';
  const AUTO_SPLIT_TEXT = '모델을 제목 낱말로 자동으로 나눴어요';
  // 매물 줄 꼬리표(디자인 4-2·G-4, 앱 variantTag): 모델 물건은 '모델 모름'은 늘, 기준이 아닌 모델은 이름만. 다섯 갈래는 '변형 Ti'(웹 2판 그대로)
  function vtagOf(l, ctx) {
    if (!ctx.vtag || !l.variant) return '';
    if (ctx.model) return RV.isUnknownModel(l.variant) ? l.variant : (l.variant !== ctx.base ? l.variant : '');
    return l.variant !== ctx.base ? `변형 ${l.variant}` : '';
  }
  // 매물 줄(웹 2판 줄 + ☆·아님 단추) — 줄 누름 = 판단 창, ↗ = 원 매물
  function rowHTML(l, ctx) {
    const t = now(), g = l.grade, p = ctx.p;
    // 숨기는 명령(이 매물 아님 · 사기 같아요 · 0.8.7 그냥 검색 이 매물 아님)을 보냈으면 앱 결과가 오기까지 접어 둠 — 앱이 처리하면 묶음에서 그 줄이 빠짐
    const at = p ? { pid: p.id } : ctx.adhoc && ctx.q ? { q: ctx.q } : null;
    const hideRec = at ? lastHideOf(at, l.key) : null;
    if (hideRec) {
      const st = stOf(hideRec).st;
      if (st !== 'failed' && st !== 'stale' && st !== 'conflict') {
        return `<li class="folded" role="status">${esc(hideRec.type === 'scam' ? RV.SCAM.snack : RV.SCAM.hideSnack)}${st === 'sent' ? '<span class="muted"> · 보냈어요</span>' : st === 'running' ? '<span class="muted"> · 앱이 하는 중</span>' : ''}<button class="btn btn-text" data-act="unhideRow" data-id="${esc(hideRec.id)}" data-pid="${esc(p ? p.id : '')}" data-key="${esc(l.key)}"${lk()}>되돌리기</button></li>`;
      }
    }
    const unhiding = at && S.sent.some((r) => isUnhideOf(r, at, l.key) && C.isOpen(stOf(r).st));
    // 0.8.7 앱 = 웹(앱 결과 줄 ListingRow): 판정 이유 글 줄 없이 배지만 — 아래 줄은 변형·모델 꼬리표 · 미개봉 · 가게 · 같은 글(앱 RowText.dupTag 글),
    // 셋째 줄은 '흥정 신호 · …'(앱 RowText.haggleLine). 동네·때는 넓은 화면은 칸, 좁은 화면은 아래 줄(앱과 같은 차례). 옛 묶음 ⚠(사유 없음)만 지금처럼 why 한 줄
    // 앱 0.9.0 사진 거르기: 앱 결과 줄과 같은 차례(변형 꼬리표 다음 '닮음 n%')
    const tags = [vtagOf(l, ctx), Number.isInteger(l.look) ? `닮음 ${l.look}%` : '', l.unopened ? '미개봉' : '', l.shop ? '가게' : '', str(l.dupText) || (l.dups > 0 ? `같은 글 ${l.dups}개 더` : '')].filter(Boolean);
    const hag = str(l.haggle) || (l.news ? `흥정 신호 · ${l.news}` : '');
    const hagLine = hag ? `<p class="rs hag">${esc(hag)}</p>` : '';
    const sub = (g && g.k === 'caution' && !RV.reasonsOf(g) ? `<p class="rs why">${esc(g.why)}</p>` : '')
      + (tags.length ? `<p class="rs">${tags.map(esc).join(' · ')}</p>` : '') + hagLine;
    const where = placeText(l.place);
    const unknown = RV.isUnknown(l.place);
    const sub2 = ctx.sub2 || sub;
    const bdg = ctx.ended ? '<span class="badge b-plain">끝남</span>' : badge(g, false, l.key);
    const starOn = !!(l.star || ctx.star);
    const starPend = S.sent.some((r) => r.type === 'star' && r.key === l.key && C.isOpen(stOf(r).st));
    const actions = ctx.noActs ? '' : `<span class="ra">
        <button class="iconbtn ${starPend ? 'pending' : starOn ? 'on' : ''}" data-act="star" data-key="${esc(l.key)}" data-pid="${esc(p ? p.id : '')}" data-on="${starOn ? 0 : 1}" aria-label="${esc(l.title)} ${starOn ? RV.STAR.remove : RV.STAR.add}"${lk()}>${ico('star', starOn && !starPend ? 'fill' : '')}</button>
        ${p && !isPaused(p) ? `<button class="notbtn" data-act="hide" data-key="${esc(l.key)}" data-pid="${esc(p.id)}" aria-label="${esc(l.title)} 이 매물 아님"${lk()}>${ico('eyeoff')}아님</button>`
          : !p && ctx.adhoc && ctx.q ? `<button class="notbtn" data-act="aHide" data-key="${esc(l.key)}" data-q="${esc(ctx.q)}" aria-label="${esc(l.title)} 이 매물 아님"${lk()}>${ico('eyeoff')}아님</button>` : ''}
        <a class="iconbtn" ${ext(l)} aria-label="${esc(l.title)} 원 매물 새 창에서 열기" data-act="opened" data-key="${esc(l.key)}" data-pid="${esc(p ? p.id : '')}">${ico('ext')}</a></span>`;
    return `<li class="row" id="r-${esc(l.key)}" tabindex="0" data-act="sheet" data-key="${esc(l.key)}" data-pid="${esc(p ? p.id : '')}" data-adhoc="${ctx.adhoc ? 1 : ''}">
      ${thumb(l, 'sm')}
      <div class="rmain" style="min-width:0"><p class="rt"${ctx.ended ? ' style="color:var(--ink3)"' : ''}>${starOn ? ico('star', 'fill') + '<span class="sr">관심 매물 </span>' : ''}${esc(l.title)}</p>${unhiding ? `<p class="rs">${p ? '되돌리는 중 · 다음 확인 뒤 다시 보여요' : '되돌리는 중'}</p>` : sub2}
        <div class="compact"><span class="rp2">${esc(won(l.price))}</span>${bdg}<span class="meta">${esc([where, ago(l.updated, t)].filter(Boolean).join(' · '))}${soldMaybe()}</span></div></div>
      <span class="rb">${bdg}</span>
      <span class="rp">${esc(won(l.price))}</span>
      <span class="rm">${mkMark(l.m, true)}${esc(MARKET[l.m])}</span>
      <span class="rw ${unknown ? 'unknown' : ''}" ${l.place && l.place.rough && !unknown ? 'title="판매 동네 가운데까지 어림 거리예요"' : ''}>${esc(where)}</span>
      <span class="rn">${esc(ago(l.updated, t))}</span>
      ${actions}
    </li>`;
  }
  // 명령이 어느 물건(pid)·그냥 검색(q) 것인가 — 그냥 검색어는 보낸 내용(S.plain)에서(slim 엔 검색어를 두지 않음)
  const qOf = (r) => str((S.plain[r.id] || {}).q);
  function sameWhere(r, w) {
    if (!r) return false;
    if (w.pid) return r.pid === w.pid;
    return !r.pid && !!qOf(r) && C.norm(qOf(r)) === C.norm(w.q);
  }
  // 되돌리기 명령인가: unhide(물건) · adhocHide off(그냥 검색) · unscam(되돌릴 사기 같아요 명령 ref 가 이 자리)
  function isUnhideOf(r, w, key) {
    if (r.key !== key) return false;
    if (r.type === 'unscam') return sameWhere(S.sent.find((x) => x.id === r.ref), w);
    if (r.type === 'unhide') return !!w.pid && r.pid === w.pid;
    return r.type === 'adhocHide' && r.on === false && sameWhere(r, w);
  }
  // 이 매물을 숨긴 마지막 명령(이 매물 아님 · 사기 같아요 · 그냥 검색 이 매물 아님). 그 뒤 되돌리기·취소가 있으면 null
  function lastHideOf(w, key) {
    for (let i = S.sent.length - 1; i >= 0; i--) {
      const r = S.sent[i];
      if (r.key !== key) continue;
      if (isUnhideOf(r, w, key)) return null;
      const hides = (r.type === 'hide' && !!w.pid) || r.type === 'scam' || (r.type === 'adhocHide' && r.on !== false);
      if (!hides || !sameWhere(r, w)) continue;
      if (stOf(r).st === 'cancel') return null;
      return r;
    }
    return null;
  }
  function heroBox(x, low, label, cautionLine, cautionKey, model) {
    const t = now(), p = x.p;
    // 0.8.7 앱 = 웹(앱 HeroCard): 이름표 · 제목 · 가격 + 배지 · '마켓 · 동네 · 올린 때' · 판정 이유(판정 보류는 안 씀) · 시세 막대. ▼▲·목표가 줄은 홈 카드·판단 창에서
    const starOn = !!low.star;
    const starPend = S.sent.some((r) => r.type === 'star' && r.key === low.key && C.isOpen(stOf(r).st));
    const pend = p ? (pendingPid(p.id, ['edit', 'identify', 'unhideAll', 'excludeWord']) || S.sent.some((r) => (r.type === 'hide' || r.type === 'scam') && r.pid === p.id && C.isOpen(stOf(r).st)))
      // 0.8.7 그냥 검색: 숨김·빼기 단어·사기 같아요를 앱이 다시 셀 때까지 '바꾸는 중'
      : x.a && S.sent.some((r) => ['adhocHide', 'adhocWord', 'scam'].includes(r.type) && sameWhere(r, { q: str(x.a.q) }) && C.isOpen(stOf(r).st));
    const bar = C.priceBar(low.price, low.grade && low.grade.ref);
    const rbar = bar ? `<div class="rbar" role="img" aria-label="시세 막대: 이 매물 ${esc(man(low.price))}, 시세의 절반 ${esc(man(bar.lo))}, ${esc(bar.label)} 시세 ${esc(man(bar.med))}">
        <span class="tick" style="left:0%">시세의 절반 ${esc(won(bar.lo))}</span><span class="tick" style="left:${(bar.medFrac * 100).toFixed(1)}%">${esc(bar.label)} 시세 ${esc(won(bar.med))}</span><span class="me" style="left:${(bar.item * 100).toFixed(1)}%"></span></div>` : '';
    return `${cautionLine ? `<button class="note link" style="margin:0 0 8px" data-act="jump" data-pid="${esc(p ? p.id : '')}" data-key="${esc(cautionKey || '')}">${esc(cautionLine)}</button>` : ''}
      <section class="box" aria-label="${esc(label)}"><p class="box-label plain">${esc(label)}${pend ? chgPill : ''}</p>
      <div class="hero">${thumb(low, 'lg')}<div style="min-width:0" data-act="sheet" data-key="${esc(low.key)}" data-pid="${esc(p ? p.id : '')}" data-adhoc="${x.adhoc ? 1 : ''}" class="hclick">
          <p class="ltitle">${esc(low.title)}</p>
          <div class="price-row" style="margin-top:8px"><span class="price">${esc(won(low.price))}</span>${badge(low.grade, false, low.key)}</div>
          <p class="meta" style="margin:4px 0 0">${esc([MARKET[low.m], placeText(low.place), ago(low.updated, t)].filter(Boolean).join(' · '))}</p>
          ${model && low.grade && low.grade.k === 'unknown' && low.price > 0 ? `<p class="note" style="margin-top:8px;color:var(--ink3)">${esc(model)} · 매물이 적어 판정 보류</p>`
            : low.grade && low.grade.why && low.grade.k !== 'unknown' ? `<p class="note${low.grade.k === 'honey' ? ' honey' : ''}" style="margin-top:8px">${esc(low.grade.why)}</p>` : ''}
          ${rbar}
        </div>
        <div class="hstar"><button class="iconbtn ${starPend ? 'pending' : starOn ? 'on' : ''}" data-act="star" data-key="${esc(low.key)}" data-pid="${esc(p ? p.id : '')}" data-on="${starOn ? 0 : 1}" aria-label="${starOn ? RV.STAR.remove : RV.STAR.add}"${lk()}>${ico('star', starOn && !starPend ? 'fill' : '')}</button></div></div>
      <div class="hero-bottom"><span class="meta">${day() ? '<span class="sold-maybe">하루가 넘었어요 — 팔렸을 수 있어요</span>' : '원 매물에서 사요 — 거래는 마켓 앱에서'}</span>
        <a class="btn btn-sm" ${ext(low)} data-act="opened" data-key="${esc(low.key)}" data-pid="${esc(p ? p.id : '')}">원 매물 열기 ${ico('ext')}<span class="sr">새 창에서 열려요</span></a></div></section>`;
  }
  // x = { id, p(저장한 물건)|null, a(그냥 검색)|null, name, src(물건 꼴) }
  function listTab(x) {
    const src = x.src, all = rowsOf(src, x.id), b = B();
    const f = visibleRows(all, x.id);
    const label = late() ? '그때 최저가' : '지금 최저가';
    // 그냥 검색 '전체 보기'로 근처 밖 당근 줄을 넣었으면 지금 최저가도 그 줄에서 다시 골라요(앱 ResultsScreen 과 같게 — 0.8.6 W-1)
    const far = x.a ? RV.daangnFar(x.a, S.allDaangn) : null;
    const chipped = !!S.mkSel || !!f.variant || f.area !== 'all' || !!f.cond || !!(far && far.has && S.allDaangn);
    // 잠시 끈 물건(R7)은 지금 최저가 칸을 그리지 않아요 — 맨 위 띠가 '끌 때 결과'임을 알림(앱 결과 화면과 같음)
    const off = src.state === 'paused';
    const picked = chipped && src.state !== 'rebase' && src.state !== 'pending' && !off
      ? RV.screenHero(f.heroRows, { name: x.name, chip: f.variant, base: src.baseVariant, market: S.mkSel, term: src.term, held: src.held, mixed: src.mixedAll })
      : null;
    const low = picked ? picked.hero : (src.state === 'ok' || src.state === 'unknown') ? findL(src, src.lowKey) : null;
    const cautionLine = picked ? picked.line : src.cautionPage;
    const cautionKey = picked ? picked.cautionKey : src.cautionKey;
    // 모델 물건(R12 디자인 4-4·G-6): 이름표 뒤에 기준 모델(모델 칩을 골랐으면 그 모델) — 다섯 갈래 변형은 그대로
    const model = isModel(src);
    const heroModel = model ? ((f.variant && !RV.isUnknownModel(f.variant) ? f.variant : '') || str(src.baseVariant)) : '';
    let hero;
    if (low) hero = heroBox(x, low, heroModel ? `${label} · ${heroModel}` : label, cautionLine, cautionKey, heroModel);
    else if (picked) hero = `<section class="box"><p class="box-label plain">${label}</p>${picked.line ? `<p class="note" style="font-size:var(--fs-body-lg)">${esc(picked.line)}</p>` : `<p class="muted" style="margin:0">${esc(f.heroRows.length ? '믿을 만한 매물이 아직 없어요' : '조건에 맞는 매물이 없어요.')}</p>`}</section>`;
    else if (src.state === 'allCaution') hero = `<section class="box"><p class="box-label plain">${label}</p><p class="note" style="font-size:var(--fs-body-lg)">${esc(src.statePage)}</p></section>`;
    else if (src.state === 'rebase') hero = `<p class="info brand">${esc(src.statePage)}</p>${src.stateSub ? `<p class="info">${esc(src.stateSub)}</p>` : ''}`;
    else if (off) hero = '';
    else hero = `<section class="box"><p class="box-label plain">${label}</p><p class="muted" style="margin:0">${esc(src.statePage || '조건에 맞는 매물이 없어요.')}</p></section>`;

    // 끈 물건은 조건을 바꾸는 단추(고치기·내용까지 보기·보이기·물건 정하기)를 그리지 않아요 — 다시 켠 뒤에
    const p = off ? null : x.p, cfg = x.p && x.p.cfg;
    const dropped = (x.p || x.a || {}).dropped || {};
    const areaOn = b.base && f.area !== 'all';
    const lines = [];
    // 그냥 검색 당근 근처 줄(앱 CardCore.daangnNearLine — 글은 묶음 nearby.lines 그대로). 앱 기본 보기가 근처만일 때만(앱 결과 화면과 같게).
    // 0.8.6 W-1: 근처 밖 줄이 실렸으면 누르면 진짜로 줄이 바뀌어요. 옛 묶음(줄 없음)이면 단추 없이 '앱에서 전체 보기' 안내만
    // 0.8.6 수집·매칭: 앱 기본이 당근 전체(nearOnly false)여도 같은 줄 — S.allDaangn 은 '기본 보기 뒤집기'(앱 ResultsScreen flipDaangn)
    if (x.a && x.a.nearby && Number(x.a.nearby.total) > Number(x.a.nearby.near)) {
      const nb = x.a.nearby;
      const ln = arr(nb.lines);
      if (far.has) {
        const showAll = !far.hide;
        const text = (showAll ? str(ln[1]) : str(ln[0])) || RV.daangnNearLine(Number(nb.total), Number(nb.near), showAll);
        if (text) lines.push(`<button class="info brand link" data-act="allDaangn" aria-pressed="${S.allDaangn}">${esc(text)}</button>`);
        const carried = arr(x.a.listings).filter((l) => l && l.far === true).length;
        const farN = Number(nb.total) - Number(nb.near);
        if (showAll && far.nearOnly && carried < farN) lines.push(`<p class="info">근처 밖 당근 ${esc(farN)}건 중 싼 ${esc(carried)}건만 웹에 실었어요 · 나머지는 앱에서 봐요</p>`);
      } else if (far.nearOnly) {
        lines.push(`<p class="info">당근 ${esc(nb.total)}건 중 내 동네 근처 ${esc(nb.near)}건만 실렸어요 · 앱에서 전체 보기</p>`);
      }
    }
    if (x.a && x.a.ask) lines.push(`<p class="info">이 검색은 ${esc(x.a.ask.v)} 매물이 훨씬 많아요(${esc(x.a.ask.n)}건 · 기본 ${esc(x.a.ask.b)}건) · ${esc(x.a.ask.v)} 칩을 누르면 ${esc(x.a.ask.v)} 최저가를 봐요</p>`);
    // '모델을 제목 낱말로 자동으로 나눴어요'(디자인 4-3·G-5, 앱 AutoSplitLine): 저장한 물건 = '고치기'(물건 정하기 '모델' 칸), 그냥 검색 = 안내만(대표 결정 3)
    if (model && src.modelSource === 'auto') {
      lines.push(x.a ? `<p class="info">${esc(AUTO_SPLIT_TEXT)} · 지켜보기에 넣으면 고칠 수 있어요</p>`
        : `<p class="info">${esc(AUTO_SPLIT_TEXT)}${p ? `<button class="btn btn-text" data-act="identifyModels" data-pid="${esc(p.id)}"${lk()}>고치기</button>` : ''}</p>`);
    }
    // R-1 후속: 값이 섞여 판정 보류인 사람 모델 — 모델 칩 아래 회색 한 줄(앱 Models.mixedChipLine, 칩이 보일 때만)
    if (model && src.held && src.held.chip && RV.variantChips(all).filter((v) => !RV.isUnknownModel(v)).length >= 2) lines.push(`<p class="info">${esc(src.held.chip)}</p>`);
    if (f.hiddenUnknown) lines.push(`<p class="info">지역 모름 ${esc(f.hiddenUnknown)}건은 숨겼어요 — '지역 모르는 매물도 함께 보기'를 켜면 보여요</p>`);
    let right;
    if (x.a) right = saveAdhocBtn(S.adhocQ);
    else if (off) right = '';
    else if (p && confirmedOf(p)) right = `<button class="btn btn-text btn-sm" data-act="identify" data-pid="${esc(p.id)}"${lk()}>물건 다시 정하기</button>`;
    else right = '<span class="muted" style="font-size:var(--fs-label)">레이더가 지켜보는 중</span>';
    const sumN = `${f.variant ? esc(f.variant) + ' ' : ''}매물 ${f.rows.length}건 · ${SORT_LABEL[S.sort] || '싼 순'}${areaOn ? ` <span class="muted">· ${AREA_LABEL[f.area]}${S.withUnknown && f.unknown ? `(지역 모름 ${f.unknown}건 포함)` : ''} · 기준 ${esc(b.base)}</span>` : ''}`;
    const sum = `<div class="sumline" role="status"><span class="n">${sumN}</span><span class="right">${right}${toolsRight(x.id)}</span></div>`;
    const band = p && !confirmedOf(p) ? `<div class="idband" data-act="identify" data-pid="${esc(p.id)}" role="button" tabindex="0"><div><b>어떤 물건인지 정해 주세요</b><span>다른 물건이 섞이면 최저가·시세가 틀려요</span></div><span class="go">물건 정하기 ›</span></div>` : '';
    // 검색어 확인·기본 거르기 줄(앱 MatchLine·BasicLine) — 저장한 물건은 단추가 조건 고치기 명령
    const info2 = [];
    // 그냥 검색은 묶음의 matchMode(0.8.6 기본 제목·내용 — 앱 Products.ADHOC_MATCH)
    const mm = cfg ? cfg.matchMode : (x.a && x.a.matchMode) || 'title';
    const pendMatch = p && S.sent.some((r) => r.type === 'edit' && r.pid === p.id && arr(r.fields).includes('matchMode') && C.isOpen(stOf(r).st));
    const pendBasic = p && S.sent.some((r) => r.type === 'edit' && r.pid === p.id && arr(r.fields).includes('basicFilter') && C.isOpen(stOf(r).st));
    // 뺀 것이 남은 것보다 많으면 눈에 띄게(앱 CardCore.matchLine·matchLoud, 0.8.6)
    const loud = mm !== 'content' && dropped.match > 0 && dropped.match > (Number.isFinite(dropped.kept) ? dropped.kept : all.length);
    if (mm !== 'content' && dropped.match > 0) info2.push(`<p class="info${loud ? ' brand' : ''}">${loud ? `제목에 검색어가 없는 매물이 더 많아요 — ${esc(dropped.match)}건은 뺐어요` : `제목이 검색어와 맞지 않는 ${esc(dropped.match)}건은 뺐어요`}${p ? (pendMatch ? chgPill : `<button class="btn btn-text" data-act="matchMode" data-pid="${esc(p.id)}" data-v="content"${lk()}>내용까지 보기</button>`) : ''}</p>`);
    else if (mm === 'content') info2.push(`<p class="info">당근 설명·사이트 검색 결과까지 보는 중${p ? (pendMatch ? chgPill : `<button class="btn btn-text" data-act="matchMode" data-pid="${esc(p.id)}" data-v="title"${lk()}>제목만</button>`) : ''}</p>`);
    const bf = cfg ? cfg.basicFilter !== false : true;
    if (bf && dropped.basic > 0) info2.push(`<p class="info">고장·부품용·박스만·대여 글 ${esc(dropped.basic)}건은 뺐어요${p ? (pendBasic ? chgPill : `<button class="btn btn-text" data-act="basic" data-pid="${esc(p.id)}" data-v="0"${lk()}>보이기</button>`) : ''}</p>`);
    else if (!bf) info2.push(`<p class="info">고장·부품용·박스만·대여 글도 보는 중${p ? (pendBasic ? chgPill : `<button class="btn btn-text" data-act="basic" data-pid="${esc(p.id)}" data-v="1"${lk()}>다시 빼기</button>`) : ''}</p>`);
    // 업자로 뺀 수(앱 CardCore.proLine, 0.8.6 C-10 — 전엔 조용히 뺐어요)
    if (Number(dropped.pro) > 0) info2.push(`<p class="info">번개장터 공식 셀러 글 ${esc(dropped.pro)}건은 뺐어요</p>`);
    // 가게 글(앱 CardCore.shopLine — 11/4 대표 위임 결정: 중고나라·번개장터 모두 빼지 않고 '가게' 표시만)
    const shopN = f.rows.filter((l) => l && l.shop).length;
    if (shopN > 0) info2.push(`<p class="info">가게 글 ${esc(shopN)}건(한 검색에 같은 판매자 글 3건 이상)도 '가게'로 표시해 보여요</p>`);
    const conds = arr(src.conds).length ? `<ul class="conds" aria-label="조건 요약">${src.conds.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '';
    const merged = Number(src.merged) > 0 ? `<p class="info">같은 글 ${esc(src.merged)}건을 한 줄로 묶었어요(여러 마켓·다시 올린 글)</p>` : '';
    // 날 글 줄: 0.8.5 부터 갈래가 된 글은 맨 위 줄로(gaps) — 갈래 아닌 안내(info)만. 옛 묶음(gaps·info 없음)은 notes 그대로
    const rawNotes = Array.isArray(src.gaps) || Array.isArray(src.info) ? arr(src.info) : arr(src.notes);
    const ledger = arr(src.ledger).length || rawNotes.length ? `<div class="ledger">${arr(src.ledger).map((l) => `<p class="note">${esc(l)}</p>`).join('')}${rawNotes.map((n) => `<p class="meta">${esc(n)}</p>`).join('')}</div>` : '';
    const rowsShown = low ? f.rows.filter((l) => l.key !== low.key) : f.rows;
    // 꼬리표 기준: 모델 물건은 앱처럼 고른 칩이 기준(칩 > 기준 모델), 다섯 갈래는 그대로
    const ctx = { p: x.p, adhoc: !!x.a, q: x.a ? str(x.a.q) : '', base: model ? ((f.variant && !RV.isUnknownModel(f.variant) ? f.variant : '') || str(src.baseVariant)) : (src.baseVariant || '기본'), vtag: true, model };
    const rows = f.rows.length ? `<ul class="rows" style="margin-top:16px">${rowsShown.map((l) => rowHTML(l, ctx)).join('')}</ul>`
      : (all.length ? `<p class="empty">거르기에 맞는 매물이 없어요 — <button class="btn btn-text" data-act="clearF">거르기 풀기</button></p>` : `<p class="empty">${esc(src.statePage || '조건에 맞는 매물이 없어요.')}</p>`);
    return `${gapTopHTML(src)}${marketChips()}${chipRows(all, f)}${lines.join('')}${sum}${band}${info2.join('')}${conds}${merged}${ledger}${hero}${rows}
      <p class="foot-hint">줄 끝 ${ico('star')}<span class="sr">별</span>로 ${esc(RV.STAR.add)} · '아님'으로 이 매물 빼기</p>
      <p class="foot">거리: 당근은 거래 위치까지, 중고나라·번개장터는 판매 동네 가운데까지 어림(≈)이에요. 동네를 모르는 매물은 '지역 모름'이에요.</p>`;
  }
  function priceTab(x) {
    const src = x.src;
    const c = src.cut || {};
    let cut = '';
    if (c.rebase) cut = `<p class="ref-big">${esc(c.rebase)}</p>`;
    else if (Array.isArray(c.rows)) cut = `<p class="ref-big">${esc(c.head)}</p>${c.rows.map((r) => `<div class="vcut ${r.hold ? 'hold' : ''}"><b>${esc(r.name)}</b><span>${esc(r.text)}</span></div>`).join('')}${c.unknown ? `<p class="hint">${esc(c.unknown)}</p>` : ''}`;
    else if (Array.isArray(c.single)) cut = `<p class="ref-big">${esc(c.single[0])}</p>${c.single[1] ? `<p class="meta" style="margin:4px 0 0;color:var(--ink2)">${esc(c.single[1])}</p>` : ''}`;
    const sp = spark(src.spark, 120, 800);
    // 0.8.4 T9: 그냥 검색이 지켜보는 같은 물건 시세를 빌렸으면 '지켜보는 {이름} 시세로 판정해요'(앱 시세 탭과 같은 자리 — 제목 바로 아래 Ink2)
    const basis = str(c.basis) ? `<p class="basis">${esc(c.basis)}</p>` : '';
    const judge = `<section class="box"><p class="box-label">꿀매 판정 기준</p>${basis}${cut}
      <p class="hint">기준가 순서: 판매완료(중고나라 90일) → 사라진 매물 → 30일 관측 → 지금 올라온 가격 · 5건 이상일 때만 써요</p>
      ${sp ? `<p class="box-label plain" style="margin-top:12px">최근 30일 최저가</p><div class="trend">${sp}</div><p class="meta" style="margin:4px 0 0">${esc(src.min30)}</p>` : (x.p && src.state !== 'empty' && src.state !== 'pending' ? '<p class="meta" style="margin:12px 0 0">추이 선은 하루 넘게 지켜본 뒤부터 그려요</p>' : '')}</section>`;
    const f = visibleRows(rowsOf(src, x.id), x.id);
    const s = C.priceStats(f.rows);
    // 모델 물건에서 칩을 안 고르면 모델이 섞인 중간값(디자인 4-6·G-12) — 웹 분포는 칩을 따라서 디자인 안내 글 그대로
    const mixed = isModel(src) && !f.variant;
    if (!s) return `${judge}<p class="empty">시세를 내기엔 매물이 적어요. 검색 결과가 4건 이상일 때 분포를 보여드려요.</p>`;
    const pos = (v) => Math.min(100, Math.max(0, v / s.max * 100)).toFixed(1);
    const dist = s.dists.map((d) => `<div class="drow"><span class="lab">${mkMark(d.m)}${esc(d.count)}건</span><div class="dtrack"><span class="q" style="left:${pos(d.q1)}%;width:${(pos(d.q3) - pos(d.q1)).toFixed(1)}%"></span><span class="md" style="left:${pos(d.median)}%"></span>${d.dots.map((v) => `<span class="pt" style="left:${pos(v)}%;background:var(--mk-${d.m})"></span>`).join('')}</div></div>`).join('');
    return `${judge}
      <div class="sum3"><div class="box"><p class="box-label">${mixed ? '시세 · 보통(중간값) · 모델 섞임' : '시세 · 보통(중간값)'}</p><p class="big">${esc(won(s.median))}</p>${mixed ? '<p class="hint" style="margin:0">모델 칩을 고르면 그 모델만 봐요</p>' : ''}<p class="hint">매물 절반이 ${esc(man(s.q1))}–${esc(man(s.q3))} 사이 · ${esc(s.count)}건 기준</p></div>
        <div class="box"><p class="box-label plain">최저가</p><p class="big">${esc(won(s.minL && s.minL.price))}</p><p class="hint">${esc(MARKET[s.minL && s.minL.m] || '')}</p></div>
        <div class="box"><p class="box-label plain">가장 비싼 매물</p><p class="big">${esc(won(s.maxL && s.maxL.price))}</p><p class="hint">${esc(MARKET[s.maxL && s.maxL.m] || '')}</p></div></div>
      <section class="box" style="margin-top:12px"><p class="box-label">마켓별 분포</p><div class="dist">${dist}</div>
        <div class="axis"><span>0</span><span>${esc(man(Math.round(s.max / 2)))}</span><span>${esc(man(s.max))}</span></div>
        <p class="hint">점 하나가 매물 하나예요. 굵은 선은 마켓별 중앙값, 옅은 띠는 매물 절반이 몰린 가격대예요. 너무 비싼 매물은 그래프에서 뺐어요.</p></section>`;
  }

  /* ---------- 저장한 물건 결과 화면 ---------- */
  function renderProduct() {
    const p = prod(S.pid) || prods()[0];
    if (!p) return renderHome();
    S.pid = p.id;
    const t = now();
    // 잠시 끈 물건은 맨 아래로, 값 칸 '잠시 꺼 둠' · 'n분 전' 대신 '{날짜}부터'(R7 디자인 4-3)
    const side = prods().filter((q) => !isPaused(q)).concat(prods().filter(isPaused)).map((q) => {
      if (isPaused(q)) {
        return `<button data-pick="${esc(q.id)}" aria-current="${q.id === p.id}">
        <span class="pn">${esc(q.name)}</span><span class="ph"></span>
        <span class="ps">${esc(C.PAUSE.listValue)}<span class="pm"> · ${esc(C.pauseDay(Number(q.pausedAt) || t, t))}부터</span></span></button>`;
      }
      let s = '';
      const lq = findL(q, q.lowKey);
      if ((q.state === 'ok' || q.state === 'unknown') && lq) s = man(lq.price) || '가격문의';
      else if (q.state === 'allCaution') s = '⚠ ' + (q.caution || listOf(q).length);
      else if (q.state === 'rebase') s = '다시 내는 중';
      else if (q.state === 'pending') s = '확인 전';
      else s = '없음';
      return `<button data-pick="${esc(q.id)}" aria-current="${q.id === p.id}">
        <span class="pn">${esc(q.name)}</span>
        <span class="ph">${q.honey > 0 ? `<span class="pill honey">${ico('drop')}${esc(q.honey)}</span>` : ''}</span>
        <span class="ps">${esc(s)}<span class="pm"> · ${esc(q.checkedAt > 0 ? ago(q.checkedAt, t) : '아직 확인 전')}${confirmedOf(q) ? '' : ' · 미확정'}</span></span></button>`;
    }).join('');
    const x = { id: p.id, p, a: null, name: p.name, src: p };
    const rec = lastRec((r) => r.pid === p.id && ['edit', 'identify', 'check', 'unhideAll', 'excludeWord', 'move', 'pause'].includes(r.type));
    const off = isPaused(p);
    let conflictBox = '';
    if (rec && stOf(rec).st === 'conflict') {
      const row = stOf(rec).row || {};
      const cf = row.conflict || {};
      const now1 = Object.keys(cf).map((k) => `${C.FIELD_LABEL[k] || k}${cfVal(k, cf[k])}`).join(' · ');
      conflictBox = now1 ? `<p class="info" style="color:var(--ink2)">지금 앱 값: ${esc(now1)}</p>` : '';
    }
    const ptab = S.ptab === 'price' ? 'price' : 'list';
    return `<div class="pv ${day() ? 'stale-day' : ''}">
      <nav class="plist" aria-label="물건 목록">${side}</nav>
      <section style="min-width:0">
        ${cmdLine(rec, { boxed: true, label: true })}${conflictBox}
        <div class="pv-head"><h1>${esc(p.name)}</h1>${p.honey > 0 ? `<span class="pill honey">${ico('drop')}꿀매 ${esc(p.honey)}</span>` : ''}${pausePill(p)}
          <div class="acts"><button class="btn btn-sm" data-act="edit" data-pid="${esc(p.id)}"${off ? ` disabled title="${esc(C.PAUSE.editOff)}"` : lk() || (p.cfg ? '' : ' disabled title="앱이 조건 값을 올린 뒤에 바꿀 수 있어요"')}>조건</button>
            ${off ? `<button class="btn btn-sm" data-act="resume" data-pid="${esc(p.id)}"${lk() || dis(pausePending(p.id))}>${esc(C.PAUSE.resume)}</button>`
    : `<button class="btn btn-sm" data-act="check" data-pid="${esc(p.id)}"${lk()}>${ico('refresh')}지금 확인</button>`}
            <button class="iconbtn" aria-haspopup="menu" aria-label="${esc(p.name)} 메뉴" data-act="menu" data-pid="${esc(p.id)}" id="menu-p-${esc(p.id)}">${ico('more')}</button></div></div>
        ${off ? pausedBanner(p) : ''}
        ${p.look && str(p.look.line) ? `<p class="hint" role="status" style="margin:0 0 8px">${esc(p.look.line)}</p>` : ''}
        <div class="subtabs" role="tablist"><button role="tab" aria-selected="${ptab === 'list'}" data-act="ptab" data-t="list">목록</button><button role="tab" aria-selected="${ptab === 'price'}" data-act="ptab" data-t="price">시세</button></div>
        ${ptab === 'price' ? priceTab(x) : listTab(x)}
      </section></div>`;
  }
  // 잠시 끈 물건의 물건 화면 띠(R7, 디자인 4-4) — 있는 .banner 꼴, 회색 바탕 · 글 Ink·Ink2 · '다시 켜기 ›'
  function pausedBanner(p) {
    const day = C.pauseDay(Number(p.pausedAt) || now(), now());
    return `<div class="banner" role="status" style="background:var(--surface2);margin-bottom:12px"><div><b style="color:var(--ink);font-weight:600">${esc(C.PAUSE.bannerTitle)}</b><span>${esc(C.PAUSE.bannerSub(day))}</span></div>
      <button class="btn btn-text btn-sm" data-act="resume" data-pid="${esc(p.id)}"${lk() || dis(pausePending(p.id))}>${esc(C.PAUSE.bannerAction)}</button></div>`;
  }
  const cfVal = (k, v) => {
    if (v == null || v === '') return ' 없음';
    if (['targetPrice', 'bandMin', 'bandMax', 'priceMin', 'priceMax'].includes(k) && Number.isFinite(v)) return ` ${man(v)}`;
    if (k === 'thresholdPct' || k === 'defaultPct') return ` -${v}%`;
    if (Array.isArray(v)) return ` ${v.join(', ') || '없음'}`;
    if (typeof v === 'boolean') return v ? ' 켬' : ' 끔';
    if (typeof v === 'object') return v.on ? ` ${v.start}~${v.end}시` : ' 끔';
    return ` ${v}`;
  };

  /* ---------- 그냥 검색 결과 화면 (C-3) ---------- */
  function adhocEntry() {
    const q = S.adhocQ;
    const t = now();
    const rec = lastAdhocRec(q);
    const all = arr(B() && B().adhoc);
    if (rec) { const byCmd = all.find((a) => a && a.cmd === rec.id); if (byCmd) return byCmd; }
    const n = C.norm(q);
    return all.find((a) => a && C.norm(a.q) === n && (!rec || a.at >= rec.at - C.ADHOC_CACHE_MS) && (rec || t - a.at <= C.ADHOC_CACHE_MS * 2)) || null;
  }
  function lastAdhocRec(q) {
    for (let i = S.sent.length - 1; i >= 0; i--) {
      const r = S.sent[i];
      if (r.type === 'adhoc' && (S.plain[r.id] || {}).q === q && stOf(r).st !== 'cancel') return r;
    }
    return null;
  }
  function renderAdhoc() {
    const q = S.adhocQ;
    const rec = lastAdhocRec(q);
    const a = adhocEntry();
    const st = rec ? stOf(rec).st : '';
    let body;
    const waiting = rec && (st === 'sent' || st === 'running' || (st === 'done' && !a));
    if (rec && (waiting || C.isBad(st)) && !(a && a.cmd === rec.id)) {
      const n = st === 'running' ? 3 : st === 'done' ? 4 : S.iss[rec.n] && S.iss[rec.n].state === 'closed' ? 3 : 2;
      const labels = ['보냈어요', '앱이 받음', '세 마켓에서 모으는 중', '결과'];
      const L = C.lineOf(rec, stOf(rec), {});
      body = `<div class="steps" role="status" aria-label="그냥 검색 진행">${labels.map((l, i) => {
          const k = i + 1; const cls = C.isBad(st) ? (k === 1 ? 'done' : '') : k < n ? 'done' : k === n ? 'now' : '';
          return `<span class="step ${cls}"><span class="n">${cls === 'done' ? ico('check') : k}</span>${l}</span>`;
        }).join('')}
        <div class="steps-foot">${C.isBad(st) ? `<span class="cmd bad" role="alert" style="min-height:0"><b>${esc(L.lead)}</b>&nbsp;— ${esc(L.text)}</span>` : `<span>앱이 앞에 있으면 1~2분, 백그라운드면 15분쯤 걸려요${isIos() ? ' · 아이폰은 앱을 열면 처리해요' : ''}${late() ? ' · 폰이 결과를 한동안 안 올렸어요 — 켜지면 처리해요' : ''}</span>`}
          ${st === 'sent' ? `<button class="btn btn-text gray btn-sm" data-act="cancel" data-id="${esc(rec.id)}">취소</button>` : ''}${C.isBad(st) && S.plain[rec.id] ? `<button class="btn btn-text btn-sm" data-act="retry" data-id="${esc(rec.id)}">다시 보내기</button>` : ''}</div></div>
        ${S.adhocSwap ? `<p class="info" style="margin-top:12px">${esc(S.adhocSwap)}</p>` : ''}
        <div class="skels">${'<div class="skel" style="height:64px"></div>'.repeat(4)}</div>`;
    } else if (a) {
      const t = now();
      const agoT = ago(a.at, t);
      const x = { id: 'adhoc:' + C.norm(q), p: null, a, name: q, src: a };
      body = `<p class="info">${agoT === '방금' ? '방금 모아 둔 결과예요' : `${esc(agoT)}에 모아 둔 결과예요`}<button class="btn btn-text" data-act="adhocAgain"${lk() || dis(C.adhocUse(B(), S.sent, t).full)}>다시 모으기</button></p>
        ${cmdLine(lastRec((r) => r.type === 'saveAdhoc' && (S.plain[r.id] || {}).q === q), { boxed: true, label: true })}
        ${saveAdhocDone(q)}
        <div class="subtabs" role="tablist"><button role="tab" aria-selected="${S.ptab !== 'price'}" data-act="ptab" data-t="list">목록</button><button role="tab" aria-selected="${S.ptab === 'price'}" data-act="ptab" data-t="price">시세</button></div>
        ${S.ptab === 'price' ? priceTab(x) : listTab(x)}`;
    } else {
      body = `<p class="empty">아직 결과가 없어요 — 위에서 다시 찾아 주세요.</p>`;
    }
    return `${searchBlock(q)}<div class="pv solo" style="margin-top:16px"><section style="min-width:0">
      <div class="pv-head"><button class="back" data-go="home">${ico('left')}홈</button><h1>'${esc(q)}'</h1><span class="meta">그냥 검색 · 저장 안 함</span></div>
      ${adhocCatRow(q, a, waiting)}
      <div style="height:12px"></div>${body}</section></div>`;
  }
  // 0.8.9 그냥 검색 카테고리(앱 결과 화면 칩과 같은 목록) — 고르면 그 안에서 다시 모으라고 앱에 보내요
  function adhocCatRow(q, a, waiting) {
    const pick = (S.adhocCatPick || {})[C.norm(q)];
    const cur = pick != null ? pick : a && typeof a.category === 'string' ? a.category : '';
    const off = waiting || lk() ? ' disabled' : '';
    return `<div class="chiprow" role="radiogroup" aria-label="카테고리" style="margin-top:12px"><span class="meta" style="align-self:center">카테고리</span>${C.CATEGORIES.map(([k, l]) =>
      `<button class="cchip" role="radio" aria-checked="${cur === k}" data-act="adhocCat" data-k="${esc(k)}"${off}>${esc(l)}</button>`).join('')}</div>`;
  }
  // '+ 지켜보기'(0.8.6 W-2): 보낸 명령이 열린 동안은 '바꾸는 중'(다시 보내지 않음), 앱이 끝냈으면(새로 만듦·이미 지켜봄 둘 다 pid) '지켜보는 중 ›'(그 물건 화면)
  function saveAdhocRec(q) {
    for (let i = S.sent.length - 1; i >= 0; i--) {
      const r = S.sent[i];
      if (r.type === 'saveAdhoc' && (S.plain[r.id] || {}).q === q && stOf(r).st !== 'cancel') return r;
    }
    return null;
  }
  function watchedPid(q) {
    const r = saveAdhocRec(q);
    const pid = r && stOf(r).st === 'done' ? (stOf(r).row || {}).pid : '';
    return pid && prod(pid) ? pid : '';
  }
  function saveAdhocBtn(q) {
    const r = saveAdhocRec(q);
    if (r && C.isOpen(stOf(r).st)) return chgPill;
    const pid = watchedPid(q);
    if (pid) return `<button class="btn btn-text btn-sm" data-open="${esc(pid)}">지켜보는 중 ›</button>`;
    return `<button class="btn btn-text btn-sm" data-act="saveAdhoc"${lk()}>+ 지켜보기</button>`;
  }
  function saveAdhocDone(q) {
    const r = lastRec((x) => x.type === 'saveAdhoc' && (S.plain[x.id] || {}).q === q && stOf(x).st === 'done');
    if (!r) return '';
    const row = stOf(r).row || {};
    const p = row.pid ? prod(row.pid) : null;
    return p ? `<p class="info brand">홈에 ${esc(p.name)} 카드가 생겼어요${!confirmedOf(p) ? ` · <button class="btn btn-text" data-act="identify" data-pid="${esc(p.id)}">물건 정하기 ›</button>` : ''}</p>` : '';
  }

  /* =====================================================================
   * 관심 매물 (C-10) · 알림함 (C-12)
   * ===================================================================== */
  const WATCH_PIN = '관심 매물로 고정'; // 0.8.1 — 명령 이름 '관심 매물로 고정 · {제목}'(radar-cmd what · 앱 WebCmd.what)과 같은 말
  const SRC_LABEL = { star: '직접', share: '공유', auto: '자동' }; // v2: ★ 글자 대신 별 아이콘 + '직접'(시안 Watches · 꼬리표 회색)
  function renderWatch() {
    const t = now();
    const ws = arr(B().watches).filter((w) => w && w.listing);
    const rowOf = (w) => {
      const p = prod(w.pid), l = w.listing;
      const tags = [];
      if (p) tags.push(`<span class="chip-name" style="padding:1px 8px">${esc(p.name)}</span>`);
      // 앱 묶음 since 글엔 ▼▲ 가 이미 있어요('지켜본 뒤 ▼ 4만 (-3%)') — 그때는 앞에 또 붙이지 않음(0.8.7), 옛 글('지켜본 뒤 -4만')만 붙임
      const arrow = /[▼▲]/.test(str(w.since)) ? '' : w.sinceDir === 'down' ? '▼ ' : w.sinceDir === 'up' ? '▲ ' : '';
      if (w.since) tags.push(`<span class="${w.sinceDir === 'down' ? 'since-down' : w.sinceDir === 'up' ? 'since-up' : ''}">${arrow}${esc(w.since)}</span>`);
      if (w.diff) tags.push(esc(w.diff));
      // 앱 관심 탭과 같게: 하루가 지나야 'n일째' · 확인 전이면 '확인 전'(0.8.7)
      if (w.days >= 1) tags.push(`${esc(w.days)}일째`);
      if (w.bumps > 0) tags.push(`끌올 ${esc(w.bumps)}번`);
      tags.push(w.checkedAt > 0 ? `${esc(ago(w.checkedAt, t))} 확인` : '확인 전');
      if (w.last && w.last.text) tags.push(`최근 · ${esc(w.last.text)} ${esc(ago(w.last.t, t))}`);
      const pend = S.sent.some((r) => (r.type === 'watch' || r.type === 'star') && r.key === l.key && C.isOpen(stOf(r).st));
      const auto = w.src === 'auto';
      const acts = w.ended ? '' : auto
        ? `<button class="btn btn-text btn-sm" data-act="watchPin" data-key="${esc(l.key)}"${lk()}>${esc(WATCH_PIN)}</button><button class="btn btn-text gray btn-sm" data-act="watchOff" data-key="${esc(l.key)}"${lk()}>그만 보기</button>`
        : `<button class="iconbtn ${pend ? 'pending' : 'on'}" data-act="star" data-key="${esc(l.key)}" data-pid="${esc(w.pid || '')}" data-on="0" aria-label="${esc(l.title)} ${esc(RV.STAR.remove)}"${lk()}>${ico('star', pend ? '' : 'fill')}</button>`;
      // 상태 배지(앱 WatchStatus — 예약중·끝남만) · 끝난 매물은 마지막 가격(앱 lastPriceAtEnd) · 시세 대비 배지(앱 관심 카드, 0.8.7)
      const status = w.ended || l.status === 'sold' ? '끝남' : l.status === 'reserved' ? '예약중' : '';
      const price = w.ended && Number.isFinite(w.endPrice) ? w.endPrice : l.price;
      return `<div class="wrow">${thumb(l, 'sm')}<div style="min-width:0;cursor:pointer" data-act="watchlog" data-key="${esc(l.key)}" tabindex="0" role="button">
          <p class="ltitle"${w.ended ? ' style="color:var(--ink3)"' : ''}><span class="pill" style="margin-right:8px">${w.src === 'star' || !SRC_LABEL[w.src] ? ico('star', 'fill') : ''}${esc(SRC_LABEL[w.src] || SRC_LABEL.star)}</span>${esc(l.title)}</p><div class="tags">${tags.map((x) => `<span>${x}</span>`).join('')}</div></div>
        <div class="wacts">${status ? `<span class="badge b-plain">${esc(status)}</span>` : ''}<b class="num">${esc(won(price))}</b>${w.ended ? '' : badge(l.grade, true, l.key)}${pend ? chgPill : ''}${acts}</div></div>`;
    };
    const alive = ws.filter((w) => !w.ended), ended = ws.filter((w) => w.ended);
    const shareRec = lastRec((r) => r.type === 'share');
    return `<section class="${day() ? 'stale-day' : ''}" style="max-width:960px"><h1 class="sec-title">관심 매물</h1>
      <p class="sec-sub">찜한 매물의 가격·상태가 바뀌면 알려 드려요 · 마켓 앱에서 '공유 → 꿀매 레이더'로도 넣어요</p>
      <form class="searchrow" id="shareForm" style="margin-top:12px"><label class="search" style="height:40px">${ico('ext')}<span class="sr">매물 주소</span><input id="shareUrl" autocomplete="off" placeholder="마켓 매물 주소 붙여 넣기"></label><button class="btn" type="submit" style="height:40px"${lk()}>넣기</button></form>
      <p class="under" id="shareErr">중고나라·당근·번개장터 매물 주소만 넣을 수 있어요 <span class="webonly">웹만</span></p>
      ${cmdLine(shareRec, { boxed: true, label: true })}
      ${alive.length ? `<div class="wlist">${alive.map(rowOf).join('')}</div>` : '<p class="empty">관심 매물에 넣은 매물이 여기 보여요</p>'}
      <h2 class="sec-title" style="margin-top:24px">끝난 매물</h2><p class="sec-sub">판매완료·삭제된 매물은 마지막 가격과 함께 7일 보여 드려요</p>
      ${ended.length ? `<div class="wlist">${ended.map(rowOf).join('')}</div>` : ''}</section>`;
  }
  const isRead = (i) => !!i.read || S.readLocal.has(i.id) || (S.readAll && i.t <= S.readAll);
  const inboxUnread = () => arr(B() && B().inbox).filter((i) => i && typeof i.read === 'boolean' && !isRead(i)).length;
  function renderInbox() {
    const t = now();
    const items = arr(B().inbox).slice(0, 300); // 앱 알림함과 같은 범위(30일·300건 — 0.8.7 묶음)
    let html = '', last = '';
    for (const i of items) {
      const d = RV.dayLabel(i.t, t);
      if (d !== last) { html += `<p class="day">${esc(d)}</p>`; last = d; }
      const unread = typeof i.read === 'boolean' && !isRead(i);
      // 아이콘은 종류 값으로(v2). 옛 묶음 글에 이모지가 남아 있으면 종류 값이 있을 때만 빼요(앱 0.8.1 은 이미 빼서 보냄)
      const iT = i.kind ? RV.noEmoji(i.title) : str(i.title), iX = i.kind ? RV.noEmoji(i.text) : str(i.text);
      html += `<div class="irow ${i.kind === 'honey' || i.kind === 'target' ? i.kind : ''}${unread ? ' unread' : ''}" data-act="inboxOpen" data-id="${esc(i.id || '')}" data-key="${esc(i.key || (i.listing && i.listing.key) || '')}" tabindex="0" role="button">${ico(RV.inboxIcon(i.kind))}<div style="min-width:0">
        <p class="it">${unread ? '<span class="ud" aria-hidden="true"></span><span class="sr">안 읽음 </span>' : ''}${esc(iT)}</p>${iX ? `<p class="ib">${esc(iX)}</p>` : ''}<p class="ig">${RV.inboxTags(i, t).map(esc).join(' · ')}</p></div></div>`;
    }
    const canRead = items.some((i) => typeof i.read === 'boolean' && !isRead(i));
    return `<section style="max-width:820px"><div class="titlebar"><div style="flex:1"><h1 class="sec-title">알림함</h1><p class="sec-sub">지난 알림을 다시 봐요 · 밤사이·요약 소식도 여기 모여요</p></div>
        <button class="btn btn-text" data-act="readAll"${lk() || dis(!canRead)}>모두 읽음</button></div>
      ${phoneBox('알림은 폰으로만 와요', '웹은 알림을 띄우지 않아요')}
      <div class="inbox">${html || '<p class="empty">아직 알림이 없어요. 꿀매·최저가 갱신·관심 매물 변화가 생기면 여기에 모여요.</p>'}</div></section>`;
  }
  const phoneBox = (title, nowText) => `<div class="phone">${ico('phone')}<div class="t"><b>${esc(title)}</b>${nowText ? `<span>${esc(nowText)}</span>` : ''}</div><span class="tag">폰에서 해 주세요</span></div>`;

  /* =====================================================================
   * 설정 (C-13)
   * ===================================================================== */
  function prefRec(field) { return lastRec((r) => r.type === 'prefs' && arr(r.fields).includes(field)); }
  const prefPending = (field) => S.sent.some((r) => r.type === 'prefs' && arr(r.fields).includes(field) && C.isOpen(stOf(r).st));
  const AUTO_WATCH_TITLE = C.FIELD_LABEL.autoWatchN; // '자주 본 매물 자동으로 관심 매물에 넣기' — 바뀜 이름표(앱 WebCmd 와 같은 글)를 그대로
  function renderSettings() {
    const b = B(), t = now();
    const pr = b.prefs && typeof b.prefs === 'object' ? b.prefs : null;
    const noP = pr ? '' : ' disabled title="앱이 값을 올린 뒤에 바꿀 수 있어요"';
    const L = (x) => (pr ? lk() : noP);
    // S1
    const pct = pr ? pr.defaultPct : null;
    const custom = pr && !C.PCT_PRESETS.includes(pct);
    const s1Pend = prefPending('defaultPct');
    const s1 = `<section class="sbox" id="s-defaultPct"><h3>새 물건의 꿀매 기준</h3><p class="d">시세보다 이만큼 이상 싸면 꿀매로 알려요. 물건마다 '조건'에서 따로 바꿀 수 있어요.</p>
      <div class="chiprow" role="radiogroup" aria-label="새 물건의 꿀매 기준">${C.PCT_PRESETS.map((p) => `<button class="cchip" role="radio" aria-checked="${pct === p}" data-act="prefPct" data-v="${p}"${L()}>${p === 15 ? '-15% 기본' : p === 30 ? '-30% 급매만' : `-${p}%`}</button>`).join('')}
        <button class="cchip" role="radio" aria-checked="${!!custom || S.pctCustomOpen === true}" data-act="prefPctCustom"${L()}>${custom ? `직접 -${pct}%` : '직접 입력'}</button>${s1Pend ? chgPill : ''}</div>
      ${S.pctCustomOpen ? `<div class="frow" style="margin-top:8px"><span class="meta">시세보다 -</span><input class="field" id="prefPctIn" inputmode="numeric" style="max-width:90px" value="${esc(custom ? pct : '')}"><span class="meta">% 이상 싸면 꿀매 (5~45)</span><button class="btn btn-sm" data-act="prefPctSave"${L()}>바꾸기</button></div><p class="conf-note" id="prefPctErr" hidden>5~45 사이로 적어 주세요(50% 넘게 싸면 '확인 필요'로 봐요)</p>` : ''}
      ${cmdLine(prefRec('defaultPct'))}</section>`;
    // S2
    const an = pr ? pr.autoWatchN : null;
    const s2 = `<section class="sbox"><h3>${esc(AUTO_WATCH_TITLE)}</h3><p class="d">앱에서 같은 매물을 이만큼 열면 관심 매물로 넣어요(30일 동안 다시 안 열면 빠져요).</p>
      <div class="chiprow" role="radiogroup" aria-label="${esc(AUTO_WATCH_TITLE)}">${[0, 1, 2, 3, 4, 5].map((n) => `<button class="cchip" role="radio" aria-checked="${an === n}" data-act="prefAuto" data-v="${n}"${L()}>${n === 0 ? '끄기' : n === 2 ? '2번 기본' : `${n}번`}</button>`).join('')}${prefPending('autoWatchN') ? chgPill : ''}</div>${cmdLine(prefRec('autoWatchN'))}</section>`;
    // S3·S4
    const inten = pr ? pr.intensity : null;
    const fp = b.focusPlan && arr(b.focusPlan.ids).length && b.focusPlan.until > t ? b.focusPlan : null;
    const itext = b.intensityText || {};
    const iHint = inten === 'save' ? (itext.save || '와이파이 30분·데이터 1시간마다 확인해요. 여러 쪽까지 보는 확인은 2시간·6시간마다.') : (itext.normal || '와이파이 15분·데이터 30분마다 확인해요. 여러 쪽까지 보는 확인은 1시간·3시간마다.');
    const focusRec = lastRec((r) => r.type === 'focus');
    const fpick = S.focusPick;
    const s3 = `<section class="sbox"><h3>감시 강도</h3><p class="d">자주 확인할수록 꿀매를 빨리 잡지만 배터리·데이터를 더 써요.</p>
      <div class="chiprow"><span role="radiogroup" aria-label="감시 강도" class="chiprow" style="margin:0">${[['save', '절약'], ['normal', '보통']].map(([v, l]) => `<button class="cchip" role="radio" aria-checked="${inten === v}" data-act="prefInten" data-v="${v}"${L()}>${l}</button>`).join('')}</span>
        <button class="cchip" aria-pressed="${!!fp}" data-act="focusPick"${lk()}>${ico('target')}${fp ? '집중 감시 중' : '＋ 집중 감시'}</button>${prefPending('intensity') ? chgPill : ''}</div>
      <p class="hint">${esc(iHint)}</p>${cmdLine(prefRec('intensity'))}
      ${fp ? `<div class="focusbox">${ico('target')}<div style="flex:1"><b style="font-size:var(--fs-body-sm)">${esc(arr(fp.ids).map((id) => (prod(id) || {}).name).filter(Boolean).join(' · '))}</b><div class="meta" style="font-size:var(--fs-label)">${esc(fp.everyMin)}분마다 · ${esc(clock(fp.until, t))}까지</div></div><button class="btn btn-text plain btn-sm" data-act="focusStop"${lk()}>멈추기</button></div>` : ''}
      ${fpick ? `<div class="fpick"><p class="flabel" style="margin-top:0">물건 (${C.FOCUS_MAX}개까지)</p>
          ${prods().some((p) => !isPaused(p)) ? `<div class="chiprow">${prods().filter((p) => !isPaused(p)).map((p) => `<button class="cchip" aria-pressed="${fpick.ids.includes(p.id)}" data-act="focusId" data-pid="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : `<p class="hint">${esc(allPaused() ? C.PAUSE.focusNone : '먼저 홈에서 물건을 추가해 주세요.')}</p>`}
          <p class="flabel">얼마 동안</p><div class="chiprow" role="radiogroup">${C.FOCUS_HOURS.map((h) => `<button class="cchip" role="radio" aria-checked="${fpick.hours === h}" data-act="focusH" data-v="${h}">${h}시간</button>`).join('')}</div>
          <p class="flabel">얼마나 자주</p><div class="chiprow" role="radiogroup">${C.FOCUS_EVERY.map((m) => `<button class="cchip" role="radio" aria-checked="${fpick.every === m}" data-act="focusE" data-v="${m}">${m}분마다</button>`).join('')}</div>
          <p class="hint">화면이 꺼져도 정한 시간 동안 이 물건만 자주 확인해요(알림 표시줄에 '집중 감시 중'). 꿀매·최저가 갱신은 조용한 시간에도 바로 알려요. 배터리를 조금 더 써요.</p>
          <p class="hint">폰이 배터리 최적화 예외가 아니면 폰에서 알림을 한 번 눌러야 켜져요 <span class="webonly">웹만</span></p>
          <button class="btn btn-fill" style="margin-top:12px" data-act="focusGo"${lk() || dis(!fpick.ids.length)}>${fp ? '이대로 다시 시작' : '집중 감시 시작'}</button></div>` : ''}
      ${cmdLine(focusRec)}</section>`;
    // S5·S6·S7·S8
    const qt = pr && pr.quiet ? pr.quiet : null;
    const s5 = `<section class="sbox">${phoneBox('알림 상태', str(b.notifLine) || (b.notifOn === false ? '알림이 꺼져 있어요' : '폰에서 확인해 주세요'))}
      <h3 style="margin-top:12px">알림</h3><p class="d">꿀매·목표가는 밤에도 바로, 최저가 갱신은 기준가 이하일 때만 폰으로(조용한 시간엔 아침에), 가격 인하·새 매물은 하루 요약에만.</p>
      <div class="swrow" style="margin-top:4px"><div class="t"><b>조용한 시간(${qt ? `${esc(qt.start)}시~${esc(qt.end)}시` : '1시~7시'})</b><span>보통 알림을 아침으로 미뤄요</span></div><button class="sw" role="switch" aria-checked="${!!(qt && qt.on)}" aria-label="조용한 시간" data-act="prefQuietOn"${L()}></button>${prefPending('quiet') ? chgPill : ''}</div>
      ${qt && qt.on ? `<div class="chiprow" role="radiogroup" style="margin-top:8px" aria-label="조용한 시간">${C.QUIET_CHOICES.map(([a, z]) => `<button class="cchip" role="radio" aria-checked="${qt.start === a && qt.end === z}" data-act="prefQuiet" data-a="${a}" data-z="${z}"${L()}>${a}~${z}시</button>`).join('')}</div>` : ''}
      ${cmdLine(prefRec('quiet'))}
      <div class="swrow"><div class="t"><b>하루 요약</b><span>아침 8시·저녁 8시에 물건별 최저가와 그동안의 소식</span></div><button class="sw" role="switch" aria-checked="${!!(pr && pr.digestOn)}" aria-label="하루 요약" data-act="prefDigest"${L()}></button>${prefPending('digestOn') ? chgPill : ''}</div>
      ${cmdLine(prefRec('digestOn'))}
      <div style="margin-top:12px">${phoneBox('알림 소리·진동 고르기', '')}</div></section>`;
    // S9
    const bt = b.battery || null;
    const s9 = `<section class="sbox"><h3>확인이 끊기지 않게</h3><p class="d">폰이 배터리를 아끼려고 백그라운드 확인을 멈추면 꿀매를 놓쳐요. 배터리 최적화 예외를 켜 두세요.</p>
      ${phoneBox('배터리 최적화 예외', bt ? [bt.exempt ? '예외로 켜져 있어요' : '아직 최적화 대상이에요', bt.lastBgAt > 0 ? `마지막 백그라운드 확인 ${ago(bt.lastBgAt, t)}` : '백그라운드 확인 전이에요', str(bt.text)].filter(Boolean).join(' · ') : '')}</section>`;
    // S10 수집 상태
    const st = live();
    // 0.8.5 AC-6-2: 앱 설정과 같은 사람 말(markets[].text)·색(tone: ok Ink3 · warn Ink2 · bad 코랄) — 1줄 이름 / 2줄 상태 말. 옛 묶음(tone 없음)은 예전 꼴
    const TONE = { ok: 'muted', warn: 'ink2', bad: 'bad' };
    const mk = arr(b.markets).filter((m) => MARKET[m.m]).map((m) => (m.tone
      ? `<div class="mstat" aria-label="${esc(MARKET[m.m])}, ${esc(str(m.text).replace(/ · /g, ', '))}"><div class="mlow">${mkMark(m.m)}<span>${esc(MARKET[m.m])}</span></div><p class="${TONE[m.tone] || 'muted'}">${esc(m.text)}</p></div>`
      : `<div class="mlow">${mkMark(m.m)}${esc(MARKET[m.m])} <span class="${m.bad ? 'bad' : 'ink2'}" style="font-weight:400">${m.okAt > 0 ? `성공 ${esc(ago(m.okAt, t))}` : '아직 기록 없음'}${m.text ? ' · ' + esc(m.text) : ''}</span></div>`)).join('');
    const dq = b.daangn;
    // 번개장터 동네 요청 수(R8, 묶음 bunjangDetail) — 글은 앱 설정 줄 그대로(text), 없으면 숫자로 같은 꼴
    const bd = b.bunjangDetail;
    const bdLine = bd ? (str(bd.text) || `번개장터 동네 요청 최근 1시간 ${Number(bd.hour) || 0}번 · 오늘 ${Number(bd.day) || 0}번 (1시간 ${(bd.hourMax || 200).toLocaleString('ko-KR')}번 · 하루 ${(bd.dayMax || 1500).toLocaleString('ko-KR')}번까지)`) : '';
    // 쉼 줄(셈 줄 다음 줄들)은 코랄 — 앱 설정 수집 상태처럼 '마켓이 막은' 줄은 모두 코랄(디자인 확정 10/25 text-r12-r8 5-4). 당근 쉼 줄(dq.text, 앱 0.7.6 부터 옴)도 같게
    const bdHTML = bdLine ? bdLine.split('\n').map((s, i) => (i ? `<span class="bad">${esc(s)}</span>` : esc(s))).join('\n') : '';
    const dqRest = dq && str(dq.text) ? `\n<span class="bad">${esc(str(dq.text))}</span>` : '';
    const u = C.adhocUse(b, S.sent, t);
    const gaps = RV.gaps(b, t).slice(0, 5).map((g) => `<div class="gap-row"><span>${esc(clock(g.from, t))} ~ ${g.open ? '지금' : esc(clock(g.to, t))} · ${esc(RV.dur(g.ms))}</span><span class="mark">PC를 껐던 때?</span></div>`).join('');
    const s10 = `<section class="sbox" id="s-status"><h3>수집 상태</h3><p class="d">마켓마다 마지막으로 잘 받은 때예요. 막히면 알림으로 알려요.</p>
      <div style="display:grid;gap:4px;font-size:var(--fs-body-sm)">${mk || '<p class="muted">마켓 상태가 묶음에 없어요</p>'}</div>
      <p class="hint">당근은 이 폰에서만 모아요(다른 곳에서 대신 모으지 않아요).${dq ? `\n당근 요청 최근 1시간 ${dq.hour}번 · 오늘 ${dq.day}번 (1시간 ${(dq.hourMax || 150).toLocaleString('ko-KR')}번 · 하루 ${(dq.dayMax || 3000).toLocaleString('ko-KR')}번까지, 이 폰 전체)${dqRest}` : ''}${bdHTML ? '\n' + bdHTML : ''}\n이번 1시간 웹 그냥 검색 ${u.used}/${u.limit}번 <span class="webonly">웹만</span></p>
      <ul class="kv" style="margin-top:8px"><li>기기 <b>${esc(str(b.device) || '내 안드로이드')}</b></li><li>앱 <b>${esc(str(b.app) || '—')}</b></li>${b.watchLabel ? `<li>감시 강도 <b>${esc(b.watchLabel)}</b></li>` : ''}<li>늦음 기준 <b>${st.line}분</b></li><li>마지막 올림 <b>${esc(clock(b.made, t))}</b></li></ul>
      ${gaps ? `<p class="flabel">최근 7일 올림 공백 <span class="muted" style="font-weight:400">(7일 나란히 보는 동안만)</span></p>${gaps}` : ''}</section>`;
    // S11
    const home = pr ? str(pr.daangnHome) : '';
    const base = pr ? str(pr.distanceBase) : '';
    const s11 = `<section class="sbox"><div class="titlebar"><div style="flex:1"><h3>${home ? `당근 내 동네 · ${esc(home)}` : '당근 내 동네를 정해 주세요'}</h3><p class="d" style="margin-bottom:0">${home ? (base ? `동네를 따로 적지 않은 물건은 이 근처 당근 매물만 · 거리는 ${esc(base)} 에서` : '동네를 따로 적지 않은 물건은 이 근처 당근 매물만 봐요') : '정하지 않으면 당근은 전국 최신 매물이 섞여 와요'}</p></div><button class="btn btn-sm" data-act="homeDlg"${L()}>${home ? '바꾸기' : '정하기'}</button></div>
      ${cmdLine(lastRec((r) => r.type === 'home'))}</section>`;
    const s12 = `<section class="sbox"><h3>웹 대시보드 연결</h3><p class="d">PC에서 넓게 보는 보조 화면이에요. 앱이 판정한 결과를 대시보드에 올려요.</p>${phoneBox('연결 · 결과 올리기', `마지막 올림 ${clock(b.made, t)} · ${str(b.device) || '내 안드로이드'}`)}</section>`;
    const s13 = `<section class="sbox"><h3>오판 사례 ${esc(Number(b.misfits) || 0)}건</h3><p class="d">'이 매물 아님'을 누른 매물이에요. 규칙 시험에 넣어 쓸수록 정확해져요.</p><p class="hint" style="margin:0">내보내기는 폰에서 해 주세요</p></section>`;
    // '사기 같아요' 기록(앱 설정 오판 사례 바로 아래 — 0.8.7 묶음 scams). 옛 묶음(칸 없음)은 안 그림
    const s13b = Number.isFinite(b.scams) ? `<section class="sbox"><h3>사기 같아요 기록 ${esc(b.scams)}건</h3><p class="d">'사기 같아요'를 누른 매물의 판매자 숫자예요. 이름·번호는 안 남겨요. 기준을 맞출 때 보내 주세요.</p>${b.scams > 0 ? '<p class="hint" style="margin:0">내보내기·지우기는 폰에서 해 주세요</p>' : ''}</section>` : '';
    const s14 = arr(b.metrics).length ? `<section class="sbox"><h3>지켜보는 숫자</h3><p class="hint" style="margin:8px 0 0;color:var(--ink2)">${arr(b.metrics).map(esc).join('\n')}</p></section>` : '';
    const s15 = `<section class="sbox"><h3>오류 기록 ${esc(Number(b.errors) || 0)}건</h3><p class="d">확인하다 생긴 문제를 단계·종류만 남겨요(검색어·매물 제목은 남기지 않아요). 고칠 때 보내 주세요.</p><p class="hint" style="margin:0">내보내기는 폰에서 해 주세요</p></section>`;
    const me = `<section class="sbox"><h3>이 브라우저 <span class="webonly">웹만</span></h3><p class="d">${LOCAL_SRC ? '시험 묶음(?src=)을 보는 중이에요' : `웹 토큰 · ${S.ro ? '읽기만(예전 토큰)' : '읽기 + 이슈 쓰기'} · 명령 비밀번호 ${S.cmdKey ? '이 탭에서 넣었어요(탭을 닫으면 잊어요)' : '아직 안 넣었어요(명령을 보낼 때 한 번)'}`}</p>
      <div class="titlebar" style="gap:8px"><button class="btn btn-sm" data-act="retok">토큰 바꾸기</button><button class="btn btn-sm" data-act="forget">이 기기에서 잊기</button></div></section>`;
    return `<section style="max-width:760px"><h1 class="sec-title" style="margin-bottom:12px">설정</h1><div class="settings">
      ${s1}${s2}${s3}${s5}${s9}${s10}${s11}${s12}${s13}${s13b}${s14}${s15}${me}
      <p class="meta" style="text-align:center">꿀매 레이더 ${esc(str(b.app) || '')} · 같은 물건 · 3사 최저가 · 뜨면 바로<br>지역 표: 통계청 SGIS 행정동 경계(공공누리 제1유형)를 가공한 vuski/admdongkor 자료, CC BY 4.0. 거리는 앱이 재요.</p>
    </div></section>`;
  }

  /* =====================================================================
   * 창 (C-4 ~ C-9, C-11, C-15, C-16, 비밀번호)
   * ===================================================================== */
  function openDlg(d, opener) {
    S.dlg = d; S.why = null; S.gap = null;
    S.opener = opener || (document.activeElement && document.activeElement.id) || null;
    S.menu = null;
    renderLayer(true);
  }
  function closeDlg() {
    const d = S.dlg;
    if (d && d.kind === 'edit' && C.editDiff(prod(d.pid), S.form || {}).changed.length && !d.askClose) {
      d.askClose = true; renderLayer(); return;
    }
    if (d && d.kind === 'delete' && d.back) { S.dlg = d.back; renderLayer(); const c = document.getElementById(d.backFocus); if (c) c.focus(); return; }
    if (d && d.kind === 'model' && d.back) { S.dlg = d.back; renderLayer(); return; }
    S.dlg = null; S.form = null; S.why = null;
    if (d && d.kind === 'pw') S.pend = null;
    renderLayer();
    const back = S.opener && document.getElementById(S.opener);
    if (back) back.focus();
  }
  const dlgShell = (cls, labelId, head, body, foot, role) => `<div class="scrim" data-act="scrim"><div class="dialog ${cls}" role="${role || 'dialog'}" aria-modal="true" aria-labelledby="${labelId}">
      <div class="dhead">${head}</div><div class="dbody">${body}</div>${foot ? `<div class="dfoot">${foot}</div>` : ''}</div></div>`;
  const xBtn = '<button class="iconbtn" data-act="close" aria-label="닫기">' + '<svg class="ico" aria-hidden="true"><use href="#i-x"/></svg></button>';

  function dlgPw() {
    const d = S.dlg;
    return dlgShell('sm', 'dPw', `<div style="flex:1"><h2 id="dPw">${ico('key')} 명령을 보내려면 비밀번호를 한 번 넣어 주세요</h2><p class="desc">이 탭을 닫으면 잊어요. 보기용으로 기억한 열쇠로는 명령을 잠그지 않아요(웹 토큰이 새도 앱을 조작하지 못하게).</p></div>${xBtn}`,
      `<form id="pwForm"><label class="sr" for="cmdPw">비밀번호</label><input class="field" id="cmdPw" type="password" autocomplete="current-password" placeholder="비밀번호">
        <p class="conf-note" id="cmdPwErr"${d.err ? '' : ' hidden'}>${esc(d.err || '')}</p></form>`,
      `<span class="grow"></span><button class="btn btn-text gray" data-act="close">취소</button><button class="btn btn-fill" data-act="pwGo"${dis(d.busy)}>${d.busy ? '확인하는 중…' : '확인'}</button>`);
  }
  function dlgAdd() {
    const d = S.dlg;
    const cards = arr(B().cards).length ? B().cards : C.QUICK;
    const live = prods().filter((p) => !removingPid(p.id)); // 지우는 중인 물건은 곧바로 '추가할 수 있음'(앱 R5-2)
    const sug = C.suggest(d.text || '');
    const tooMany = (d.text || '').split(/[,，]/).filter((x) => x.trim()).length > 3;
    return dlgShell('', 'dA', `<div style="flex:1"><h2 id="dA">어떤 물건을 지켜볼까요?</h2><p class="desc">세 마켓에서 같은 물건의 최저가를 계속 지켜보다가, 진짜 꿀매가 뜨면 바로 알려 드려요.</p></div>${xBtn}`,
      `<p class="flabel">물건 카드</p><p class="desc" style="margin:-2px 0 12px">같은 말(4080 = RTX4080 = 지포스 4080)·카테고리·빼기 단어(완본체·노트북)가 들어간 채로 시작해요</p>
        <div class="qcards">${cards.map((c) => { const w = C.watchingCard(c.id, live), on = w.length > 0;
          // 그 카드로 지켜보는 물건이 모두 잠시 꺼졌으면 회색 점 · '잠시 꺼 둠 · 누르면 그만'(R7 디자인 4-7)
          const off = on && w.every(isPaused);
          return on
          ? `<button class="qcard on" id="qc-${esc(c.id)}" data-act="stopCard" data-card="${esc(c.id)}" aria-label="${esc(off ? C.PAUSE.addCardSpeech(c.title) : C.STOP.cardSpeech(c.title))}"${lk()}><b${off ? ' style="color:var(--ink2)"' : ''}>${esc(c.title)}</b><span><span class="dot${off ? ' gray' : ''}" aria-hidden="true"></span>${esc(off ? C.PAUSE.addCard : C.STOP.cardLine)}</span></button>`
          : `<button class="qcard" id="qc-${esc(c.id)}" data-act="addCard" data-card="${esc(c.id)}"${lk()}><b>${esc(c.title)}</b><span>${esc(C.familyOf(c))}</span></button>`; }).join('')}</div>
        <p class="flabel" style="margin-top:20px">직접 쓰기</p><p class="desc" style="margin:-2px 0 8px">모델명이나 물건 이름(예: 4070 ti super, 에어팟 프로2). 쉼표로 여러 표기를 함께 찾아요(3개까지).</p>
        <form id="addForm"><label class="sr" for="addText">지켜볼 물건</label><input class="field" id="addText" autocomplete="off" placeholder="지켜볼 물건" value="${esc(d.text || '')}"></form>
        <p class="hint" id="addMany"${tooMany ? '' : ' hidden'}>3개까지만 찾아요 — 4번째부터는 빼요</p>
        <div id="addSug">${sugHTML(sug, d.useCard !== false)}</div>
        <button class="btn btn-fill btn-wide" style="margin-top:12px" data-act="addGo" id="addGo"${locked() ? lk() : dis(!(d.text || '').trim())}>지켜보기 시작</button>
        <p class="hint">추가하면 세 마켓을 모은 뒤 '어떤 물건인지'(가격대·빼기 단어)를 정해요. 본체로 보이는 가격대는 미리 골라 둬요.</p>
        <p class="hint" style="color:var(--ink2)">꿀매 기준·목표가는 물건 카드의 '조건'에서 바꿔요</p>`, '');
  }
  const sugHTML = (sug, on) => (sug ? `<button class="suggest" data-act="addSugToggle" aria-pressed="${on}"><span class="mark">${on ? '✓' : '○'}</span><span><b>'${esc(sug.title)}' 카드로 시작</b><span>${esc(sug.sub)}</span></span></button>` : '');
  function dlgIdentify() {
    const d = S.dlg, p = prod(d.pid);
    if (!p) return '';
    const id = p.identify && typeof p.identify === 'object' ? p.identify : null;
    const kw = p.cfg ? C.firstAlt(p.cfg.keyword) || p.name : p.name;
    const head = `<div style="flex:1"><h2 id="dI">'${esc(kw)}' 어떤 물건을 찾으세요?</h2><p class="desc">최저가는 같은 물건끼리 비교해야 맞아요. 고른 대로 엉뚱한 물건을 빼고 시세도 그 물건으로 다시 내요.</p></div>${xBtn}`;
    if (!id) {
      return dlgShell('lg', 'dI', head, `<p class="ink2">앱이 후보를 올린 뒤에 열 수 있어요.</p>`, `<span class="grow"></span><button class="btn btn-text gray" data-act="close">닫기</button><button class="btn" data-act="check" data-pid="${esc(p.id)}"${lk()}>${ico('refresh')}지금 확인</button>`);
    }
    const sel = d.sel;
    const bands = arr(id.bands);
    // '모델' 칸(R12 4단계, 앱 IdentifySheet ModelSection 과 같은 글·같은 셈 — radar-cmd.js modelRows 등)
    const mm = sel.m;
    const modelOn = !!mm && !mm.off && C.canSplitModels(mm.defs);
    const bandIntro = modelOn ? C.MODEL_TEXT.introModels : mm && str(id.intro) === C.MODEL_TEXT.introModels ? C.MODEL_TEXT.introSplit : (str(id.intro) || "본체로 보이는 가격대를 골라 뒀어요. 맞으면 아래 '이대로 정하기'만 누르세요.");
    const bandHtml = bands.length >= 2 ? `<p class="flabel">가격대</p><p class="desc" style="margin:-2px 0 8px">${esc(bandIntro)}</p>
      <div role="radiogroup" aria-label="가격대">${bands.map((b, i) => `<button class="band" role="radio" aria-checked="${sel.band === i}" data-act="idBand" data-i="${i}"><span><b>${esc(man(Number.isFinite(b.from) ? b.from : b.lo))} ~ ${esc(man(Number.isFinite(b.to) ? b.to : b.hi))}</b><span>${esc(b.n)}건  ·  중간 ${esc(man(b.mid))}${b.tags ? '  ·  ' + esc(b.tags) : ''}</span></span><span class="pick">${sel.band === i ? '고름' : ''}</span></button>`).join('')}</div>
      ${sel.band != null && sel.band < bands.length - 1 && !modelOn ? `<div class="chiprow" style="margin-top:2px"><button class="cchip" aria-pressed="${!!sel.withHigher}" data-act="idHigher">더 비싼 묶음도 함께</button><span class="desc" style="margin:0">프로·Ti 같은 비싼 변형이면</span></div>` : ''}` : '';
    const words = arr(id.words);
    const wordHtml = words.length ? `<p class="flabel">자주 나오는 말</p><p class="desc" style="margin:-2px 0 8px">한 번 누르면 빼기, 한 번 더 누르면 꼭 들어갈 말, 또 누르면 원래대로.</p>
      <div class="chiprow">${words.map((w) => { const s = sel.words[w.w] | 0; return `<button class="cchip${s === 1 ? ' ex' : s === 2 ? ' in' : ''}" data-act="idWord" data-w="${esc(w.w)}" aria-label="${esc(w.w)} ${esc(w.n)}건 · ${s === 1 ? '빼기' : s === 2 ? '꼭 들어갈 말' : '그대로'}">${s === 1 ? '− ' : s === 2 ? '+ ' : ''}${esc(w.w)} <span class="c">${esc(w.n)}</span></button>`; }).join('')}</div>` : '';
    const pv = C.identifyPreview(p, sel);
    let prev;
    if (pv.kind === 'ok') {
      const v = pv.pv;
      prev = v.n > 0 ? `<div class="l">이대로면 매물 ${esc(v.n)}건</div>${v.low ? `<div style="margin-top:4px"><span class="l">지금 최저 </span><b style="font-size:var(--fs-body-lg)">${esc(won(v.low.price))}</b></div><div class="meta" style="font-size:var(--fs-label)">${esc(v.low.title)}</div>` : `<div class="meta">믿을 만한 매물 없음${v.doubt ? ` · ⚠ ${esc(v.doubt)}건` : ''}</div>`}${v.low && v.doubt ? `<div class="meta" style="font-size:var(--fs-meta)">더 싸 보이는 ⚠ 확인 필요 ${esc(v.doubt)}건은 뺐어요</div>` : ''}`
        : '<div class="l">조건에 맞는 매물이 없어요</div>';
    } else if (pv.kind === 'category') prev = '<div class="meta">카테고리는 정한 뒤 그 안에서 다시 모아요</div>';
    else prev = '<div class="meta">미리보기는 앱이 정한 뒤에 다시 세요(웹은 판정하지 않아요)</div>';
    // 모델 칸을 고친 목록이면 한 줄 더(앱 '모델 2개 · 모델 모름 3건') — 지금 최저 앞 모델은 앱이 센 미리보기 매물에서
    if (modelOn && mm.user) {
      const r = C.modelRows(kw, mm.defs, id.models, bandSel(p, sel), mm.pinned, C.judgedHeld(p, mm, sel));
      const line = [`모델 ${C.modelNames(mm.defs).length}개`, r.unknown > 0 ? `${C.UNKNOWN_MODEL} ${r.unknown}건` : ''].filter(Boolean).join(' · ');
      prev = `<div class="meta" style="color:var(--ink2)">${esc(line)}</div>` + prev;
      if (pv.kind === 'ok' && pv.pv.low) {
        const lm = C.assignModel(mm.defs, str(pv.pv.low.title));
        if (lm !== C.UNKNOWN_MODEL) prev = prev.replace('<span class="l">지금 최저 </span>', `<span class="l">지금 최저(${esc(lm)}) </span>`);
      }
    }
    return dlgShell('lg', 'dI', head,
      `<p class="flabel">카테고리</p><p class="desc" style="margin:-2px 0 8px">세 마켓 모두 이 안에서만 찾아요. 품번 숫자가 겹치는 다른 물건이 빠져요.</p>
        <div class="chiprow" role="radiogroup" aria-label="카테고리">${C.CATEGORIES.map(([k, l]) => `<button class="cchip" role="radio" aria-checked="${sel.category === k}" data-act="idCat" data-k="${esc(k)}">${esc(l)}</button>`).join('')}</div>
        ${mm ? modelSection(p, kw, mm, sel) : ''}${bandHtml}${wordHtml}<div class="preview">${prev}</div>`,
      `<button class="btn btn-text gray" data-act="close">나중에</button><span class="grow"></span><button class="btn btn-fill" data-act="idGo"${lk()}>이대로 정하기</button>`);
  }
  function openIdentify(pid, focusModels) {
    const p = prod(pid);
    if (!p) return;
    const id = p.identify && typeof p.identify === 'object' ? p.identify : {};
    const pick = id.pick && typeof id.pick === 'object' ? id.pick : null;
    const words = {};
    for (const w of arr(id.words)) if (w && str(w.w)) words[w.w] = w.s | 0;
    // '모델' 칸 처음 상태(앱 ModelEdit.start — 묶음 identify.models, 넓은 검색어만)
    const im = id.models && typeof id.models === 'object' ? id.models : null;
    const m = im ? { defs: C.cleanDefs(im.defs), off: !!im.off, user: im.src === 'user', touched: false, renamed: {}, auto: C.cleanDefs(im.auto), pinned: str(im.pinned) || null } : null;
    openDlg({ kind: 'identify', pid, focusModels: !!(focusModels && m), sel: { category: p.cfg ? str(p.cfg.category) : '', band: pick ? pick.index : null, withHigher: pick ? !!pick.withHigher : false, words, m } });
    if (focusModels && m) { const el = document.getElementById('idModels'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); }
  }
  // 고른 가격대 → { lo, hi }(앱 IdentifyPlan.picked 와 같은 값 — radar-cmd identifySet)
  function bandSel(p, sel) {
    const set = C.identifySet(p, sel);
    return sel.band == null && set.bandMin == null && set.bandMax == null ? null : { lo: set.bandMin, hi: set.bandMax };
  }
  // 물건 정하기 '모델' 칸(디자인 4-8 · 앱 Sheets.kt ModelSection)
  function modelSection(p, kw, mm, sel) {
    const id = p.identify;
    const can = C.canSplitModels(mm.defs);
    const T = C.MODEL_TEXT;
    const head = `<div id="idModels"></div><p class="flabel">모델</p><p class="desc" style="margin:-2px 0 8px">${esc(C.modelIntro(mm.user, mm.defs))}${mm.user ? ` <button class="btn btn-text" data-act="mRevert">${esc(T.revert)}</button>` : ''}</p>
      <div class="chiprow" role="radiogroup" aria-label="모델 나누기"><button class="cchip${can ? '' : ' dim'}" role="radio" aria-checked="${!mm.off && can}" data-act="mOff" data-v="0">모델마다 따로</button><button class="cchip" role="radio" aria-checked="${mm.off || !can}" data-act="mOff" data-v="1">나누지 않기</button></div>`;
    if (mm.off) return `${head}<p class="hint">${esc(T.off)}</p>`;
    const rows = can ? C.modelRows(kw, mm.defs, id.models, bandSel(p, sel), mm.pinned, C.judgedHeld(p, mm, sel)) : { rows: C.modelNames(mm.defs).map((n) => ({ n, c: 0, mid: 0, w: [], base: false })), unknown: 0 };
    const canMerge = C.modelNames(mm.defs).length >= 2;
    const menuOpen = S.dlg && S.dlg.mMenu;
    const rowHtml = rows.rows.map((r) => `<div class="mrow"><span class="mt"><b>${esc(r.n)}</b><span>${esc([`${r.c}건`, r.mid > 0 ? `중간 ${man(r.mid)}` : '', r.w.join('·')].filter(Boolean).join(' · '))}</span>${r.held && id.models && id.models.hint ? `<span class="mh">${esc(r.ex && id.models.hintEx ? id.models.hintEx.replace('{예시}', () => r.ex) : id.models.hint)}</span>` : ''}</span>
        ${r.base ? '<span class="mbase">기준</span>' : ''}<button class="iconbtn" data-act="mMenu" data-n="${esc(r.n)}" aria-haspopup="menu" aria-expanded="${menuOpen === r.n}" aria-label="${esc(r.n)} 메뉴">${ico('more')}</button>
        ${menuOpen === r.n ? `<div class="mmenu" role="menu"><button role="menuitem" data-act="mRename" data-n="${esc(r.n)}">이름 바꾸기</button>${canMerge ? `<button role="menuitem" data-act="mMerge" data-n="${esc(r.n)}">다른 모델과 합치기</button>` : ''}<button role="menuitem" data-act="mRemove" data-n="${esc(r.n)}">${esc(T.remove)}</button></div>` : ''}</div>`).join('');
    // 추천 칩(B-5, 앱 시트 '추천' 줄): '자주 나오는 말' 칩과 같은 .cchip 꼴(고르지 않은 상태) — 누르면 바로 더함
    const chips = C.modelChips(id.models && id.models.cands, mm.defs);
    const chipHtml = chips.length ? `<p class="hint" style="margin:4px 0 8px 4px">${esc(T.chipLabel)}</p><div class="chiprow">${chips.map((c) => `<button class="cchip" data-act="mChip" data-n="${esc(c.n)}" aria-label="${esc(c.n)} ${esc(c.c)}건 · 모델로 더하기">${esc(c.n)} <span class="c">${esc(c.c)}</span></button>`).join('')}</div>` : '';
    return `${head}${can ? '' : `<p class="hint">${esc(T.two)}</p>`}<div class="mrows">${rowHtml}</div>
      ${can && rows.unknown > 0 ? `<p class="hint" style="margin:2px 0 0 4px">${esc(T.unknown(rows.unknown))}</p>` : ''}
      ${chipHtml}<button class="btn btn-text madd" data-act="mAdd">${esc(T.add)}</button>`;
  }
  // 모델 칸 작은 창(이름 바꾸기 · 합치기 · 더하기) — 물건 정하기 창으로 돌아가요(back)
  function dlgModel() {
    const d = S.dlg, back = d.back, mm = back && back.sel && back.sel.m;
    const p = back && prod(back.pid);
    if (!mm || !p) return '';
    const T = C.MODEL_TEXT;
    if (d.sub === 'merge') {
      const others = C.modelNames(mm.defs).filter((n) => n !== d.from);
      if (!d.into || !others.includes(d.into)) d.into = others[0] || '';
      return dlgShell('sm', 'dM', '<h2 id="dM">다른 모델과 합치기</h2>',
        `<p class="ink2" style="margin:4px 0 8px">${esc(T.mergeHint(d.from))}</p><div role="radiogroup" aria-label="합칠 모델">${others.map((o) => `<button class="band" role="radio" aria-checked="${d.into === o}" data-act="mInto" data-n="${esc(o)}"><span><b>${esc(o)}</b></span><span class="pick">${d.into === o ? '고름' : ''}</span></button>`).join('')}</div>`,
        `<span class="grow"></span><button class="btn btn-text gray" data-act="close">취소</button><button class="btn btn-fill" data-act="mOk"${dis(!d.into)}>합치기</button>`);
    }
    const add = d.sub === 'add';
    const cnt = add && d.text.trim() ? T.count(C.matchCount(p.identify.models, d.text)) : '';
    return dlgShell('sm', 'dM', `<h2 id="dM">${add ? '모델 더하기' : '이름 바꾸기'}</h2>`,
      `<p class="ink2" style="margin:4px 0 8px">${esc(add ? T.addHint : T.renameHint)}</p><label class="sr" for="mText">${add ? '모델 낱말' : '새 이름'}</label><input class="field" id="mText" autocomplete="off" value="${esc(d.text)}">
       ${add ? `<p class="hint" id="mCount">${esc(cnt)}</p>` : ''}`,
      `<span class="grow"></span><button class="btn btn-text gray" data-act="close">취소</button><button class="btn btn-fill" data-act="mOk">${add ? '더하기' : '바꾸기'}</button>`);
  }
  // 물건 정하기 창의 묶음 '모델' 칸 재료(겹치는 모델 잇기에 씀 — 앱 시트가 후보 매물을 넘기는 것과 같음)
  const p0m = (dlg) => { const p = dlg && prod(dlg.pid); return p && p.identify && p.identify.models; };
  // 모델 칸 고치기(앱 IdentifySheet edit — 고치면 사람 목록·손댐)
  function mEdit(next) {
    const mm = S.dlg.sel.m;
    if (JSON.stringify(next) === JSON.stringify(mm.defs)) return;
    mm.defs = next; mm.user = true; mm.touched = true;
  }
  function dlgVariant() {
    const a = adhocEntry();
    const ask = a && a.ask;
    if (!ask) return '';
    return dlgShell('sm', 'dV', '<h2 id="dV">어느 쪽을 지켜볼까요?</h2>',
      `<p class="ink2" style="margin:4px 0 0">이 검색은 ${esc(ask.v)} 매물이 훨씬 많아요(${esc(ask.v)} ${esc(ask.n)}건 · 기본 ${esc(ask.b)}건). 고른 쪽의 지금 최저가를 지켜봐요.</p>
       <div class="vbtns"><button class="btn btn-text" data-act="saveV" data-v="${esc(ask.v)}">${esc(ask.v)}만</button><button class="btn btn-text" data-act="saveV" data-v="기본">기본만</button><button class="btn btn-text" data-act="saveV" data-v="">둘 다(지금 최저가는 기본, ${esc(ask.v)} 는 변형별 줄)</button></div>`,
      '<span class="grow"></span><button class="btn btn-text gray" data-act="close">취소</button>');
  }
  // '그만 지켜보기' 확인 창(0.7.2 R5) — 홈 ⋯ 와 '+ 물건' 창의 지켜보는 카드가 같은 창(글 = 앱 StopWatch). 물건이 둘 이상이면 창 안에서 하나 고르기.
  function dlgDelete() {
    const d = S.dlg;
    const list = (d.pids || [d.pid]).map(prod).filter(Boolean);
    if (!list.length) { if (d.back) { S.dlg = d.back; return dlgAdd(); } return ''; }
    if (list.length === 1) d.sel = list[0].id;
    const many = list.length > 1;
    const fp = B().focusPlan;
    const focusing = !!(d.sel && fp && arr(fp.ids).includes(d.sel) && fp.until > now());
    const pick = many ? `<div role="radiogroup" aria-label="그만 지켜볼 물건" style="margin:8px 0 4px">${list.map((p) => `<button class="band" role="radio" aria-checked="${d.sel === p.id}" data-act="delPick" data-pid="${esc(p.id)}"><span><b>${esc(p.name)}</b><span>${esc(isPaused(p) ? C.PAUSE.stopRow(p.cfg ? str(p.cfg.keyword) : '') : (p.cfg ? str(p.cfg.keyword) : ''))}</span></span><span class="pick">${d.sel === p.id ? '고름' : ''}</span></button>`).join('')}</div>` : '';
    return dlgShell('sm', 'dD', `<h2 id="dD">${esc(many ? C.STOP.pickTitle(d.card || list[0].name, list.length) : C.STOP.title(list[0].name))}</h2>`,
      `${pick}<p id="dDd" class="ink2" style="margin:4px 0 0">${esc(C.STOP.body)}</p>${focusing ? `<p class="ink2" style="margin:8px 0 0">${esc(C.STOP.focus)}</p>` : ''}${d.sel && prod(d.sel) && !isPaused(prod(d.sel)) ? `<p class="muted" style="margin:8px 0 0">${esc(C.PAUSE.stopHint)}</p>` : ''}`,
      `<span class="grow"></span><button class="btn btn-text gray" data-act="close" id="delCancel">${esc(C.STOP.cancel)}</button><button class="btn btn-text coral" data-act="delGo"${locked() ? lk() : dis(!d.sel)}>${esc(C.STOP.ok)}</button>`, 'alertdialog');
  }
  const chipsRadio = (name, list, cur, act) => `<div class="chiprow" role="radiogroup" aria-label="${esc(name)}">${list.map(([v, l]) => `<button class="cchip" role="radio" aria-checked="${cur === v}" data-act="${act}" data-v="${esc(v === null ? 'null' : v)}">${esc(l)}</button>`).join('')}</div>`;
  function dlgEdit() {
    const d = S.dlg, p = prod(d.pid);
    if (!p || !p.cfg) return '';
    const f = S.form;
    const diff = C.editDiff(p, f);
    const ch = (k) => (diff.changed.includes(k) ? '<span class="chgdot" aria-hidden="true"></span>' : '');
    const chs = (k) => (diff.changed.includes(k) ? '<span class="sr">(바꿈)</span>' : '');
    const conf = d.conflict || {};
    const cfNote = (k) => (k in conf ? `<p class="conf-note" role="alert">앱에서 먼저 바뀌었어요 — 지금 값으로 다시 골라 주세요</p>` : '');
    const cfCls = (k) => (k in conf ? ' conflict' : '');
    const lab = (k, text) => `<p class="flabel" data-f="${k}">${ch(k)}${esc(text)}${chs(k)}</p>`;
    const field = (k, ph, extra) => `<input class="field${cfCls(k)}" data-field="${k}" id="e-${k}" placeholder="${esc(ph)}" value="${esc(f[k])}" autocomplete="off"${extra || ''}>`;
    const pctOk = !f.customPct || (Number.isInteger(+f.thresholdPct) && +f.thresholdPct >= C.PCT_MIN && +f.thresholdPct <= C.PCT_MAX && /^\d+$/.test(String(f.thresholdPct)));
    const pv = p.pctPreview && typeof p.pctPreview === 'object' ? p.pctPreview[String(f.thresholdPct)] : null;
    const vc = arr(p.variantChoices);
    const homeName = B().prefs && str(B().prefs.daangnHome) ? C.firstAlt(B().prefs.daangnHome) : '';
    const latest = clock(B().made, now());
    const top = cmdLine(lastRec((r) => r.type === 'edit' && r.pid === p.id && stOf(r).st !== 'conflict'), { boxed: true, label: true });
    return dlgShell('lg', 'dE', `<div style="flex:1"><h2 id="dE">'${esc(p.name)}' 조건</h2><p class="desc">앱이 ${esc(latest)} 에 올린 값이에요 <span class="webonly">웹만</span></p></div>${xBtn}`,
      `${top}${late() ? `<div class="banner" style="margin:8px 0 0;padding:8px 12px">${ico('alert')}<div><b style="font-size:var(--fs-body-sm)">폰이 ${esc(ago(B().made, now()))} 값을 올렸어요</b><span>그 사이 앱에서 바꿨다면 겹칠 수 있어요</span></div></div>` : ''}
        ${lab('thresholdPct', '꿀매 기준')}<div class="chiprow" role="radiogroup" aria-label="꿀매 기준">${C.PCT_PRESETS.map((v) => `<button class="cchip" role="radio" aria-checked="${!f.customPct && +f.thresholdPct === v}" data-act="ePct" data-v="${v}">${v === 15 ? '-15% 기본' : v === 30 ? '-30% 급매만' : `-${v}%`}</button>`).join('')}<button class="cchip" role="radio" aria-checked="${!!f.customPct}" data-act="ePctCustom">직접 입력</button></div>
        ${f.customPct ? `<div class="frow" style="margin-top:8px"><span class="meta">시세보다 -</span>${field('thresholdPct', '15', ' inputmode="numeric" style="max-width:90px"')}<span class="meta">% 이상 싸면 꿀매 (5~45)</span></div>${pctOk ? '' : `<p class="conf-note">5~45 사이로 적어 주세요(50% 넘게 싸면 '확인 필요'로 봐요)</p>`}` : ''}
        ${cfNote('thresholdPct')}<p class="hint" id="pctHint">${esc(pv || `시세보다 ${f.thresholdPct}% 이상 싼 같은 물건을 꿀매로 알려요(시세는 매물이 5건 넘게 모이면 내요)`)}</p>
        ${lab('targetPrice', '목표가')}<div class="frow">${field('targetPrice', '예: 120만 (비우면 없음)')}<span class="meta">이하면 바로 알림</span></div>${cfNote('targetPrice')}
        ${isModel(p) && vc.length ? `${lab('variantPick', '기준 모델')}${chipsRadio('기준 모델', [['', '자동(매물 많은 모델)'], ...vc.map((v) => [v, `${v} 기준`])], f.variantPick, 'eVar')}<p class="hint">지금 최저가·최저가 알림·목표가를 이 모델로 봐요. 꿀매 알림은 모든 모델에서 와요.</p>${autoModelOf(p) ? `<p class="hint">자동이면 매물이 가장 많은 모델(지금 ${esc(autoModelOf(p))})이에요.</p>` : ''}${cfNote('variantPick')}`
          : vc.length >= 2 ? `${lab('variantPick', '변형')}${chipsRadio('변형', [['', '전부(따로 보기)'], ...vc.map((v) => [v, `${v} 만`])], f.variantPick, 'eVar')}<p class="hint">전부 = 변형마다 시세·최저가를 따로 보여 줘요. 하나만 고르면 그 변형만 지켜봐요.</p>${cfNote('variantPick')}` : ''}
        ${lab('keyword', '검색어')}${field('keyword', '예: 4080, 4080s')}<p class="hint">쉼표로 나누면 여러 표기를 함께 찾아요(3개까지). 띄어쓰기·대소문자는 상관없고 플스5=PS5 같은 같은 말도 알아봐요.</p>${cfNote('keyword')}
        ${lab('matchMode', '검색어 확인')}${chipsRadio('검색어 확인', [['title', '제목에 있어야'], ['content', '제목·내용']], f.matchMode, 'eMatch')}<p class="hint">${f.matchMode === 'content' ? '당근 설명·사이트 검색 결과까지 봐요. 제목에 검색어가 없어도 남아서 엉뚱한 매물이 섞일 수 있어요.' : "제목에 검색어가 없거나, 모델 번호를 비교로만 쓴 매물('RX 9070 XT (5070급)')은 빼요. 최저가·시세가 엉뚱한 매물에 흔들리지 않아요."}</p>${cfNote('matchMode')}
        ${lookSection(p)}
        ${lab('category', '카테고리')}${chipsRadio('카테고리', C.CATEGORIES, f.category, 'eCat')}<p class="hint">고르면 세 마켓 모두 그 안에서만 찾아요. 4080·5070 같은 숫자 모델명은 품번이 겹치는 다른 물건이 빠져요.</p>${cfNote('category')}
        ${lab('excludeWords', '빼고 볼 단어')}${field('excludeWords', '예: 본체, 노트북, 케이스')}<p class="hint">제목에 하나라도 들어가면 목록·최저가·딜에서 빼요. 쉼표로 나눠 적어요.</p>${cfNote('excludeWords')}
        ${lab('includeWords', '꼭 들어갈 단어')}${field('includeWords', '예: 미개봉, 정품')}<p class="hint">적으면 그 단어가 든 매물만. 비우면 거르지 않아요.</p>${cfNote('includeWords')}
        ${lab('bandMin', '물건 가격대')}<div class="frow">${field('bandMin', '최소 (예: 30만)')}<span class="meta">~</span>${field('bandMax', '최대')}</div><p class="hint">이 범위 밖 가격은 다른 물건(게임 vs 본체 같은)으로 보고 시세에서도 빼요. '물건 정하기'의 가격대가 여기 들어가요. 35 라고만 써도 35만으로 알아들어요.</p>${cfNote('bandMin')}${cfNote('bandMax')}
        <div class="swrow"><div class="t"><b>${ch('basicFilter')}기본 거르기${chs('basicFilter')}</b><span>고장·부품용·박스만·대여·구매대행·사기 경고 글을 빼요</span></div><button class="sw" role="switch" aria-checked="${!!f.basicFilter}" aria-label="기본 거르기" data-act="eSw" data-k="basicFilter"></button></div>${cfNote('basicFilter')}
        ${p.cfg.hiddenCount > 0 ? `<div class="info" style="margin-top:8px"><span style="flex:1;font-weight:400">'이 매물 아님'으로 숨긴 매물 ${esc(p.cfg.hiddenCount)}개</span>${S.sent.some((r) => r.type === 'unhideAll' && r.pid === p.id && C.isOpen(stOf(r).st)) ? chgPill : `<button class="btn btn-text" data-act="unhideAll" data-pid="${esc(p.id)}"${lk()}>모두 다시 보기</button>`}</div>` : ''}
        ${lab('priceMin', '예산')}<div class="frow">${field('priceMin', '최소 (예: 5만)')}<span class="meta">~</span>${field('priceMax', '최대 (예: 90만)')}</div><p class="hint">보이는 목록·최저가·알림만 걸러요(시세는 그대로). 5만, 1.5만처럼 적어도 돼요. 35 라고만 써도 35만으로 알아들어요.</p>${cfNote('priceMin')}${cfNote('priceMax')}
        ${lab('regionWords', '당근 동네')}${field('regionWords', homeName ? `비우면 내 동네(${homeName})` : '예: 시흥시, 정왕동')}<p class="hint">시·군·구(시흥시)나 동(정왕동)으로 적어요. 비우면 내 동네${homeName ? `(${esc(homeName)})` : ''}를 써요. 중고나라·번개장터는 지역으로 거르지 않아요.</p>${cfNote('regionWords')}
        ${lab('maxKm', '당근 거리')}${chipsRadio('당근 거리', C.KM_CHOICES.map((k) => [k, k == null ? '전국' : k === 0 ? '가까운 동네' : `${k}km 안`]), f.maxKm, 'eKm')}<p class="hint">'전국'은 당근이 준 매물을 지역으로 거르지 않아요. km 는 거리 기준(설정 → 당근 내 동네)에서, 없으면 고른 동네 가운데에서 거래 장소까지 직선 거리예요. '가까운 동네'는 당근이 알려 준 근처 동네 이름으로 봐요.</p>${cfNote('maxKm')}
        ${lab('maxAgeDays', '기간')}${chipsRadio('기간', C.PERIODS.map((v) => [v, v === 0 ? '전체' : `${v}일`]), f.maxAgeDays, 'eAge')}<p class="hint">올리거나 끌올한 지 이 기간 안의 매물만 모으고 보여줘요.</p>${cfNote('maxAgeDays')}
        <div class="swrow"><div class="t"><b>${ch('lowestAlert')}최저가 갱신 알림${chs('lowestAlert')}</b><span>지금 최저가보다 싼 매물이 뜨면 알려요</span></div><button class="sw" role="switch" aria-checked="${!!f.lowestAlert}" aria-label="최저가 갱신 알림" data-act="eSw" data-k="lowestAlert"></button></div>${cfNote('lowestAlert')}`,
      d.askClose
        ? `<span class="meta" style="color:var(--ink)">바꾼 것을 버릴까요?</span><span class="grow"></span><button class="btn btn-text gray" data-act="eKeep">계속 고치기</button><button class="btn btn-text coral" data-act="eDiscard">버리기</button>`
        : `<span class="meta" id="eCount">바꾼 칸 ${diff.changed.length}개 <span class="webonly">웹만</span></span><span class="grow"></span><button class="btn btn-text gray" data-act="close">취소</button><button class="btn btn-fill" data-act="eSave" id="eSave"${locked() ? lk() : dis(!diff.changed.length || !pctOk)}>저장</button>`);
  }
  // 앱 0.9.0 사진 거르기(앱 조건 창 '사진으로 거르기'와 같은 글) — 웹은 기준 사진 빼기·닮음 기준만(바로 보냄, 저장 단추와 따로).
  // 새 기준 사진은 판단 창 '이 사진처럼 생긴 것 찾기'로(11/10 대표 결정: 웹은 매물 사진만). 기기에서 고른 사진은 웹에 안 보여요(기기 밖으로 안 내보냄)
  function lookSection(p) {
    const lk2 = p.look && typeof p.look === 'object' ? p.look : null;
    const refs = lk2 ? arr(lk2.refs) : [];
    const pend = S.sent.some((r) => r.type === 'lookSet' && r.pid === p.id && C.isOpen(stOf(r).st));
    const head = `<p class="flabel">사진으로 거르기${pend ? ` ${chgPill}` : ''}</p>`;
    if (!refs.length) return `${head}<p class="hint">사진을 넣으면 제목이 달라도 생김새가 닮은 매물만 골라요. 검색어는 '가죽소파, 1인 소파'처럼 넓게 적어요. 매물 판단 창의 '이 사진처럼 생긴 것 찾기'로 넣을 수 있어요(앱에서는 갤러리 사진도).</p>`;
    const min = Number(lk2.min);
    const pics = refs.map((r) => {
      const src = RV.safeUrl(r && r.thumb);
      return `<span style="position:relative;display:inline-block"><span class="thumb has-img" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="meta" style="font-size:11px;padding:4px">기기 사진</span>'}</span><button class="btn btn-text btn-sm" style="position:absolute;top:-6px;right:-6px;min-height:0;padding:0 6px" data-act="lookDrop" data-pid="${esc(p.id)}" data-id="${esc(r.id)}" aria-label="기준 사진 빼기"${lk() || dis(pend)}>✕</button></span>`;
    }).join('');
    return `${head}<div class="chiprow" style="gap:12px">${pics}</div>
      <p class="flabel">닮음 기준</p><div class="chiprow" role="radiogroup" aria-label="닮음 기준">${C.LOOK_PRESETS.map(([v, n]) => `<button class="cchip" role="radio" aria-checked="${min === v}" data-act="lookMin" data-pid="${esc(p.id)}" data-v="${v}"${lk() || dis(pend)}>${esc(n)} (${v}%)</button>`).join('')}</div>
      <p class="hint">기준 사진과 생김새가 이만큼 닮은 매물만 이 물건으로 봐요 — 시세·꿀매도 닮은 매물로만 판정해요. 사진이 없는 당근 매물은 빠져요. <span class="webonly">누르면 바로 앱에 보내요</span></p>`;
  }
  // 조건 창 '자동이면 … (지금 X)'(대표 결정 4): 앱이 센 자동 기준 모델 — 묶음 autoModel(앱 0.7.5 R12 4단계), 없으면 고른 게 없을 때의 baseVariant
  const autoModelOf = (p) => str(p.autoModel) || (p.cfg && !str(p.cfg.variantPick) ? str(p.baseVariant) : '');
  function openEdit(pid, reopenId) {
    const p = prod(pid);
    if (!p || !p.cfg) return;
    S.form = C.editInit(p);
    let conflict = {};
    const r = reopenId ? S.sent.find((x) => x.id === reopenId) : lastRec((x) => x.type === 'edit' && x.pid === pid);
    if (r && stOf(r).st === 'conflict') { conflict = (stOf(r).row || {}).conflict || {}; S.dismissed[r.id] = true; }
    openDlg({ kind: 'edit', pid, conflict });
  }
  function dlgHome() {
    const d = S.dlg;
    const pr = B().prefs || {};
    const n = (d.home || '').split(/[,，]/).filter((x) => x.trim()).length;
    return dlgShell('sm', 'dH', `<div style="flex:1"><h2 id="dH">당근 내 동네</h2></div>${xBtn}`,
      `<label class="sr" for="homeIn">당근 내 동네</label><input class="field" id="homeIn" data-hfield="home" placeholder="예: 시흥시, 정왕동" value="${esc(d.home)}" autocomplete="off">
       <p class="hint">시·군·구(시흥시, 성남시 분당구)로 적으면 그 안의 동네 전체, 동(정왕동)으로 적으면 당근이 알려 주는 근처 동네까지 봐요. 쉼표로 이웃 도시도 함께 적을 수 있어요(5곳까지, 첫째가 내 동네, 예: 시흥시, 인천 남동구). 곳이 많아도 당근에 묻는 횟수는 늘리지 않아요(빠른 확인은 첫째 곳만).</p>
       <p class="conf-note" id="homeMany"${n > C.HOME_MAX ? '' : ' hidden'}>내 동네는 5곳까지예요. 하나를 빼고 더해 주세요</p>
       <p class="flabel">거리 기준 (선택)</p><input class="field" id="baseIn" data-hfield="base" placeholder="예: 정왕동 (비우면 고른 동네 가운데)" value="${esc(d.base)}" autocomplete="off">
       <p class="hint">당근 매물까지 몇 km 인지 여기서 재요. 큰 시는 가운데에서 재면 동네마다 몇 km 씩 틀어지니 사는 동을 적어 두세요. 물건마다 '조건 → 당근 거리'에서 3·5·10·20km 안만 볼 수 있어요.</p>`,
      `${str(pr.daangnHome) ? '<button class="btn btn-text coral" data-act="homeClear">지우기</button>' : ''}<span class="grow"></span><button class="btn btn-text gray" data-act="close">취소</button><button class="btn btn-fill" data-act="homeGo" id="homeGo"${locked() ? lk() : dis(n > C.HOME_MAX || (d.home.trim() === str(pr.daangnHome).trim() && d.base.trim() === str(pr.distanceBase).trim()))}>저장</button>`);
  }
  // 판단 창 머리 갈래 글(앱 ListingSheet): 모델 물건 '모델 크로스웨이브' / '모델 모름', 다섯 갈래 '변형 Ti' 그대로
  function sheetVariant(l, src) {
    if (!l.variant) return '';
    if (isModel(src)) return RV.isUnknownModel(l.variant) ? l.variant : `모델 ${l.variant}`;
    return `변형 ${l.variant}`;
  }
  // 0.8.2 사유 창(앱 ReasonDialog, 디자인 덧붙임 3·4-7): 제목 · 머리 글 · 사유 한 줄씩(갈래가 둘 이상이면 갈래 이름) · 사기 의심만 끝 글 · [닫기]
  function listingByKey(key) {
    const hit = anyListing(key);
    if (hit) return hit.l;
    for (const src of [...prods(), ...arr(B() && B().adhoc)]) {
      for (const l of arr(src && src.listings)) for (const d of arr(l && l.dupRows)) if (d && d.key === key) return d;
    }
    return null;
  }
  function openWhy(btn) {
    const l = listingByKey(btn.dataset.key);
    const g = l ? l.grade : null;
    if (!RV.reasonsOf(g)) return;
    S.why = { key: btn.dataset.key, g, back: btn };
    S.menu = null;
    renderLayer();
    const c = $('#whyClose');
    if (c) c.focus();
  }
  function closeWhy() {
    const w = S.why;
    if (!w) return;
    S.why = null;
    renderLayer();
    // 닫으면 연 배지로 초점(다시 그려 없어졌으면 같은 매물의 보이는 배지 — 판단 창이 열려 있으면 그 안에서 먼저)
    let back = w.back && w.back.isConnected && w.back.offsetParent !== null ? w.back : null;
    if (!back) {
      const sel = `[data-act="why"][data-key="${CSS.escape(w.key)}"]`;
      back = [...document.querySelectorAll(`#layer ${sel}`), ...document.querySelectorAll(`#page ${sel}`)].find((x) => x.offsetParent !== null) || null;
    }
    if (back) back.focus();
  }
  // 까닭 창(0.8.5 T6·T8) — 사유 창과 같은 꼴(.whydlg). 카드 마켓 줄을 누르면
  function openGap(btn) {
    const p = prod(btn.dataset.pid);
    if (!p || !gapsOf(p).length) return;
    S.gap = { pid: p.id, back: btn };
    S.menu = null;
    renderLayer();
    const c = $('#gapClose');
    if (c) c.focus();
  }
  function closeGap() {
    const w = S.gap;
    if (!w) return;
    S.gap = null;
    renderLayer();
    let back = w.back && w.back.isConnected && w.back.offsetParent !== null ? w.back : null;
    if (!back) back = [...document.querySelectorAll(`#page [data-act="gap"][data-pid="${CSS.escape(w.pid)}"]`)].find((x) => x.offsetParent !== null) || null;
    if (back) back.focus();
  }
  function gapDlg() {
    const p = prod(S.gap.pid);
    const gs = gapsOf(p);
    if (!gs.length) return '';
    const head = str(p.gapHead);
    const rows = gs.map((g) => `<li class="grow" aria-label="${esc(str(g.speech) || g.line)}">${mkMark(g.m, true)}<div><span class="rt1">${esc(g.line)}</span>${str(g.sub) ? `<span class="rsub">${esc(g.sub)}</span>` : ''}</div></li>`).join('');
    return `<div class="wscrim" data-act="gapScrim"><div class="whydlg gapdlg" role="dialog" aria-modal="true" aria-labelledby="dGap"${head ? ' aria-describedby="dGapHead"' : ''}>
      <div class="wbody"><h2 id="dGap">${esc(RV.GAP_TITLE)}</h2>${head ? `<p class="whead" id="dGapHead">${esc(head)}</p>` : ''}
        <div class="wreasons"><ul class="rwlist">${rows}</ul></div></div>
      <div class="wbtns"><button type="button" class="btn btn-text" id="gapClose" data-act="gapClose">${esc(RV.WHY.close)}</button></div></div></div>`;
  }
  function whyDlg() {
    const w = S.why;
    const l = listingByKey(w.key);
    const g = (l && RV.reasonsOf(l.grade) ? l.grade : null) || w.g;
    const rs = RV.reasonsOf(g);
    if (!rs) return '';
    const kind = RV.badgeKind(g);
    const groups = RV.reasonGroups(rs);
    const body = groups.map((gr, i) => `<div class="wgroup"${i ? ' style="margin-top:16px"' : ''}>${gr.name ? `<h3 class="wgname">${esc(gr.name)}</h3>` : ''}<ul class="rwlist">${gr.items.map((r) => `<li><span class="rt1">${esc(r.t)}</span>${r.sub ? `<span class="rsub">${esc(r.sub)}</span>` : ''}</li>`).join('')}</ul></div>`).join('');
    return `<div class="wscrim" data-act="whyScrim"><div class="whydlg" role="dialog" aria-modal="true" aria-labelledby="dWhy" aria-describedby="dWhyHead">
      <div class="wbody"><h2 id="dWhy">${esc(RV.WHY[kind].title)}</h2><p class="whead" id="dWhyHead">${esc(RV.WHY.head)}</p>
        <div class="wreasons">${body}</div>${kind === 'scam' ? `<p class="wfoot">${esc(RV.WHY.foot)}</p>` : ''}</div>
      <div class="wbtns"><button type="button" class="btn btn-text" id="whyClose" data-act="whyClose">${esc(RV.WHY.close)}</button></div></div></div>`;
  }
  // 판단 창 이유 줄(0.8.7 앱 ListingSheet 와 같은 규칙): ⚠ = 사유 목록 · 판정 보류는 모델 물건에서 가격이 있을 때만(모델 모름은 Ink2, 그 밖 Ink3) ·
  // 그 밖 = 이유 한 줄(꿀매만 꿀골드). 옛 묶음 ⚠(사유 없음)는 why 한 줄
  function sheetReason(l, src) {
    const g = l.grade;
    if (!g) return '';
    const rs = RV.reasonsOf(g);
    if (rs) return reasonList(rs);
    if (g.k === 'unknown') return isModel(src) && l.price > 0 && g.why ? `<p class="facts" style="color:var(${RV.isUnknownModel(l.variant) ? '--ink2' : '--ink3'});font-weight:600">${esc(g.why)}</p>` : '';
    return g.why ? `<p class="facts" style="color:var(${g.k === 'honey' ? '--honey' : '--ink2'});font-weight:600">${esc(g.why)}</p>` : '';
  }
  // 판단 창 (C-7)
  // 그냥 검색 결과 화면에서 연 줄(0.8.7): 같은 매물이 지켜보는 물건에도 있어도 그 검색 결과의 판정·조작으로(앱 결과 화면 시트 = savedId 없음)
  function adhocHit(key) {
    const a = adhocEntry();
    if (!a) return null;
    for (const l of arr(a.listings)) {
      if (l && l.key === key) return { l, p: null, adhoc: a };
      const dd = arr(l && l.dupRows).find((x) => x && x.key === key);
      if (dd) return { l: dd, p: null, adhoc: a };
    }
    return null;
  }
  function drawerSheet() {
    const d = S.dlg;
    const hit = (d.adhoc && !d.pid && adhocHit(d.key)) || anyListing(d.key);
    if (!hit) return '';
    const l = hit.l, p = d.pid ? prod(d.pid) : hit.p;
    const t = now();
    const sheet = l.sheet && typeof l.sheet === 'object' ? l.sheet : {};
    const factsL = arr(sheet.facts).length ? arr(sheet.facts) : [l.news ? `흥정 신호 · ${l.news}` : '', l.dups > 0 ? `같은 글 ${l.dups}개 더` : ''].filter(Boolean);
    const starOn = !!l.star;
    const starPend = S.sent.some((r) => r.type === 'star' && r.key === l.key && C.isOpen(stOf(r).st));
    const words = arr(sheet.words);
    const isAdhoc = !!hit.adhoc || d.adhoc;
    // 0.8.7: 그냥 검색 매물도 앱 판단 시트처럼 '이 매물 아님'·'사기 같아요'·빼기 단어(앱 결과 화면 vm.hide·scam·excludeWord — 그 검색 결과에만)
    const aq = !p && hit.adhoc ? str(hit.adhoc.q) : '';
    const where = p ? (isPaused(p) ? null : { pid: p.id }) : aq ? { q: aq } : null;
    const exPend = (w) => where && S.sent.some((r) => (where.pid ? r.type === 'excludeWord' : r.type === 'adhocWord') && sameWhere(r, where) && (S.plain[r.id] || {}).word === w && C.isOpen(stOf(r).st));
    const hidden = where && lastHideOf(where, l.key);
    const whereAttr = where ? (where.pid ? `data-pid="${esc(where.pid)}"` : `data-q="${esc(where.q)}"`) : '';
    const hideBtn = !where ? '' : hidden ? `<span class="chg-pill">${esc(hidden.type === 'scam' ? RV.SCAM.snack : RV.SCAM.hideSnack)}</span>`
      : `<button class="btn" style="color:var(--ink2)" data-act="${where.pid ? 'hide' : 'aHide'}" data-key="${esc(l.key)}" ${whereAttr} aria-label="이 매물 아님, 이 물건에서 빼기"${lk()}>${ico('eyeoff')} 이 매물 아님</button>`;
    // 셋째 줄 '사기 같아요'(0.8.2 디자인 4-2 안 A): 전체 폭 보조 단추 · 경고 아이콘 Ink2 · '이 매물 아님'과 같은 무게
    const scamBtn = !where || hidden ? '' : `<button class="btn scambtn" style="color:var(--ink2);width:100%;margin-top:8px" data-act="scam" data-key="${esc(l.key)}" ${whereAttr} aria-label="${esc(RV.SCAM.label)}, ${esc(RV.SCAM.click)}"${lk()}>${ico('alert')} ${esc(RV.SCAM.label)}</button>`;
    // 앱 0.9.0 '이 사진처럼 생긴 것 찾기'(앱 판단 창과 같은 단추·글) — 저장한 물건에서 연 사진 있는 매물만
    const lookPend = p && S.sent.some((r) => r.type === 'lookAdd' && r.pid === p.id && C.isOpen(stOf(r).st));
    const lookBtn = !where || !where.pid || !RV.safeUrl(l.thumb) ? '' : lookPend ? `<p class="hint" style="margin-top:8px">${chgPill} 이 사진을 기준으로 다시 찾는 중</p>`
      : `<button class="btn" style="color:var(--ink2);width:100%;margin-top:8px" data-act="lookAdd" data-key="${esc(l.key)}" data-pid="${esc(where.pid)}"${lk()}>이 사진처럼 생긴 것 찾기</button><p class="hint" style="margin-top:2px">이 매물 사진을 기준 사진으로 더해요 — 제목이 달라도 생김새가 닮은 매물만 이 물건으로 봐요(조건 → 사진으로 거르기).</p>`;
    return `<div class="scrim clear" data-act="scrim"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="dL"><div class="dhead"><h2 id="dL" class="sr">판단 창</h2><span style="flex:1"></span>${xBtn}</div>
      <div class="dbody"><div class="sheet-head">${thumb(l, 'lg')}<div style="min-width:0"><p class="ltitle" style="white-space:normal;font-size:var(--fs-body-lg);font-weight:600">${esc(l.title)}</p><p class="facts sheet-meta">${mkMark(l.m, true)} ${esc([MARKET[l.m], sheetVariant(l, p || hit.adhoc), placeText(l.place), ago(l.updated, t), Number.isInteger(l.look) ? `닮음 ${l.look}%` : ''].filter(Boolean).join(' · '))}</p></div></div>
        <div class="price-row" style="margin-top:12px"><span class="price" style="font-size:var(--fs-display);line-height:32px">${esc(won(l.price))}</span>${badge(l.grade, false, l.key)}</div>
        ${sheetReason(l, p || hit.adhoc)}
        ${factsL.length ? `<div class="facts-box">${factsL.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
        <div class="sheet-acts"><a class="btn btn-fill" ${ext(l)} data-act="opened" data-key="${esc(l.key)}" data-pid="${esc(p ? p.id : '')}">${esc(MARKET[l.m] || '원 매물')}에서 열기 ${ico('ext')}<span class="sr">새 창에서 열려요</span></a>
          <button class="btn" data-act="star" data-key="${esc(l.key)}" data-pid="${esc(p ? p.id : '')}" data-on="${starOn ? 0 : 1}"${lk()}>${starPend ? `<span class="iconbtn pending" style="width:20px;height:20px">${ico('star')}</span> ${RV.STAR.sending}` : starOn ? `${ico('star', 'fill')} ${RV.STAR.remove}` : `${ico('star')} ${RV.STAR.add}`}</button>
          ${hideBtn}</div>
        ${scamBtn}
        ${lookBtn}
        ${where ? `<p class="hint">${esc(RV.SCAM.hideHint)}</p><p class="hint" style="margin-top:2px">${esc(RV.SCAM.hint)}</p>` : ''}
        ${where && words.length ? `<p class="flabel" style="margin-top:20px">이 말이 든 매물은 모두 빼기</p><p class="desc" style="margin:0">찾는 물건이 아닌 걸 가르는 말을 누르세요 · '빼고 볼 단어'에 들어가요</p>
          <div class="wchips">${words.map((w) => exPend(w) ? `<span class="cchip ex">− ${esc(w)} ${chgPill}</span>` : `<button class="cchip" data-act="${where.pid ? 'exWord' : 'aWord'}" data-w="${esc(w)}" ${whereAttr} data-key="${esc(l.key)}"${lk()}>${esc(w)}</button>`).join('')}</div>` : ''}
        ${!p && !where && isAdhoc ? '<p class="hint" style="margin-top:16px">저장한 물건에서 연 매물이 아니라 시세 판정은 참고용이에요</p>' : ''}
      </div></aside>`;
  }
  // 변화 기록 (C-11)
  function drawerWatch() {
    const w = arr(B().watches).find((x) => x && x.listing && x.listing.key === S.dlg.key);
    if (!w) return '';
    const l = w.listing, t = now();
    // 0.8.7 앱 변화 기록(WatchSheet)과 같게: 머리 '마켓 · 지켜볼 때 X → 지금 Y' · 새것부터 전부 · 줄마다 '종류 · 가격' + 메모 + 'n분 전' · 그만 보기는 모든 관심 매물
    const ev = arr(w.events).slice().reverse();
    const from = Number.isFinite(w.addedPrice) ? w.addedPrice : null;
    const head = [MARKET[l.m], `${from != null ? `지켜볼 때 ${won(from)} → ` : ''}지금 ${won(l.price)}`].filter(Boolean).join(' · ');
    const evLine = (e) => str(e.label) ? `${e.label}${Number.isFinite(e.price) ? ` · ${won(e.price)}` : ''}` : str(e.text);
    return `<div class="scrim clear" data-act="scrim"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="dW"><div class="dhead"><h2 id="dW" style="font-size:var(--fs-body-lg);font-weight:600;flex:1">${esc(l.title)}</h2>${xBtn}</div>
      <div class="dbody"><p class="ink2">${esc(head)}</p>
        <p class="flabel">변화 기록</p>${ev.length ? `<ul class="cmdlist">${ev.map((e) => `<li><span class="muted">${ico('clock')}</span><div><div class="w">${esc(evLine(e))}</div>${str(e.label) && str(e.note) ? `<div class="s"><span class="muted">${esc(e.note)}</span></div>` : ''}<div class="s"><span class="muted">${esc(ago(e.t, t))}</span></div></div></li>`).join('')}</ul>` : '<p class="hint">아직 바뀐 게 없어요</p>'}
        <div class="sheet-acts"><a class="btn btn-fill" ${ext(l)} data-act="opened" data-key="${esc(l.key)}" data-pid="${esc(w.pid || '')}">${esc(MARKET[l.m] || '원 매물')}에서 열기 ${ico('ext')}</a>
          ${w.src === 'auto' && !w.ended ? `<button class="btn" data-act="watchPin" data-key="${esc(l.key)}"${lk()}>${esc(WATCH_PIN)}</button>` : ''}<button class="btn" data-act="watchOff" data-key="${esc(l.key)}"${lk()}>그만 보기</button></div></div></aside>`;
  }
  // 명령 목록 (C-16)
  function drawerCmds() {
    const L = S.sent.filter((r) => !C.QUIET.includes(r.type) && stOf(r).st !== 'cancel').slice().reverse().slice(0, 50);
    const t = now();
    const rows = L.map((r) => {
      const s = stOf(r), line = C.lineOf(r, s, { appOff: late() });
      if (!line) return '';
      const color = line.cls === 'bad' ? 'var(--coral)' : line.cls === 'run' ? 'var(--brand-bright)' : 'var(--ink2)';
      const acts = [];
      if (line.cancel && r.n) acts.push(`<button class="btn btn-text gray btn-sm" data-act="cancel" data-id="${esc(r.id)}">취소</button>`);
      if (line.reopen && r.pid && prod(r.pid)) acts.push(`<button class="btn btn-text btn-sm" data-act="edit" data-pid="${esc(r.pid)}" data-reopen="${esc(r.id)}">새 값으로 조건 열기</button>`);
      if (line.retry && S.plain[r.id]) acts.push(`<button class="btn btn-text btn-sm" data-act="retry" data-id="${esc(r.id)}">다시 보내기</button>`);
      // 11/17: 끝난(처리 중이 아닌) 명령은 목록에서 지울 수 있다 — 이 브라우저의 기록만 지우고 앱·이슈에는 아무것도 보내지 않는다
      if (!C.isOpen(s.st)) acts.push(`<button class="btn btn-text gray btn-sm" data-act="cmdDel" data-id="${esc(r.id)}">삭제</button>`);
      return `<li><span style="color:${color}">${ico(line.icon)}</span><div><div class="w">${esc(whatOf(r))}</div><div class="s ${line.cls}">${line.lead ? `<b>${esc(line.lead)}</b> — ` : ''}${esc(line.text)} <span class="muted">· ${esc(clock(r.at, t))}</span>${isIos() && s.st === 'sent' ? '<span class="muted"> · 앱을 열면 처리해요</span>' : ''}</div>${acts.length ? `<div class="cacts">${acts.join('')}</div>` : ''}</div></li>`;
    }).join('');
    const canClear = L.some((r) => !C.isOpen(stOf(r).st));
    const clearBtn = canClear ? `<div class="cacts" style="margin:0 0 4px -8px"><button class="btn btn-text gray btn-sm" data-act="cmdClear">끝난 명령 모두 지우기</button></div>` : '';
    return `<div class="scrim clear" data-act="scrim"></div><aside class="drawer sm" role="dialog" aria-modal="true" aria-labelledby="dC"><div class="dhead"><div style="flex:1"><h2 id="dC">보낸 명령</h2><p class="desc">최근 7일 · 앱이 처리한 결과가 묶음으로 와요${isIos() ? ' · 아이폰은 앱을 열면 처리해요' : ''}</p></div>${xBtn}</div>
      <div class="dbody">${rows ? `${clearBtn}<ul class="cmdlist">${rows}</ul>` : '<p class="empty">보낸 명령이 없어요</p>'}</div></aside>`;
  }
  // 카드 ⋯ 메뉴 — 앱과 같은 6줄·같은 순서
  function menuHTML() {
    const m = S.menu, p = prod(m.pid);
    if (!p) return '';
    const i = prods().indexOf(p), n = prods().length;
    const fp = B().focusPlan;
    const focused = fp && arr(fp.ids).includes(p.id) && fp.until > now();
    const L = lk();
    // 잠시 끈 물건(R7) 메뉴는 두 줄 — 다시 켜기 · 그만 지켜보기(앱 끈 카드 ⋯ 와 같음)
    if (isPaused(p)) {
      return `<div class="menu-scrim" data-act="menuClose"></div><div class="menu" role="menu" aria-label="${esc(p.name)} 메뉴" style="top:${m.top}px;left:${m.left}px">
      <button role="menuitem" data-act="resume" data-pid="${esc(p.id)}"${L || dis(pausePending(p.id))}>${esc(C.PAUSE.resume)}</button>
      <button role="menuitem" class="coral" data-act="delete" data-pid="${esc(p.id)}"${L}>그만 지켜보기</button></div>`;
    }
    return `<div class="menu-scrim" data-act="menuClose"></div><div class="menu" role="menu" aria-label="${esc(p.name)} 메뉴" style="top:${m.top}px;left:${m.left}px">
      <button role="menuitem" data-act="edit" data-pid="${esc(p.id)}"${L || (p.cfg ? '' : ' disabled')}>조건 · 꿀매 기준 · 목표가</button>
      <button role="menuitem" data-act="identify" data-pid="${esc(p.id)}"${L}>물건 다시 정하기</button>
      <button role="menuitem" data-act="${focused ? 'focusStop' : 'focusOne'}" data-pid="${esc(p.id)}"${L}>${focused ? '집중 감시 끄기' : '집중 감시 1시간 (5분마다)'}</button>
      <button role="menuitem" data-act="move" data-pid="${esc(p.id)}" data-dir="up"${L || dis(i <= 0)}>위로</button>
      <button role="menuitem" data-act="move" data-pid="${esc(p.id)}" data-dir="down"${L || dis(i >= n - 1)}>아래로</button>
      <button role="menuitem" data-act="pause" data-pid="${esc(p.id)}"${L || dis(pausePending(p.id))}>${esc(C.PAUSE.pause)}</button>
      <button role="menuitem" class="coral" data-act="delete" data-pid="${esc(p.id)}"${L}>그만 지켜보기</button></div>`;
  }
  function renderLayer(focusFirst) {
    const el = $('#layer');
    const body = el.querySelector('.dbody');
    const keep = body ? body.scrollTop : 0;
    const wOld = el.querySelector('.whydlg');
    const inGap = !!(wOld && wOld.classList.contains('gapdlg') && wOld.contains(document.activeElement));
    const inWhy = !!(wOld && wOld.contains(document.activeElement));
    let html = '';
    if (S.menu) html = menuHTML();
    else if (S.dlg) {
      const fn = { pw: dlgPw, add: dlgAdd, identify: dlgIdentify, model: dlgModel, variant: dlgVariant, edit: dlgEdit, delete: dlgDelete, home: dlgHome, sheet: drawerSheet, watchlog: drawerWatch, cmds: drawerCmds }[S.dlg.kind];
      html = fn ? fn() : '';
      if (!html) S.dlg = null;
    }
    if (S.why && !S.menu) { const w = whyDlg(); if (w) html += w; else S.why = null; }
    if (S.gap && !S.menu && !S.why) { const w = gapDlg(); if (w) html += w; else S.gap = null; }
    el.innerHTML = html;
    if (inGap && S.gap) { const c = $('#gapClose'); if (c) c.focus(); }
    if (inWhy && S.why) { const c = $('#whyClose'); if (c) c.focus(); }
    const nb = el.querySelector('.dbody');
    if (nb && !focusFirst) nb.scrollTop = keep;
    if (focusFirst) {
      const first = S.dlg && S.dlg.kind === 'delete' ? $('#delCancel')
        : el.querySelector('.dialog input, .drawer input') || el.querySelector('.menu button:not([disabled])') || el.querySelector('.dialog button, .drawer button, .dialog a, .drawer a');
      if (first) first.focus();
    }
  }

  /* =====================================================================
   * 특수 화면 (잠금 · 첫 연결 C-17)
   * ===================================================================== */
  function renderSpecial() {
    const p = S.phase;
    if (p === 'lock') {
      const tokbox = S.needToken ? `<div class="tokbox">
          <p class="ink2">처음 한 번만: 데이터 저장소와 <b>웹 토큰</b>을 넣어 주세요. 토큰은 이 기기에 비밀번호로 잠가 둬요.</p>
          <dl class="perm"><dt>저장소</dt><dd>junggo-dash-data 하나만</dd><dt>Contents</dt><dd>읽기 (Read-only)</dd><dt>Issues</dt><dd>읽기와 쓰기 (Read and write) <span class="pill brand">명령 보내기용</span></dd><dt>기한</dt><dd>90일 (초안)</dd></dl>
          <p class="hint" style="margin:0 0 12px">Issues 쓰기는 앱에 명령을 보내는 데만 써요. 명령은 비밀번호로 잠가 보내서, 토큰만으로는 물건·조건을 바꿀 수 없어요. 묶음 파일은 이 토큰으로 못 바꿔요. 새면 GitHub 에서 그 토큰만 지우면 끝이에요.</p>
          <label class="field-l" for="lkRepo">데이터 저장소(주인/이름)</label><input id="lkRepo" type="text" autocomplete="off" spellcheck="false" value="${esc(S.repo || DEFAULT_REPO)}">
          <label class="field-l" for="lkTok">웹 토큰</label><input id="lkTok" type="password" autocomplete="off" placeholder="github_pat_…">
        </div>` : '';
      return `<form class="center" id="lockForm" aria-labelledby="lk"><h1 id="lk">${ico('lock')} 잠긴 레이더예요</h1>
        <p>앱이 판정한 결과가 이 비밀번호로 잠겨 있어요. 비밀번호는 이 기기 밖으로 나가지 않아요.</p>
        <label class="sr" for="pw">비밀번호</label><input id="pw" type="password" placeholder="비밀번호" autocomplete="current-password">
        ${tokbox}
        <p class="err" id="pwErr" ${S.lockErr ? '' : 'hidden'}>${esc(S.lockErr)}</p>
        <label class="chk"><input type="checkbox" id="remember" checked> 이 기기에서 기억하기 <span class="muted">(보기만 — 명령은 탭마다 비밀번호를 한 번 더 물어요)</span></label>
        <div class="row-actions"><button class="btn btn-fill" id="unlock" type="submit"${S.busy ? ' disabled' : ''}>${S.busy ? '여는 중…' : '열기'}</button></div></form>`;
    }
    if (p === 'loading') return `<div class="home"><section><div class="skel" style="width:140px;height:22px;margin-bottom:16px"></div>
      <div class="cards">${'<div class="skel skel-card"></div>'.repeat(4)}</div></section>
      <aside><div class="skel" style="width:120px;height:22px;margin-bottom:16px"></div>${'<div class="skel" style="height:84px;margin-bottom:8px;border-radius:16px"></div>'.repeat(2)}</aside></div>`;
    if (p === 'first') return `<section class="center"><h1>앱이 아직 결과를 올리지 않았어요</h1>
      <p>앱 설정 › 웹 대시보드 연결에서 '결과 올리기'를 켜 주세요. 켜면 다음 확인이 끝날 때 여기에 보여요.</p>
      <div class="row-actions"><a class="btn" href="./old.html${esc(location.search)}" target="_blank" rel="noopener">예전 보기</a></div></section>`;
    if (p === 'version') return `<section class="center"><h1>앱과 웹 판이 맞지 않아요</h1>
      <p>웹을 새로고침해 주세요. 그래도 같으면 앱을 새 판으로 올려 주세요.</p>
      <div class="row-actions"><button class="btn btn-fill" data-act="reload">${ico('refresh')} 새로고침</button></div></section>`;
    if (p === 'token') return `<section class="center"><h1 style="color:var(--coral)">웹 토큰이 막혔어요</h1>
      <p>설정에서 다시 넣어 주세요. 토큰 기한이 지났거나 권한이 바뀌었을 수 있어요.</p>
      <div class="row-actions"><button class="btn btn-fill" data-act="retok">토큰 다시 넣기</button></div></section>`;
    return null;
  }

  /* =====================================================================
   * 그리기
   * ===================================================================== */
  function render(o) {
    o = o || {};
    renderHead();
    const page = $('#page');
    const sp = renderSpecial();
    if (sp) { page.innerHTML = sp; $('#layer').innerHTML = ''; const pw = $('#pw'); if (pw) pw.focus(); return; }
    S.level = live().level;
    // 입력 중인 칸(검색창·결과 안에서 찾기)의 초점·커서를 지켜요
    const a = document.activeElement;
    const keepId = a && a.id && page.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'SELECT') ? a.id : '';
    const sel = keepId && a.tagName === 'INPUT' && a.type !== 'checkbox' ? [a.selectionStart, a.selectionEnd] : null;
    page.innerHTML = S.tab === 'product' ? renderProduct()
      : S.tab === 'adhoc' ? renderAdhoc()
      : S.tab === 'watch' ? renderWatch()
      : S.tab === 'inbox' ? renderInbox()
      : S.tab === 'settings' ? renderSettings()
      : renderHome();
    if (keepId) { const n = document.getElementById(keepId); if (n) { n.focus(); if (sel && n.setSelectionRange) try { n.setSelectionRange(sel[0], sel[1]); } catch { /* 검색 칸 */ } } }
    // 창에 입력 중이면 창은 그대로(뒤에서 묶음이 와도 친 글이 날아가지 않게)
    const typing = o.bg && S.dlg && ['edit', 'add', 'pw', 'home'].includes(S.dlg.kind);
    if (!typing) renderLayer();
  }
  function setPhase(p) { S.phase = p; render(); }

  // ---------- 주소(#) ↔ 보기 ----------
  function fromHash() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h.startsWith('p=')) { S.tab = 'product'; S.pid = h.slice(2); }
    else if (h === 'adhoc') S.tab = S.adhocQ ? 'adhoc' : 'home';
    else if (h === 'watch' || h === 'inbox' || h === 'settings') S.tab = h;
    else if (h === 'status') S.tab = 'settings';
    else S.tab = 'home';
  }
  function go(tab, pid) {
    // 홈 탭을 한 번 더 누르면 결과 화면을 닫고 홈으로(앱 MainScreen 과 같게)
    const h = tab === 'product' ? '#p=' + encodeURIComponent(pid) : tab === 'home' ? '#' : '#' + tab;
    S.menu = null; S.why = null; S.gap = null;
    if (location.hash === h || (h === '#' && !location.hash)) { fromHash(); render(); window.scrollTo(0, 0); }
    else location.hash = h;
  }
  window.addEventListener('hashchange', () => {
    fromHash();
    if (S.phase === 'ready') { S.dlg = null; S.why = null; S.gap = null; render(); window.scrollTo(0, 0); }
    // 화면을 옮긴 뒤 열 창(알림함 이행 줄 → 물건 정하기 '모델' 칸)
    const after = S.afterNav; S.afterNav = null;
    if (after && S.phase === 'ready') after();
  });

  // ---------- 받기 · 열기 ----------
  async function getJson(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    try { return await r.json(); } catch { return null; }
  }
  function show(bundle, bg) {
    if (RV.check(bundle)) { S.bundle = null; setPhase('version'); return; }
    S.bundle = bundle;
    S.phase = 'ready';
    afterBundle();
    render({ bg });
  }
  async function openBox(box, key) { return BOX.open(box, key, RV.LABEL); }
  async function remember(box, key, on) {
    if (on) LS.set(K_KEY, { salt: box.salt, raw: await BOX.exportKey(key) });
    else LS.del(K_KEY);
  }
  async function saveToken(box, key) {
    const sealed = await BOX.seal({ t: S.token }, key, box.salt, RV.TOKEN_LABEL, box.iter);
    LS.set(K_TOK, { salt: box.salt, iter: box.iter || BOX.ITER, repo: S.repo, box: sealed, ro: false });
  }
  async function pull(first) {
    S.pulledAt = now();
    if (LOCAL_SRC) {
      const plain = await getJson(`${LOCAL_SRC}/radar.json?t=${now()}`);
      if (plain) { show(plain, !first); return; }
      const box = await getJson(`${LOCAL_SRC}/radar.enc?t=${now()}`);
      if (!box) { if (first || !S.bundle) setPhase('first'); return; }
      return gotBox(box, first);
    }
    const res = await RV.fetchRadar({ repo: S.repo, token: S.token });
    if (!res.ok) {
      if (res.why === 'token') { S.bundle = null; setPhase('token'); return; }
      if (res.why === 'missing') { if (!S.bundle) setPhase('first'); return; }
      if (res.why === 'bad') { S.bundle = null; setPhase('version'); return; }
      if (!S.bundle) { S.lockErr = res.why === 'rate' ? 'GitHub 요청 한도에 걸렸어요 — 몇 분 뒤 다시 열어 주세요.' : '데이터를 받지 못했어요 — 인터넷 연결을 확인해 주세요.'; S.needToken = false; setPhase('lock'); }
      return;
    }
    return gotBox(res.box, first);
  }
  async function gotBox(box, first) {
    S.box = box;
    if (S.bundle && box.ct === S.lastCt) { afterBundle(); render({ bg: true }); return; }
    if (S.key && box.salt === S.salt) {
      try { const v = await openBox(box, S.key); S.lastCt = box.ct; show(v, !first); return; } catch { /* 열쇠가 바뀜 → 비밀번호 */ }
    }
    if (!S.key) {
      const k = LS.get(K_KEY);
      if (k && k.salt === box.salt && typeof k.raw === 'string') {
        try { const key = await BOX.importKey(k.raw); const v = await openBox(box, key); S.key = key; S.salt = box.salt; S.lastCt = box.ct; show(v, !first); return; } catch { LS.del(K_KEY); }
      }
    }
    S.key = null; S.cmdKey = null; S.bundle = null; S.needToken = false; S.lockErr = first ? '' : '앱의 잠금 열쇠가 바뀌었어요 — 비밀번호를 다시 넣어 주세요.';
    setPhase('lock');
  }

  async function unlock() {
    if (S.busy) return;
    const pw = $('#pw').value;
    const keep = $('#remember').checked;
    const tokIn = $('#lkTok') ? $('#lkTok').value.trim() : '';
    const repoIn = $('#lkRepo') ? $('#lkRepo').value.trim() : '';
    const fail = (msg) => { S.busy = false; S.lockErr = msg; setPhase('lock'); };
    if (!pw) return fail('비밀번호를 적어 주세요.');
    if (S.needToken && !tokIn) return fail('웹 토큰을 넣어 주세요.');
    if (S.needToken && !RV.REPO_RE.test(repoIn)) return fail("데이터 저장소는 '주인/이름' 꼴로 적어 주세요.");
    S.busy = true; S.lockErr = ''; render();
    try {
      let key = null;
      if (LOCAL_SRC) {
        const box = S.box || await getJson(`${LOCAL_SRC}/radar.enc?t=${now()}`);
        if (!box || !BOX.isBox(box)) return fail('잠근 묶음이 없어요.');
        key = await BOX.deriveKey(pw, box.salt, box.iter);
        let v;
        try { v = await openBox(box, key); } catch { return fail('비밀번호가 맞지 않아요'); }
        S.key = key; S.salt = box.salt; S.lastCt = box.ct; S.box = box;
        await remember(box, key, keep);
        S.busy = false; show(v); return;
      }
      const rt = LS.get(K_TOK);
      if (S.needToken) { S.token = tokIn; S.repo = repoIn; S.ro = false; }
      else if (!S.token && rt && rt.box) {
        key = await BOX.deriveKey(pw, rt.salt, rt.iter);
        try { const o = await BOX.open(rt.box, key, RV.TOKEN_LABEL); S.token = str(o && o.t); S.repo = rt.repo || DEFAULT_REPO; S.ro = !!rt.ro; } catch { return fail('비밀번호가 맞지 않아요'); }
      } else if (!S.token) { S.needToken = true; return fail('웹 토큰을 넣어 주세요.'); }
      const res = await RV.fetchRadar({ repo: S.repo, token: S.token });
      if (!res.ok) {
        if (res.why === 'token') { S.needToken = true; return fail(res.status === 401 ? '토큰이 맞지 않거나 기한이 지났어요.' : '이 토큰으로는 이 데이터 저장소를 볼 수 없어요 — 토큰을 만들 때 저장소를 골랐는지, 이름이 맞는지 확인해 주세요.'); }
        if (res.why === 'missing') { S.busy = false; setPhase('first'); return; }
        if (res.why === 'bad') { S.busy = false; setPhase('version'); return; }
        if (res.why === 'repo') { S.needToken = true; return fail("데이터 저장소는 '주인/이름' 꼴로 적어 주세요."); }
        return fail(res.why === 'rate' ? 'GitHub 요청 한도에 걸렸어요 — 몇 분 뒤 다시 해 주세요.' : '데이터를 받지 못했어요 — 인터넷 연결을 확인해 주세요.');
      }
      const box = res.box;
      if (!key || (rt && rt.salt !== box.salt) || S.needToken) key = await BOX.deriveKey(pw, box.salt, box.iter);
      let v;
      try { v = await openBox(box, key); } catch { return fail('비밀번호가 맞지 않아요'); }
      S.key = key; S.salt = box.salt; S.lastCt = box.ct; S.box = box; S.needToken = false;
      const wasRo = S.ro;
      await saveToken(box, key);
      if (wasRo) { const t2 = LS.get(K_TOK); if (t2) LS.set(K_TOK, { ...t2, ro: true }); }
      await remember(box, key, keep);
      S.busy = false; show(v);
    } catch {
      fail('열지 못했어요 — 새로고침한 뒤 다시 해 주세요.');
    }
  }
  // 명령 비밀번호(탭마다 한 번): 지금 묶음 상자로 맞는지 보고, 꺼낼 수 없는 열쇠를 메모리에만
  async function pwGo() {
    const d = S.dlg;
    if (!d || d.busy) return;
    const pw = $('#cmdPw') ? $('#cmdPw').value : '';
    if (!pw) { d.err = '비밀번호를 적어 주세요.'; renderLayer(); return; }
    d.busy = true; d.err = ''; renderLayer();
    try {
      const k = await C.deriveCmdKey(pw, S.box.salt, S.box.iter || BOX.ITER);
      await BOX.open(S.box, k, RV.LABEL); // 맞는 비밀번호인지
      S.cmdKey = k;
      const pend = S.pend;
      S.pend = null; S.dlg = (pend && pend.o && pend.o.back) || null;
      renderLayer();
      if (pend) await send(pend.type, pend.fields, pend.o);
      else render();
    } catch {
      d.busy = false; d.err = '비밀번호가 맞지 않아요'; renderLayer();
      const i = $('#cmdPw'); if (i) i.focus();
    }
  }

  async function boot() {
    if (location.search) $('#oldView').href = './old.html' + location.search;
    loadSent();
    fromHash();
    render();
    if (LOCAL_SRC) { await pull(true); return; }
    const rt = LS.get(K_TOK);
    if (rt && rt.repo) S.repo = rt.repo;
    if (rt) S.ro = !!rt.ro;
    const k = LS.get(K_KEY);
    if (rt && rt.box && k && k.salt === rt.salt && typeof k.raw === 'string') {
      try {
        const key = await BOX.importKey(k.raw);
        const o = await BOX.open(rt.box, key, RV.TOKEN_LABEL);
        S.token = str(o && o.t); S.key = key; S.salt = k.salt;
        await pull(true);
        if (S.sent.some((r) => r.at > now() - C.POLL_FOR_MS)) S.pollUntil = now() + C.POLL_FOR_MS;
        return;
      } catch { /* 비밀번호로 */ }
    }
    S.needToken = !(rt && rt.box);
    setPhase('lock');
  }

  /* =====================================================================
   * 동작
   * ===================================================================== */
  function csvSave(ns) {
    let rows = [], name = '';
    if (ns.startsWith('adhoc:')) { const a = adhocEntry(); if (!a) return; rows = visibleRows(rowsOf(a, ns), ns).rows; name = S.adhocQ; }
    else { const p = prod(ns); if (!p) return; rows = visibleRows(listOf(p), p.id).rows; name = p.name; }
    const blob = new Blob([RV.csv(rows, now())], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `꿀매레이더-${str(name).replace(/[\\/:*?"<>|]/g, '_')}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function doSearch(q) {
    q = str(q).trim();
    if (!q) return;
    const t = now();
    S.searchText = q;
    S.adhocQ = q; SS.set(SS_ADHOC, q); S.adhocSwap = '';
    S.ptab = 'list';
    if (C.adhocCached(B(), q, t)) { go('adhoc'); return; } // 30분 안 같은 검색어 — 보내지 않음
    if (C.adhocUse(B(), S.sent, t).full) { toast(`1시간에 ${C.ADHOC_PER_HOUR}번까지예요`); render(); return; }
    go('adhoc');
    await send('adhoc', { q });
  }
  function recentDelLater(q) {
    S.recentHidden.add(q);
    render();
    const h = setTimeout(() => { if (S.recentHidden.has(q)) send('recent', q === '*' ? { op: 'clear' } : { op: 'del', q }, { quiet: true }); }, C.TOAST_MS);
    toast(q === '*' ? '최근 검색을 지웠어요' : `'${q}' 검색 기록을 지웠어요`, { label: '되돌리기', run: () => { clearTimeout(h); S.recentHidden.delete(q); render(); } });
  }
  function pauseLater(pid) {
    const p = prod(pid);
    if (!p || isPaused(p) || pausePending(pid)) return;
    S.pauseWait = S.pauseWait || {};
    S.pauseWait[pid] = true;
    render();
    const h = setTimeout(() => { if (S.pauseWait[pid]) { delete S.pauseWait[pid]; send('pause', { pid, on: true }); } }, C.TOAST_MS);
    toast(C.PAUSE.toast(p.name), { label: C.PAUSE.undo, run: () => { clearTimeout(h); delete S.pauseWait[pid]; render(); } });
  }
  function setPref(field, value) {
    const pr = B().prefs || {};
    send('prefs', { set: { [field]: value }, base: { [field]: pr[field] === undefined ? null : pr[field] } });
  }
  function menuAt(btn, pid) {
    const r = btn.getBoundingClientRect();
    const narrow = window.innerWidth < 760;
    const left = narrow ? 16 : Math.max(8, Math.min(window.innerWidth - 248, r.right - 240));
    const H = 360; // 메뉴 줄 7개 × 48(v2 메뉴 줄 높이 48) + 안쪽
    const top = narrow ? Math.max(8, window.innerHeight - H - 16) : Math.max(8, Math.min(window.innerHeight - H, r.bottom + 4));
    S.menu = { pid, top: Math.round(top), left: Math.round(left) };
    S.opener = btn.id || null;
    renderLayer(true);
  }

  document.addEventListener('submit', (e) => {
    const id = e.target.id;
    if (id === 'lockForm') { e.preventDefault(); unlock(); }
    else if (id === 'searchForm') { e.preventDefault(); doSearch($('#q').value); }
    else if (id === 'pwForm') { e.preventDefault(); pwGo(); }
    else if (id === 'addForm') { e.preventDefault(); const b = $('#addGo'); if (b && !b.disabled) b.click(); }
    else if (id === 'shareForm') {
      e.preventDefault();
      const u = $('#shareUrl').value.trim();
      if (!C.shareOk(u)) { const er = $('#shareErr'); er.classList.add('bad'); er.focus && er.focus(); return; }
      send('share', { url: u }).then((r) => { if (r) { const i = $('#shareUrl'); if (i) i.value = ''; } });
    }
  });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act],[data-go],[data-open],[data-pick]');
    if (!t) return;
    if (t.disabled) return;
    const a = t.dataset.act;
    if (t.dataset.go) { e.preventDefault(); S.dlg = null; go(t.dataset.go); return; }
    if (t.dataset.open) { e.preventDefault(); S.dlg = null; go('product', t.dataset.open); return; }
    if (t.dataset.pick) { e.preventDefault(); S.q = ''; go('product', t.dataset.pick); return; }
    const pid = t.dataset.pid, key = t.dataset.key;
    switch (a) {
      // 창·메뉴
      case 'scrim': if (e.target === t) closeDlg(); return;
      case 'why': e.preventDefault(); openWhy(t); return;
      case 'whyScrim': if (e.target === t) closeWhy(); return;
      case 'whyClose': closeWhy(); return;
      case 'gap': e.preventDefault(); openGap(t); return;
      case 'gapScrim': if (e.target === t) closeGap(); return;
      case 'gapClose': closeGap(); return;
      case 'close': closeDlg(); return;
      case 'menuClose': S.menu = null; renderLayer(); return;
      case 'menu': e.stopPropagation(); menuAt(t, pid); return;
      case 'toast': { const tt = S.toast; S.toast = null; renderToast(); if (tt && tt.act) tt.act.run(); return; }
      case 'cmds': openDlg({ kind: 'cmds' }); return;
      case 'reload': location.reload(); return;
      case 'retok': S.needToken = true; S.lockErr = ''; S.dlg = null; setPhase('lock'); return;
      case 'forget': LS.del(K_KEY); LS.del(K_TOK); LS.del(K_CMDS); SS.del(SS_PLAIN); SS.del(SS_ADHOC); S.sent = []; S.plain = {}; S.key = null; S.cmdKey = null; S.token = ''; S.bundle = null; S.needToken = true; setPhase('lock'); return;
      // 명령 상태
      case 'cancel': { const r = S.sent.find((x) => x.id === t.dataset.id); if (r) cancel(r); return; }
      case 'retry': { const r = S.sent.find((x) => x.id === t.dataset.id); if (r) retry(r); return; }
      case 'dismiss': S.dismissed[t.dataset.id] = true; render(); return;
      // 11/17 보낸 명령 지우기 — 처리 중(열린) 명령은 남긴다(잠금·취소가 이 기록으로 돈다)
      case 'cmdDel': { S.sent = S.sent.filter((x) => x.id !== t.dataset.id || C.isOpen(stOf(x).st)); saveSent(); savePlain(); render(); return; }
      case 'cmdClear': { S.sent = S.sent.filter((x) => C.QUIET.includes(x.type) || C.isOpen(stOf(x).st)); saveSent(); savePlain(); render(); return; }
      // 홈
      case 'recentGo': doSearch(t.dataset.q); return;
      case 'recentDel': recentDelLater(t.dataset.q); return;
      case 'recentClear': recentDelLater('*'); return;
      case 'checkAll': send('check', {}); return;
      case 'add': openDlg({ kind: 'add', text: '', useCard: true }); return;
      case 'addCard': {
        const cards = arr(B().cards).length ? B().cards : C.QUICK;
        const c = cards.find((x) => x.id === t.dataset.card);
        if (!c) return;
        S.dlg = null; renderLayer();
        send('add', { q: c.keyword, card: /^(gpu:[0-9]{4}|console:ps5)$/.test(c.id) ? c.id : undefined });
        return;
      }
      case 'stopCard': {
        // 지켜보는 카드 → 홈 ⋯ '그만 지켜보기'와 같은 창. 지우거나 취소하면 '+ 물건' 창으로 돌아가요(앱 R5-2)
        const cards = arr(B().cards).length ? B().cards : C.QUICK;
        const c = cards.find((x) => x.id === t.dataset.card);
        const list = c ? C.watchingCard(c.id, prods().filter((p) => !removingPid(p.id))) : [];
        if (!list.length) return;
        S.dlg = { kind: 'delete', pids: list.map((p) => p.id), card: c.title, sel: list.length === 1 ? list[0].id : null, back: S.dlg, backFocus: t.id };
        renderLayer(true);
        return;
      }
      case 'delPick': S.dlg.sel = t.dataset.pid; renderLayer(); return;
      case 'addSugToggle': S.dlg.useCard = S.dlg.useCard === false; $('#addSug').innerHTML = sugHTML(C.suggest(S.dlg.text || ''), S.dlg.useCard !== false); return;
      case 'addGo': {
        const text = (S.dlg.text || '').trim();
        if (!text) return;
        const sug = C.suggest(text);
        const card = sug && S.dlg.useCard !== false ? sug.id : undefined;
        S.dlg = null; renderLayer();
        send('add', { q: text, card });
        return;
      }
      case 'identify': S.menu = null; openIdentify(pid); return;
      case 'idCat': S.dlg.sel.category = t.dataset.k; renderLayer(); return;
      case 'idBand': {
        const i = +t.dataset.i, sel = S.dlg.sel, mm = sel.m;
        sel.band = sel.band === i ? null : i;
        // 모델이 나뉜 물건은 고른 무리와 위쪽 전부(앱 G-16 — 한 모델을 통째로 자르지 않게)
        sel.withHigher = sel.band == null ? false : !!(mm && !mm.off && C.canSplitModels(mm.defs));
        renderLayer(); return;
      }
      // 물건 정하기 '모델' 칸(R12 4단계)
      case 'identifyModels': S.menu = null; openIdentify(pid, true); return;
      case 'mOff': { const mm = S.dlg.sel.m, o = t.dataset.v === '1'; if (o !== mm.off) { mm.off = o; mm.touched = true; } S.dlg.mMenu = null; renderLayer(); return; }
      case 'mRevert': { const mm = S.dlg.sel.m; mm.defs = mm.auto.slice(); mm.user = false; mm.off = false; mm.renamed = {}; mm.touched = true; renderLayer(); return; }
      case 'mMenu': S.dlg.mMenu = S.dlg.mMenu === t.dataset.n ? null : t.dataset.n; renderLayer(); return;
      case 'mRemove': S.dlg.mMenu = null; mEdit(C.removeModel(S.dlg.sel.m.defs, t.dataset.n)); renderLayer(); return;
      case 'mChip': S.dlg.mMenu = null; { const p0 = prod(S.dlg.pid); mEdit(C.addModel(S.dlg.sel.m.defs, t.dataset.n, p0 && p0.identify && p0.identify.models)); } renderLayer(); return;
      case 'mRename': case 'mMerge': case 'mAdd': {
        const back = S.dlg; back.mMenu = null;
        const sub = a === 'mRename' ? 'rename' : a === 'mMerge' ? 'merge' : 'add';
        openDlg({ kind: 'model', sub, from: t.dataset.n || '', text: sub === 'rename' ? t.dataset.n : '', back });
        return;
      }
      case 'mInto': S.dlg.into = t.dataset.n; renderLayer(); return;
      case 'mOk': {
        const d = S.dlg, back = d.back, mm = back.sel.m;
        const text = (($('#mText') || {}).value ?? d.text) || '';
        if (d.sub === 'rename') {
          const next = C.renameModel(mm.defs, d.from, text);
          if (JSON.stringify(next) !== JSON.stringify(mm.defs)) {
            const first = Object.keys(mm.renamed).find((k) => mm.renamed[k] === d.from) || d.from;
            mm.renamed = { ...mm.renamed, [first]: text.trim() };
            S.dlg = back; mEdit(next);
          }
        } else if (d.sub === 'merge') { S.dlg = back; if (d.into) mEdit(C.mergeModel(mm.defs, d.from, d.into)); }
        else { S.dlg = back; mEdit(C.addModel(mm.defs, text, p0m(back))); }
        S.dlg = back; renderLayer(); return;
      }
      case 'idHigher': S.dlg.sel.withHigher = !S.dlg.sel.withHigher; renderLayer(); return;
      case 'idWord': { const w = t.dataset.w; const s = S.dlg.sel.words[w] | 0; S.dlg.sel.words[w] = (s + 1) % 3; renderLayer(); return; }
      case 'idGo': {
        const p = prod(S.dlg.pid);
        if (!p) return;
        const set = C.identifySet(p, S.dlg.sel);
        // 모델 칸을 고쳤으면만 보냄(손대지 않으면 앱이 자동 목록을 계속 바꿀 수 있게 — 앱 시트와 같음)
        const mm = S.dlg.sel.m;
        if (mm && mm.touched) set.models = { defs: mm.defs, off: mm.off, user: mm.user, renamed: mm.renamed };
        S.dlg = null; renderLayer();
        send('identify', { pid: p.id, set });
        return;
      }
      case 'edit': S.menu = null; openEdit(pid, t.dataset.reopen); return;
      case 'ePct': S.form.customPct = false; S.form.thresholdPct = +t.dataset.v; renderLayer(); return;
      case 'ePctCustom': S.form.customPct = true; renderLayer(); { const i = $('#e-thresholdPct'); if (i) i.focus(); } return;
      case 'eVar': S.form.variantPick = t.dataset.v; renderLayer(); return;
      case 'eMatch': S.form.matchMode = t.dataset.v; renderLayer(); return;
      case 'eCat': S.form.category = t.dataset.v; renderLayer(); return;
      case 'eKm': S.form.maxKm = t.dataset.v === 'null' ? null : +t.dataset.v; renderLayer(); return;
      case 'eAge': S.form.maxAgeDays = +t.dataset.v; renderLayer(); return;
      case 'eSw': S.form[t.dataset.k] = !S.form[t.dataset.k]; renderLayer(); return;
      case 'eKeep': S.dlg.askClose = false; renderLayer(); return;
      case 'eDiscard': S.dlg = null; S.form = null; renderLayer(); return;
      case 'eSave': {
        const p = prod(S.dlg.pid);
        const d = C.editDiff(p, S.form);
        if (!d.changed.length) return;
        S.dlg = null; S.form = null; renderLayer();
        send('edit', { pid: p.id, set: d.set, base: d.base });
        return;
      }
      case 'unhideAll': send('unhideAll', { pid }); return;
      case 'delete': S.menu = null; openDlg({ kind: 'delete', pid }); return;
      case 'delGo': {
        const d = S.dlg, p = d.sel || d.pid;
        if (!p) return;
        S.dlg = d.back || null; renderLayer();
        if (d.back) { const c = document.getElementById(d.backFocus); if (c) c.focus(); }
        send('remove', { pid: p }, { back: d.back });
        return;
      }
      case 'move': S.menu = null; renderLayer(); send('move', { pid, dir: t.dataset.dir }); return;
      // 잠시 끄기(R7): 확인 창 없이 — 6초 '되돌리기' 토스트 뒤에 보냄(최근 검색 지우기와 같은 꼴). 다시 켜기는 바로 보냄
      case 'pause': S.menu = null; renderLayer(); pauseLater(pid); return;
      case 'resume': S.menu = null; renderLayer(); send('pause', { pid, on: false }); return;
      case 'focusOne': S.menu = null; renderLayer(); send('focus', { op: 'start', ids: [pid], hours: 1, everyMin: 5 }); return;
      case 'focusStop': S.menu = null; renderLayer(); send('focus', { op: 'stop' }); return;
      case 'check': S.dlg = null; send('check', { pid }); return;
      case 'jump': {
        e.preventDefault();
        S.area = 'all'; S.q = ''; S.mkSel = ''; S.variant = ''; S.cond = ''; S.ptab = 'list';
        go('product', pid);
        setTimeout(() => {
          const r = key && document.getElementById('r-' + key);
          if (!r) return;
          r.scrollIntoView({ block: 'center' }); r.classList.add('flash'); r.focus({ preventScroll: true });
          setTimeout(() => r.classList.remove('flash'), 1500);
        }, 0);
        return;
      }
      // 결과 화면 칩
      case 'ptab': S.ptab = t.dataset.t; render(); return;
      case 'mk': S.mkSel = S.mkSel === t.dataset.m ? '' : t.dataset.m; render(); return;
      case 'variant': S.variant = S.variant === t.dataset.v ? '' : t.dataset.v; render(); return;
      case 'cond': S.cond = S.cond === t.dataset.c ? '' : t.dataset.c; render(); return;
      case 'area': S.area = t.dataset.a; render(); return;
      case 'withUnknown': S.withUnknown = !S.withUnknown; render(); return;
      case 'allDaangn': S.allDaangn = !S.allDaangn; render(); return;
      case 'clearF': S.area = 'all'; S.q = ''; S.mkSel = ''; S.variant = ''; S.cond = ''; render(); return;
      case 'csv': csvSave(t.dataset.ns); toast('보이는 매물을 CSV로 저장했어요'); return;
      case 'matchMode': send('edit', { pid, set: { matchMode: t.dataset.v }, base: { matchMode: (prod(pid).cfg || {}).matchMode || 'title' } }); return;
      case 'basic': send('edit', { pid, set: { basicFilter: t.dataset.v === '1' }, base: { basicFilter: (prod(pid).cfg || {}).basicFilter !== false } }); return;
      // 매물
      case 'star': e.stopPropagation(); send('star', { key, pid: pid || undefined, on: t.dataset.on === '1' }); return;
      case 'hide': {
        e.stopPropagation();
        send('hide', { pid, key }).then((r) => {
          if (!r) return;
          toast(RV.SCAM.hideSnack, { label: '되돌리기', run: () => unhideRec(r, pid, key) });
        });
        return;
      }
      case 'unhideRow': { e.stopPropagation(); const r = S.sent.find((x) => x.id === t.dataset.id); undoHideRec(r); return; }
      // 0.8.7 그냥 검색 '이 매물 아님'(앱 결과 화면 vm.hide — 그 검색 결과에서만) · 되돌리기 = on false
      case 'aHide': {
        e.stopPropagation();
        const q = t.dataset.q;
        send('adhocHide', { q, key, on: true }).then((r) => {
          if (!r) return;
          toast(RV.SCAM.hideSnack, { label: '되돌리기', run: () => undoHideRec(r) });
        });
        return;
      }
      case 'aWord': send('adhocWord', { q: t.dataset.q, word: t.dataset.w, key: key || undefined }); return;
      // 0.8.7 판단 창 '사기 같아요'(앱 ListingSheet — 숨기고 판매자 숫자 기록, 시세 대비 %는 앱이 냄) · 되돌리기 = unscam(그 명령 id)
      case 'scam': {
        e.stopPropagation();
        const where = pid ? { pid } : { q: t.dataset.q };
        S.dlg = null; renderLayer();
        send('scam', { ...where, key }).then((r) => {
          if (!r) return;
          toast(RV.SCAM.snack, { label: '되돌리기', run: () => undoHideRec(r) });
        });
        return;
      }
      case 'opened': {
        e.stopPropagation();
        // 연 횟수 셈(앱 noteOpened) — 비밀번호를 아직 안 넣었으면 묻지 않고 건너뜀(작은 명령)
        if (S.cmdKey && !locked()) send('opened', { key, pid: pid || undefined }, { quiet: true });
        return; // 링크는 그대로 새 창
      }
      case 'sheet': {
        if (e.target.closest('a,button') && e.target.closest('a,button') !== t) return;
        openDlg({ kind: 'sheet', key, pid: pid || '', adhoc: t.dataset.adhoc === '1' }, t.id || null);
        return;
      }
      case 'exWord': send('excludeWord', { pid, word: t.dataset.w, key: key || undefined }); return;
      // 앱 0.9.0 사진 거르기
      case 'lookAdd': {
        e.stopPropagation();
        S.dlg = null; renderLayer();
        send('lookAdd', { pid, key }).then((r) => { if (r) toast('이 사진을 기준으로 닮은 매물을 다시 찾아요'); });
        return;
      }
      case 'lookDrop': send('lookSet', { pid, drop: t.dataset.id }); return;
      case 'lookMin': send('lookSet', { pid, min: Number(t.dataset.v) }); return;
      // 그냥 검색
      case 'adhocAgain': send('adhoc', { q: S.adhocQ }); return;
      case 'adhocCat': {
        const k = t.dataset.k || '';
        S.adhocCatPick = S.adhocCatPick || {};
        S.adhocCatPick[C.norm(S.adhocQ)] = k;
        send('adhoc', { q: S.adhocQ, category: k }); return;
      }
      case 'saveAdhoc': {
        // 열린 명령이 있거나 이미 지켜보면 또 보내지 않아요(0.8.6 W-2)
        const r0 = saveAdhocRec(S.adhocQ);
        if ((r0 && C.isOpen(stOf(r0).st)) || watchedPid(S.adhocQ)) { render(); return; }
        const a2 = adhocEntry(); if (a2 && a2.ask) openDlg({ kind: 'variant' }); else send('saveAdhoc', { q: S.adhocQ, variantPick: '' }); return;
      }
      case 'saveV': {
        S.dlg = null; renderLayer();
        const r1 = saveAdhocRec(S.adhocQ);
        if ((r1 && C.isOpen(stOf(r1).st)) || watchedPid(S.adhocQ)) { render(); return; }
        send('saveAdhoc', { q: S.adhocQ, variantPick: t.dataset.v }); return;
      }
      // 관심 매물 · 알림함
      case 'watchPin': send('watch', { key, op: 'pin' }); return;
      case 'watchOff': send('watch', { key, op: 'remove' }); return;
      case 'watchlog': openDlg({ kind: 'watchlog', key }); return;
      case 'inboxOpen': {
        const it = arr(B().inbox).find((x) => x && x.id === t.dataset.id);
        if (it && typeof it.read === 'boolean' && !isRead(it)) { S.readLocal.add(it.id); send('inboxRead', { ids: [it.id] }, { quiet: true }); render(); }
        // 모델 이행 줄(앱이 묶음 open 'identifyModels' 로 알려 줌 — 앱 SearchAlerts.opensModels): 그 물건 화면 + 물건 정하기 '모델' 칸
        if (it && it.open === 'identifyModels' && prod(it.pid)) {
          const h = '#p=' + encodeURIComponent(it.pid);
          if (location.hash === h) openIdentify(it.pid, true);
          else { S.afterNav = () => openIdentify(it.pid, true); go('product', it.pid); }
          return;
        }
        if (key && anyListing(key)) openDlg({ kind: 'sheet', key, pid: it ? it.pid || '' : '' });
        return;
      }
      case 'readAll': S.readAll = now(); send('inboxRead', { all: true }, { quiet: true }); render(); return;
      // 설정
      case 'prefPct': S.pctCustomOpen = false; setPref('defaultPct', +t.dataset.v); return;
      case 'prefPctCustom': S.pctCustomOpen = true; render(); { const i = $('#prefPctIn'); if (i) i.focus(); } return;
      case 'prefPctSave': {
        const v = ($('#prefPctIn') || {}).value || '';
        if (!/^\d+$/.test(v) || +v < C.PCT_MIN || +v > C.PCT_MAX) { $('#prefPctErr').hidden = false; return; }
        S.pctCustomOpen = false; setPref('defaultPct', +v); return;
      }
      case 'prefAuto': setPref('autoWatchN', +t.dataset.v); return;
      case 'prefInten': setPref('intensity', t.dataset.v); return;
      case 'prefQuietOn': { const q = (B().prefs || {}).quiet || { on: true, start: 1, end: 7 }; setPref('quiet', { on: !q.on, start: q.start, end: q.end }); return; }
      case 'prefQuiet': setPref('quiet', { on: true, start: +t.dataset.a, end: +t.dataset.z }); return;
      case 'prefDigest': setPref('digestOn', !(B().prefs || {}).digestOn); return;
      case 'focusPick': {
        const fp = B().focusPlan;
        S.focusPick = S.focusPick ? null : { ids: fp && fp.until > now() ? arr(fp.ids).slice(0, C.FOCUS_MAX) : [], hours: 1, every: fp && fp.everyMin === 10 ? 10 : 5 };
        render(); return;
      }
      case 'focusId': {
        const ids = S.focusPick.ids;
        const i = ids.indexOf(pid);
        if (i >= 0) ids.splice(i, 1); else if (ids.length < C.FOCUS_MAX) ids.push(pid);
        render(); return;
      }
      case 'focusH': S.focusPick.hours = +t.dataset.v; render(); return;
      case 'focusE': S.focusPick.every = +t.dataset.v; render(); return;
      case 'focusGo': { const f = S.focusPick; S.focusPick = null; send('focus', { op: 'start', ids: f.ids, hours: f.hours, everyMin: f.every }); return; }
      case 'homeDlg': { const pr = B().prefs || {}; openDlg({ kind: 'home', home: str(pr.daangnHome), base: str(pr.distanceBase) }); return; }
      case 'homeClear': S.dlg.home = ''; S.dlg.base = ''; renderLayer(); return;
      case 'homeGo': {
        const pr = B().prefs || {};
        const set = {}, base = {};
        if (S.dlg.home.trim() !== str(pr.daangnHome).trim()) { set.daangnHome = S.dlg.home.trim(); base.daangnHome = str(pr.daangnHome); }
        if (S.dlg.base.trim() !== str(pr.distanceBase).trim()) { set.distanceBase = S.dlg.base.trim(); base.distanceBase = str(pr.distanceBase); }
        if (!Object.keys(set).length) return;
        S.dlg = null; renderLayer();
        send('home', { set, base });
        return;
      }
      case 'pwGo': pwGo(); return;
      default:
    }
  });
  async function unhideRec(r, pid, key) {
    if (!r) return;
    const st = stOf(r).st;
    if (st === 'sent' && r.n) { await cancel(r); return; } // 앱이 받기 전 = 취소
    send('unhide', { pid, key });
  }
  // 숨긴 명령 하나를 되돌림(토스트·접은 줄 '되돌리기'): 앱이 받기 전이면 취소, 받았으면 그 종류의 되돌리기 명령
  //   이 매물 아님 → unhide · 사기 같아요 → unscam(ref = 그 명령 id — 앱이 그 명령이 남긴 기록 시각으로 기록까지 지움) · 그냥 검색 이 매물 아님 → adhocHide off
  async function undoHideRec(r) {
    if (!r) return;
    if (r.type === 'hide') return unhideRec(r, r.pid, r.key);
    const st = stOf(r).st;
    if (st === 'sent' && r.n) { await cancel(r); return; }
    if (r.type === 'scam') { send('unscam', { ref: r.id, key: r.key }); return; }
    if (r.type === 'adhocHide') send('adhocHide', { q: qOf(r), key: r.key, on: false });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (S.why) { e.preventDefault(); closeWhy(); return; }
      if (S.gap) { e.preventDefault(); closeGap(); return; }
      if (S.menu) { S.menu = null; renderLayer(); const b = S.opener && document.getElementById(S.opener); if (b) b.focus(); return; }
      if (S.dlg) { e.preventDefault(); closeDlg(); return; }
    }
    // 창 안에서만 Tab 이 돌아요
    if (e.key === 'Tab' && (S.dlg || S.menu || S.why || S.gap)) {
      const box = $('#layer .whydlg') || $('#layer .dialog') || $('#layer .drawer') || $('#layer .menu');
      if (box) {
        const f = [...box.querySelectorAll('button:not([disabled]),a[href],input,select,[tabindex="0"]')];
        if (f.length) {
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
        }
      }
    }
    if (S.menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const items = [...document.querySelectorAll('#layer .menu button:not([disabled])')];
      const i = items.indexOf(document.activeElement);
      const n = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      if (items[n]) { e.preventDefault(); items[n].focus(); }
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest('[data-act="sheet"],[data-act="watchlog"],[data-act="inboxOpen"],[data-act="identify"].idband');
    if (t && t === e.target && t.tagName !== 'BUTTON' && t.tagName !== 'A') { e.preventDefault(); t.click(); }
  });
  document.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id === 'fSort') { S.sort = e.target.value; render(); }
  });
  let composing = false;
  document.addEventListener('compositionstart', () => { composing = true; });
  document.addEventListener('compositionend', (e) => {
    composing = false;
    if (e.target && e.target.id === 'fQ') { S.q = e.target.value; render(); }
  });
  document.addEventListener('input', (e) => {
    const el = e.target;
    // 한글 조합 중(IME)에 다시 그리면 칸이 새로 생겨 'ㅇㅏㅅ…'처럼 낱자로 갈라져요 — 조합이 끝날 때(compositionend) 그려요(11/2 대표 제보)
    if (el.id === 'fQ') { S.q = el.value; if (!(e.isComposing || composing)) render(); return; }
    if (el.id === 'q') {
      S.searchText = el.value;
      const cached = el.value.trim() && C.adhocCached(B(), el.value, now());
      const u = C.adhocUse(B(), S.sent, now());
      $('#qUnder').hidden = !cached;
      $('#qGo').disabled = !el.value.trim() || (u.full && !cached);
      return;
    }
    if (el.id === 'mText' && S.dlg && S.dlg.kind === 'model') {
      S.dlg.text = el.value;
      const c = $('#mCount'), p = prod(S.dlg.back.pid);
      if (c && p) c.textContent = el.value.trim() ? C.MODEL_TEXT.count(C.matchCount(p.identify.models, el.value)) : '';
      return;
    }
    if (el.id === 'addText' && S.dlg && S.dlg.kind === 'add') {
      S.dlg.text = el.value;
      $('#addSug').innerHTML = sugHTML(C.suggest(el.value), S.dlg.useCard !== false);
      $('#addMany').hidden = el.value.split(/[,，]/).filter((x) => x.trim()).length <= 3;
      const b = $('#addGo'); if (!locked()) b.disabled = !el.value.trim();
      return;
    }
    if (el.dataset.field && S.dlg && S.dlg.kind === 'edit') {
      S.form[el.dataset.field] = el.value;
      const p = prod(S.dlg.pid);
      const diff = C.editDiff(p, S.form);
      // 바꾼 칸 점·수·저장 단추만 고쳐 그려요(친 글·초점은 그대로)
      document.querySelectorAll('#layer .flabel[data-f]').forEach((n) => {
        const on = diff.changed.includes(n.dataset.f);
        const dot = n.querySelector('.chgdot');
        if (on && !dot) n.insertAdjacentHTML('afterbegin', '<span class="chgdot" aria-hidden="true"></span>');
        if (!on && dot) dot.remove();
      });
      const cnt = $('#eCount'); if (cnt) cnt.innerHTML = `바꾼 칸 ${diff.changed.length}개 <span class="webonly">웹만</span>`;
      const pctOk = !S.form.customPct || (/^\d+$/.test(String(S.form.thresholdPct)) && +S.form.thresholdPct >= C.PCT_MIN && +S.form.thresholdPct <= C.PCT_MAX);
      const sv = $('#eSave'); if (sv && !locked()) sv.disabled = !diff.changed.length || !pctOk;
      if (el.dataset.field === 'thresholdPct') { const pv = p.pctPreview && p.pctPreview[String(el.value)]; const h = $('#pctHint'); if (h) h.textContent = pv || `시세보다 ${el.value}% 이상 싼 같은 물건을 꿀매로 알려요(시세는 매물이 5건 넘게 모이면 내요)`; }
      return;
    }
    if (el.dataset.hfield && S.dlg && S.dlg.kind === 'home') {
      S.dlg[el.dataset.hfield] = el.value;
      const pr = B().prefs || {};
      const n = S.dlg.home.split(/[,，]/).filter((x) => x.trim()).length;
      $('#homeMany').hidden = n <= C.HOME_MAX;
      const b = $('#homeGo'); if (!locked()) b.disabled = n > C.HOME_MAX || (S.dlg.home.trim() === str(pr.daangnHome).trim() && S.dlg.base.trim() === str(pr.distanceBase).trim());
    }
  });
  // 사진을 못 받으면 빈 사진 칸(페이지 안 onerror 없이 — 콘텐츠 보안 정책)
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest('.thumb')) { t.parentElement.classList.remove('has-img'); t.remove(); } }, true);

  // 5분마다(창을 보고 있을 때만) + 창을 다시 볼 때. 명령을 보낸 뒤엔 20초마다·10분까지 이슈 상태 + 묶음
  setInterval(() => { if ((S.phase === 'ready' || S.phase === 'first') && S.token + LOCAL_SRC && document.visibilityState === 'visible') pull(false); }, PULL_MS);
  setInterval(async () => {
    if (S.phase !== 'ready' || now() > S.pollUntil || document.visibilityState !== 'visible') return;
    await refreshIssues();
    await pull(false);
  }, C.POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && S.phase === 'ready' && now() - S.pulledAt > 30e3) pull(false);
  });
  setInterval(() => { if (S.phase !== 'ready') return; if (live().level !== S.level) render({ bg: true }); else renderHead(); }, 60e3);
  // 끝난 줄 30초 뒤 접기
  setInterval(() => { if (S.phase === 'ready' && Object.values(S.doneSeen).some((t) => now() - t < C.DONE_FOLD_MS + 6e3 && now() - t > C.DONE_FOLD_MS)) render({ bg: true }); }, 5e3);
  // 시험용 손잡이(화면 시험이 시계·폴링을 앞당길 때만 씀 — 비밀은 없음)
  window.__radarTest = { pull: () => pull(false), refresh: () => refreshIssues().then(() => pull(false)), state: () => ({ tab: S.tab, sent: S.sent.length, ro: S.ro, hasKey: !!S.cmdKey }) };
  boot();
})();
