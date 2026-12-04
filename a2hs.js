/* 宇智速「加到主畫面」說明（2026-12-04）
   跟巷口娛樂館同一套流程，畫面改成 POS 淺色風格。
   - Android Chrome：接 beforeinstallprompt，大按鈕一鍵安裝；2.5 秒沒事件改教「右上 ⋮ → 加到主畫面」
   - iPhone Safari：三步圖解（分享 → 加入主畫面 → 加入）；iOS 26 精簡版先點「⋯」；iPad 箭頭指右上
   - iPhone 非 Safari：改用 Safari＋複製網址
   - LINE 內建：大按鈕帶 ?openExternalBrowser=1；FB/IG 內建：教學＋複製網址
   - 舊電腦：說明 Chrome／Edge 網址列的安裝圖示
   - 已安裝（standalone / navigator.standalone）不自動提示；「下次再說」或叉叉記 3 天
   - 不註冊 service worker（POS 用自己的 sw.js 做離線快取）
   預覽：?sim=ios|android|line|fb|ig 假裝該環境；?pwa_reset=1 清除記憶 */
(function () {
  'use strict';
  var Q; try { Q = new URLSearchParams(location.search); } catch (e) { return; }
  var W = window, D = document;
  var KEY_SNOOZE = 'yzsu_pos_a2hs_snooze', KEY_DONE = 'yzsu_pos_a2hs_done', DAYS = 3;
  var APP = '宇智速 POS';
  var RM = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  if (Q.get('pwa_reset') === '1') { lsDel(KEY_SNOOZE); lsDel(KEY_DONE); }

  var SIM = {
    ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    line: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.5.0',
    fb: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]',
    ig: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0',
    ipad: 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
    iosother: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1'
  };
  var UA = (Q.get('sim') && SIM[Q.get('sim')]) || navigator.userAgent || '';
  var HAS_SIM = !!(Q.get('sim') && SIM[Q.get('sim')]);

  function isStandalone() {
    try {
      if (W.navigator.standalone === true) return true;
      return !!(W.matchMedia && (W.matchMedia('(display-mode: standalone)').matches || W.matchMedia('(display-mode: fullscreen)').matches));
    } catch (e) { return false; }
  }
  function detect() {
    if (/Line\//i.test(UA)) return 'line';
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(UA)) return 'fb';
    if (/Instagram/i.test(UA)) return 'ig';
    var ios = /iPhone|iPad|iPod/i.test(UA) || (/Macintosh/i.test(UA) && (navigator.maxTouchPoints || 0) > 1);
    if (ios) {
      if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(UA)) return 'ios-other';
      return /iPad/i.test(UA) || (/Macintosh/i.test(UA) && !/iPhone|iPod/i.test(UA)) ? 'ipad' : 'ios';
    }
    if (/Android/i.test(UA)) return 'android';
    return 'other';
  }
  function snoozed() { var t = parseInt(lsGet(KEY_SNOOZE) || '0', 10); return t && Date.now() < t; }
  function snooze() { lsSet(KEY_SNOOZE, String(Date.now() + DAYS * 86400000)); }
  function blocked() { return isStandalone() || lsGet(KEY_DONE) === '1' || snoozed(); }
  function haptic(p) { try { if (navigator.vibrate) navigator.vibrate(p || [10, 40, 14]); } catch (e) {} }

  var ENV = detect(), deferred = null, current = null, arrow = null, originBtn = null, androidTimer = 0;

  if (isStandalone()) lsSet(KEY_DONE, '1');

  function el(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function removeNow() { if (current) { current.remove(); current = null; } if (arrow) { arrow.remove(); arrow = null; } }
  function closeUI(rememberIt) {
    if (rememberIt) snooze();
    var c = current, a = arrow; current = null; arrow = null; originBtn = null;
    if (a) a.remove();
    if (!c) return;
    c.classList.add('out'); setTimeout(function () { c.remove(); }, RM ? 80 : 150);
  }
  function extUrl() {
    try { var u = new URL(location.href); u.searchParams.delete('pwa_reset'); u.searchParams.delete('sim'); u.searchParams.set('openExternalBrowser', '1'); return u.toString(); }
    catch (e) { return location.href + (location.href.indexOf('?') < 0 ? '?' : '&') + 'openExternalBrowser=1'; }
  }
  function plainUrl() {
    try { var u = new URL(location.href); ['openExternalBrowser', 'pwa_reset', 'sim', 'preview'].forEach(function (k) { u.searchParams.delete(k); }); u.hash = ''; return u.toString(); }
    catch (e) { return location.href; }
  }
  function copyText(txt, btn, okLabel) {
    function done() { if (btn) { btn.textContent = okLabel || '已複製 ✓'; } haptic([10, 40, 14]); }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, fallback); return; }
    } catch (e) {}
    fallback();
    function fallback() {
      try { var t = D.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0;left:-999px'; D.body.appendChild(t); t.select(); D.execCommand('copy'); t.remove(); done(); } catch (e) { if (btn) btn.textContent = '請長按網址複製'; }
    }
  }
  function setOrigin(box, origin) {
    if (!origin || !origin.getBoundingClientRect) return;
    try {
      var b = origin.getBoundingClientRect();
      box.style.transformOrigin = (b.left + b.width / 2 - box.offsetLeft) + 'px ' + (b.top + b.height / 2 - box.offsetTop) + 'px';
    } catch (e) {}
  }
  function overlay(inner, label, origin) {
    removeNow();
    var ov = el('div', 'pwa-ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', label || '加到主畫面');
    ov.innerHTML = '<div class="pwa-panel">' + inner + '</div>';
    D.body.appendChild(ov); current = ov;
    var box = ov.firstChild;
    setOrigin(box, origin || originBtn);
    void ov.offsetWidth; ov.classList.add('open');
    ov.addEventListener('click', function (e) { if (e.target === ov) closeUI(true); });
    return ov;
  }
  function arrowDown(label) {
    var a = el('div', 'pwa-arrow', '<span>' + label + '</span><svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 6v34M12 28l16 18 16-18" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    D.body.appendChild(a); arrow = a; return a;
  }
  function arrowUp(label, cls) {
    var a = el('div', 'pwa-arrow ' + (cls || 'up'), '<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 50V16M12 28L28 10l16 18" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>' + label + '</span>');
    D.body.appendChild(a); arrow = a; return a;
  }

  /* ---------- 圖解（SVG，一步一圖） ---------- */
  var BLUE = '#0a84ff', ORANGE = '#FF6B2C', INK = '#141413';
  function shareIcon(x, y, c) { return '<g transform="translate(' + x + ',' + y + ')" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M-8 -2H-12V13H12V-2H8"/><path d="M0 9V-14M-6 -8L0 -14L6 -8"/></g>'; }
  function ring(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="24" fill="rgba(255,107,44,.18)" stroke="' + ORANGE + '" stroke-width="4"/><circle class="pwa-ring" cx="' + x + '" cy="' + y + '" r="22" fill="none" stroke="' + ORANGE + '" stroke-width="3"/>'; }
  var PIC1 = '<svg viewBox="0 0 300 196" role="img" aria-label="Safari 下方工具列，分享鍵用橘色圈起來">' +
    '<text x="150" y="22" text-anchor="middle" font-size="16" font-weight="800" fill="' + INK + '">看到這排？點「分享」</text>' +
    '<rect x="14" y="32" width="272" height="52" rx="14" fill="#e9eaee"/>' +
    '<g fill="none" stroke="' + BLUE + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M56 48L47 58L56 68"/><path d="M104 48L113 58L104 68"/>' +
    '<path d="M196 50h22a4 4 0 0 1 4 4v18h-30V54a4 4 0 0 1 4-4zM207 50v22" transform="translate(10,-2)"/><rect x="238" y="48" width="22" height="20" rx="4"/></g>' +
    ring(150, 58) + shareIcon(150, 58, BLUE) +
    '<text x="150" y="112" text-anchor="middle" font-size="15" font-weight="700" fill="#6B6A63">只看到「⋯」或「≡」？先點它</text>' +
    '<rect x="14" y="122" width="272" height="52" rx="26" fill="#e9eaee"/>' +
    '<text x="110" y="154" text-anchor="middle" font-size="16" font-weight="700" fill="#555">宇智速 POS</text>' +
    '<circle cx="252" cy="148" r="24" fill="rgba(255,107,44,.18)" stroke="' + ORANGE + '" stroke-width="4"/>' +
    '<g fill="#333"><circle cx="241" cy="148" r="3.6"/><circle cx="252" cy="148" r="3.6"/><circle cx="263" cy="148" r="3.6"/></g>' +
    '<text x="150" y="190" text-anchor="middle" font-size="15" font-weight="800" fill="' + ORANGE + '">再點「分享」</text></svg>';
  var PIC2 = '<svg viewBox="0 0 300 190" role="img" aria-label="分享選單，加入主畫面一列用橘色框起來">' +
    '<rect x="26" y="8" width="248" height="178" rx="20" fill="#f2f2f7"/>' +
    '<rect x="40" y="20" width="220" height="32" rx="10" fill="#fff"/><text x="56" y="43" font-size="17" font-weight="600" fill="#333">拷貝</text>' +
    '<rect x="40" y="58" width="220" height="32" rx="10" fill="#fff"/><text x="56" y="81" font-size="17" font-weight="600" fill="#333">加入書籤</text>' +
    '<rect x="36" y="98" width="228" height="44" rx="12" fill="#fff" stroke="' + ORANGE + '" stroke-width="5"/>' +
    '<g fill="none" stroke="#222" stroke-width="2.6" stroke-linecap="round"><rect x="50" y="108" width="24" height="24" rx="6"/><path d="M62 114v12M56 120h12"/></g>' +
    '<text x="86" y="127" font-size="20" font-weight="900" fill="#111">加入主畫面</text>' +
    '<rect x="40" y="150" width="220" height="30" rx="10" fill="#fff" opacity=".6"/><text x="56" y="171" font-size="16" font-weight="600" fill="#888">更多…</text>' +
    '</svg>';
  var PIC3 = '<svg viewBox="0 0 300 190" role="img" aria-label="加入主畫面畫面，右上角「加入」用橘色圈起來">' +
    '<rect x="14" y="8" width="272" height="178" rx="20" fill="#f2f2f7"/>' +
    '<text x="40" y="46" text-anchor="middle" font-size="17" font-weight="600" fill="' + BLUE + '">取消</text>' +
    '<text x="140" y="46" text-anchor="middle" font-size="17" font-weight="800" fill="#111">加入主畫面</text>' +
    '<circle cx="250" cy="40" r="30" fill="rgba(255,107,44,.2)" stroke="' + ORANGE + '" stroke-width="4"/><circle class="pwa-ring" cx="250" cy="40" r="26" fill="none" stroke="' + ORANGE + '" stroke-width="3"/>' +
    '<text x="250" y="47" text-anchor="middle" font-size="20" font-weight="900" fill="' + BLUE + '">加入</text>' +
    '<rect x="26" y="74" width="248" height="76" rx="14" fill="#fff"/>' +
    '<image href="icon-192.png" x="40" y="86" width="52" height="52"/>' +
    '<text x="108" y="120" font-size="20" font-weight="800" fill="#111">宇智速 POS</text>' +
    '<text x="150" y="174" text-anchor="middle" font-size="14" font-weight="600" fill="#777">名字不用改</text></svg>';
  var STEPS = [
    { pic: PIC1, big: '點畫面最下面的<b>「分享」</b>', small: '找不到？先點右下角「⋯」（或左邊的「≡」），再點「分享」', arrow: true },
    { pic: PIC2, big: '往上滑，點<b>「加入主畫面」</b>', small: '沒看到？先點選單裡的「更多」' },
    { pic: PIC3, big: '點右上角的<b>「加入」</b>', small: '完成後桌面會多一個「' + APP + '」圖示，以後點它就能收銀' }
  ];
  var PIC_DESK = '<svg viewBox="0 0 300 120" role="img" aria-label="電腦瀏覽器網址列右邊的安裝圖示">' +
    '<rect x="8" y="20" width="284" height="76" rx="14" fill="#e9eaee" stroke="' + INK + '" stroke-width="3"/>' +
    '<rect x="20" y="36" width="200" height="44" rx="12" fill="#fff" stroke="#C9C5B6" stroke-width="2"/>' +
    '<text x="34" y="64" font-size="14" font-weight="700" fill="#6B6A63">這個網站的網址</text>' +
    '<circle cx="250" cy="58" r="28" fill="rgba(196,248,42,.35)" stroke="' + INK + '" stroke-width="3"/><circle class="pwa-ring" cx="250" cy="58" r="26" fill="none" stroke="' + ORANGE + '" stroke-width="3"/>' +
    '<g fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="236" y="46" width="28" height="22" rx="3"/><path d="M242 46v-4a8 8 0 0 1 16 0v4"/><path d="M250 54v8M246 58h8"/></g>' +
    '</svg>';

  function showIOS(isPad) {
    var idx = 0;
    var ov = overlay('', '加到主畫面教學', originBtn);
    var panel = ov.firstChild; panel.style.position = 'relative';
    var xb = el('button', 'pwa-link tiny pwa-x', '✕ 關閉'); xb.setAttribute('aria-label', '關閉');
    var step = el('div', 'pwa-step'), body = el('div', 'pwa-slide'), dots = el('div', 'pwa-dots', '<i></i><i></i><i></i>');
    var next = el('button', 'pwa-btn'), back = el('button', 'pwa-link');
    next.type = back.type = xb.type = 'button';
    next.id = 'pwa-next'; back.id = 'pwa-later';
    panel.appendChild(xb); panel.appendChild(step); panel.appendChild(body); panel.appendChild(dots); panel.appendChild(next); panel.appendChild(back);
    xb.onclick = function () { closeUI(true); };
    function render() {
      var s = STEPS[idx];
      step.textContent = '第 ' + (idx + 1) + ' 步 ／ 共 3 步';
      body.className = ''; void body.offsetWidth; body.className = 'pwa-slide';
      body.innerHTML = '<div class="pwa-pic">' + s.pic + '</div><p class="pwa-big">' + s.big + '</p><p class="pwa-small">' + s.small + '</p>';
      [].forEach.call(dots.children, function (d, i) { d.className = i === idx ? 'on' : ''; });
      next.textContent = idx < 2 ? '下一步 ›' : '我知道了';
      back.textContent = idx === 0 ? '下次再說' : '‹ 回上一步';
      back.id = idx === 0 ? 'pwa-later' : 'pwa-back';
      if (arrow) { arrow.classList.toggle('hide', !s.arrow); }
    }
    next.onclick = function () { haptic(12); if (idx < 2) { idx++; render(); } else closeUI(true); };
    back.onclick = function () { if (idx === 0) closeUI(true); else { idx--; render(); } };
    if (isPad) arrowUp('分享鍵在右上角', 'ipad'); else arrowDown('最下面這一排');
    render();
    setTimeout(function () { try { next.focus({ preventScroll: true }); } catch (e) {} }, 80);
  }

  function showLine() {
    var isIOS = /iPhone|iPad|iPod/i.test(UA);
    var pic = '<svg viewBox="0 0 300 150" role="img" aria-label="LINE 畫面，右上角選單">' +
      '<rect x="14" y="8" width="272" height="134" rx="16" fill="#e9eaee"/><rect x="14" y="8" width="272" height="36" rx="16" fill="#06c755"/><rect x="14" y="30" width="272" height="14" fill="#06c755"/>' +
      '<text x="30" y="33" font-size="15" font-weight="800" fill="#fff">✕</text><text x="150" y="33" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">宇智速 POS</text>' +
      '<circle cx="258" cy="26" r="20" fill="rgba(255,107,44,.28)" stroke="' + ORANGE + '" stroke-width="4"/><circle class="pwa-ring" cx="258" cy="26" r="18" fill="none" stroke="' + ORANGE + '" stroke-width="3"/>' +
      '<g fill="#fff"><circle cx="258" cy="17" r="3"/><circle cx="258" cy="26" r="3"/><circle cx="258" cy="35" r="3"/></g>' +
      '<text x="150" y="100" text-anchor="middle" font-size="20" font-weight="900" fill="#333">這裡不能加到主畫面</text>' +
      '<text x="150" y="126" text-anchor="middle" font-size="16" font-weight="700" fill="#666">要換成瀏覽器開</text></svg>';
    var ov = overlay('<div class="pwa-step">先換成瀏覽器</div><div class="pwa-pic">' + pic + '</div>' +
      '<p class="pwa-big">按大按鈕，<b>用瀏覽器開</b></p>' +
      '<a class="pwa-btn" id="pwa-ext" href="' + extUrl().replace(/"/g, '&quot;') + '">用瀏覽器開啟</a>' +
      '<p class="pwa-small" style="margin-top:12px">沒反應？點右上角「⋮」（或「⋯」）→ 選「' + (isIOS ? '用 Safari 開啟' : '用預設瀏覽器開啟') + '」</p>' +
      '<button type="button" class="pwa-link" id="pwa-later">下次再說</button>', '請用瀏覽器開啟', originBtn);
    ov.querySelector('#pwa-later').onclick = function () { closeUI(true); };
    ov.querySelector('#pwa-ext').addEventListener('click', function () { haptic(12); });
    arrowUp('或點這裡的選單');
  }

  function showSocial() {
    var android = /Android/i.test(UA);
    var host = location.host + location.pathname;
    var pic = '<svg viewBox="0 0 300 130" role="img" aria-label="右上角選單">' +
      '<rect x="14" y="8" width="272" height="114" rx="16" fill="#e9eaee"/><rect x="14" y="8" width="272" height="36" rx="16" fill="#ffffff"/><rect x="14" y="30" width="272" height="14" fill="#fff"/>' +
      '<circle cx="258" cy="26" r="20" fill="rgba(255,107,44,.28)" stroke="' + ORANGE + '" stroke-width="4"/><circle class="pwa-ring" cx="258" cy="26" r="18" fill="none" stroke="' + ORANGE + '" stroke-width="3"/>' +
      '<g fill="#333"><circle cx="248" cy="26" r="3"/><circle cx="258" cy="26" r="3"/><circle cx="268" cy="26" r="3"/></g>' +
      '<text x="150" y="92" text-anchor="middle" font-size="19" font-weight="900" fill="#333">點右上角「⋯」</text>' +
      '<text x="150" y="114" text-anchor="middle" font-size="16" font-weight="700" fill="#666">選「在瀏覽器中開啟」</text></svg>';
    var chrome = android ? '<a class="pwa-btn" id="pwa-chrome" href="intent://' + host.replace(/"/g, '') + location.search.replace(/"/g, '') + '#Intent;scheme=https;package=com.android.chrome;end">用 Chrome 開啟</a>' : '';
    var ov = overlay('<div class="pwa-step">先換成瀏覽器</div><div class="pwa-pic">' + pic + '</div>' +
      '<p class="pwa-big">請先<b>用瀏覽器開啟</b></p>' +
      chrome +
      '<button type="button" class="pwa-btn' + (android ? ' alt' : '') + '" id="pwa-copy">複製網址</button>' +
      '<p class="pwa-small" style="margin-top:12px">' + (android ? '或複製網址，貼到 Chrome' : '複製後，打開 Safari，貼到最上面的網址列') + '</p>' +
      '<button type="button" class="pwa-link" id="pwa-later">下次再說</button>', '請用瀏覽器開啟', originBtn);
    ov.querySelector('#pwa-later').onclick = function () { closeUI(true); };
    ov.querySelector('#pwa-copy').onclick = function () { copyText(plainUrl(), this); };
    arrowUp('點這裡的「⋯」');
  }

  function showIOSOther() {
    var ov = overlay('<div class="pwa-step">請改用 Safari</div>' +
      '<p class="pwa-big" style="margin-top:14px">加到主畫面，要用 <b>Safari</b> 開</p>' +
      '<p class="pwa-small">① 按「複製網址」<br>② 打開 Safari（藍色指南針）<br>③ 貼到最上面的網址列</p>' +
      '<button type="button" class="pwa-btn" id="pwa-copy">複製網址</button>' +
      '<button type="button" class="pwa-link" id="pwa-later">下次再說</button>', '請改用 Safari', originBtn);
    ov.querySelector('#pwa-later').onclick = function () { closeUI(true); };
    ov.querySelector('#pwa-copy').onclick = function () { copyText(plainUrl(), this); };
  }

  function showDesktop() {
    var ov = overlay('<div class="pwa-step">用電腦時這樣加</div>' +
      '<div class="pwa-pic">' + PIC_DESK + '</div>' +
      '<p class="pwa-big">看網址列右邊的<b>「安裝」圖示</b></p>' +
      '<p class="pwa-small">用 Chrome 或 Edge 打開這個網址，點網址列右邊的安裝圖示（電腦加號），就能加到桌面或工作列。以後直接點圖示開，不用再找網址。</p>' +
      '<button type="button" class="pwa-btn" id="pwa-ok">我知道了</button>' +
      '<button type="button" class="pwa-link" id="pwa-later">下次再說</button>', '加到電腦桌面', originBtn);
    ov.querySelector('#pwa-ok').onclick = function () { closeUI(true); };
    ov.querySelector('#pwa-later').onclick = function () { closeUI(true); };
  }

  function showAlready() {
    overlay('<div class="pwa-step">已加入主畫面</div>' +
      '<p class="pwa-big" style="margin-top:16px">已經在主畫面了！</p>' +
      '<p class="pwa-small">以後直接點「' + APP + '」圖示就能開，不用再記網址。</p>' +
      '<button type="button" class="pwa-btn" id="pwa-ok">好的</button>', '已加入主畫面', originBtn)
      .querySelector('#pwa-ok').onclick = function () { closeUI(false); };
  }

  function bar(inner, label) {
    removeNow();
    var b = el('div', 'pwa-bar', inner); b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', label || '加到主畫面');
    D.body.appendChild(b); current = b;
    void b.offsetWidth; b.classList.add('open');
    return b;
  }
  function toast(msg) {
    var b = bar('<p class="pwa-big" style="margin:6px 0 10px">' + msg + '</p>', '完成');
    setTimeout(function () { if (current === b) closeUI(false); }, 2600);
  }
  function showInstallBar() {
    if (androidTimer) { clearTimeout(androidTimer); androidTimer = 0; }
    var b = bar('<p class="pwa-big">把「' + APP + '」放到手機桌面</p><p class="pwa-small">以後點桌面圖示，一下就能收銀</p>' +
      '<button type="button" class="pwa-btn" id="pwa-go">加到主畫面</button>' +
      '<button type="button" class="pwa-link" id="pwa-later">下次再說</button>', '加到主畫面');
    b.querySelector('#pwa-later').onclick = function () { closeUI(true); };
    b.querySelector('#pwa-go').onclick = function () {
      haptic(12);
      var d = deferred; if (!d) return;
      deferred = null;
      try {
        d.prompt();
        d.userChoice.then(function (r) {
          if (r && r.outcome === 'accepted') { lsSet(KEY_DONE, '1'); toast('已加入主畫面'); }
          else closeUI(true);
        }, function () { closeUI(true); });
      } catch (e) { closeUI(true); }
    };
  }
  function showAndroidManual() {
    if (androidTimer) { clearTimeout(androidTimer); androidTimer = 0; }
    var b = bar('<p class="pwa-big">把「' + APP + '」放到手機桌面</p>' +
      '<p class="pwa-small">點右上角「<b>⋮</b>」→ 選<b>「加到主畫面」</b>（或「安裝應用程式」）</p>' +
      '<button type="button" class="pwa-btn" id="pwa-ok">我知道了</button>' +
      '<button type="button" class="pwa-link tiny" id="pwa-done">我已經加過了</button>');
    b.querySelector('#pwa-ok').onclick = function () { closeUI(true); };
    b.querySelector('#pwa-done').onclick = function () { lsSet(KEY_DONE, '1'); closeUI(false); };
    arrowUp('在這裡點「⋮」');
  }

  function present(force) {
    if (current) removeNow();
    if (isStandalone() || lsGet(KEY_DONE) === '1') { if (force) showAlready(); return; }
    if (ENV === 'line') showLine();
    else if (ENV === 'fb' || ENV === 'ig') showSocial();
    else if (ENV === 'ios') showIOS(false);
    else if (ENV === 'ipad') showIOS(true);
    else if (ENV === 'ios-other') showIOSOther();
    else if (ENV === 'android') {
      if (deferred) showInstallBar();
      else {
        androidTimer = setTimeout(function () {
          androidTimer = 0;
          if (current || (!force && blocked())) return;
          if (deferred) showInstallBar(); else showAndroidManual();
        }, 2500);
      }
    } else {
      if (deferred) showInstallBar(); else showDesktop();
    }
  }

  function maybeShow(reason) {
    /* reason: 'onboard' 建店完成後；'visit' 第二次開啟（已有店家再進來） */
    if (blocked()) return;
    if (current || androidTimer) return;
    if (reason === 'visit' && HAS_SIM) { present(false); return; }
    if (reason === 'visit' || reason === 'onboard' || reason === 'sim') present(false);
  }

  W.addEventListener('beforeinstallprompt', function (e) {
    try { e.preventDefault(); } catch (x) {}
    deferred = e;
    if (androidTimer) { clearTimeout(androidTimer); androidTimer = 0; }
    if (current && current.classList.contains('pwa-bar') && current.querySelector('#pwa-ok')) {
      /* 原本在顯示手動教學，改成一鍵安裝 */
    }
    if (!blocked() && (ENV === 'android' || ENV === 'other')) {
      try { if (current) return; showInstallBar(); } catch (x) {}
    }
  });
  W.addEventListener('appinstalled', function () { lsSet(KEY_DONE, '1'); deferred = null; if (current) toast('已加入主畫面'); });

  /* 預覽參數：有 ?sim= 時，等一下自動跳出（方便截圖與測試），不擋建店流程的一般開啟 */
  if (HAS_SIM && !isStandalone()) {
    var bootSim = function () { setTimeout(function () { if (!current && !blocked()) maybeShow('sim'); }, 600); };
    if (D.readyState === 'complete' || D.readyState === 'interactive') bootSim();
    else D.addEventListener('DOMContentLoaded', bootSim);
  }

  W.YZSU_a2hs = {
    env: ENV,
    isStandalone: isStandalone,
    isBlocked: blocked,
    open: function (origin) {
      originBtn = origin || null;
      if (androidTimer) { clearTimeout(androidTimer); androidTimer = 0; }
      present(true);
    },
    maybeShow: maybeShow,
    close: function (remember) { closeUI(!!remember); },
    reset: function () { lsDel(KEY_SNOOZE); lsDel(KEY_DONE); }
  };
})();
