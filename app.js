/* 宇智速｜30 秒免費 POS 試用版 — 純前端、零建置依賴
   資料都存在這台裝置的瀏覽器 localStorage，換裝置不會跟著走。 */
(function () {
'use strict';

/* =========================================================
   一、後台回報接孔
   ---------------------------------------------------------
   正式網址（yzsueuudpwos-lab.github.io/pos/）才會送到宇智速自家後台（Mac mini）；
   在本機或其他網址打開時 TRACK_API_BASE 為空字串：完全不發任何網路請求。
   事件以 POST {BASE}/event 送出（text/plain 的 JSON，免預檢請求），
   失敗一律靜默，絕不影響老闆收銀；收銀本身不需要網路，離線照常可用。
   只送「店名／聯絡方式／試用日期／結帳筆數與金額」，不送品項明細與照片。
   ========================================================= */
const POS_API_PROD = 'https://mac-mini.taild7e31a.ts.net/pos/api';
const TRACK_API_BASE = (typeof window !== 'undefined' && window.__YZSU_POS_API__) || (location.hostname === 'yzsueuudpwos-lab.github.io' ? POS_API_PROD : '');

function visitorId() {
  try {
    let v = localStorage.getItem('yzsu_pos_vid');
    if (!v) { v = 'v' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem('yzsu_pos_vid', v); }
    return v;
  } catch (e) { return 'v-anon'; }
}
/** type: 'visit' | 'register' | 'checkout' | 'restart'（到期後選「重新建立資料」）| 'wish'（許願）| 'menuview'（客人掃桌卡看菜單）
    另有 'unlock' 供開通碼成功時使用 */
function trackPosEvent(type, payload) {
  if (!TRACK_API_BASE) return;               // 預覽模式：不外送
  try {
    const url = TRACK_API_BASE.replace(/\/+$/, '') + '/event';
    const body = JSON.stringify(Object.assign({ type: type, ts: Date.now(), vid: visitorId(), app: 'pos-trial-v2' }, payload || {}));
    if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }))) return;
    fetch(url, { method: 'POST', body: body, keepalive: true, mode: 'cors', headers: { 'Content-Type': 'text/plain' } }).catch(function () {});
  } catch (e) { /* 靜默降級 */ }
}

/* =========================================================
   二、基本工具
   ========================================================= */
const KEY = 'yzsu_pos_trial_v1';
const DAY = 86400000, TRIAL_DAYS = 37, REMIND_DAYS = 7;
const SITE_URL = 'https://yzsueuudpwos-lab.github.io/yzsu/';
const LINE_CS_URL = 'https://lin.ee/sp7xKD6';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const hm = ts => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const PAYS = { cash: '現金', linepay: 'LINE Pay', jko: '街口支付' };
const PAYCLS = { cash: 'cash', linepay: 'lp', jko: 'jk' };

const CHECK = '<svg class="chk-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg>';

/* =========================================================
   三、狀態與儲存
   ========================================================= */
let S = load();
const ui = { tab: 'pos', filter: new Set(), pay: 'cash', cart: [], quick: new Set(), reportDate: null, preview: false, chipsSig: '', printSub: 'qr' };
const addDraft = { name: '', cat: '', price: '', img: '' };
const wishDraft = { text: '', contact: null };
let editDraft = null;

function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && typeof j === 'object') return Object.assign({ shop: null, products: [], orders: [] }, j); } catch (e) {}
  return { shop: null, products: [], orders: [] };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { toast('儲存空間滿了，請先刪掉幾張商品照片再試試'); return false; }
}

/* =========================================================
   四、內建 SVG 食物縮圖（免外連，不會破圖）
   ========================================================= */
const INK = '#141413';
function bowl(soup, tops) {
  return `<ellipse cx="60" cy="100" rx="30" ry="5" fill="rgba(20,20,19,.12)"/>
  <path d="M20 58h80c0 26-16 42-40 42S20 84 20 58z" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M34 90h52" stroke="${soup}" stroke-width="0"/>
  <ellipse cx="60" cy="58" rx="40" ry="10" fill="${soup}" stroke="${INK}" stroke-width="3.5"/>
  <path d="M30 57c6-4 8 4 14 0s8 4 14 0 8 4 14 0 8 4 14 0" fill="none" stroke="#FFE9A8" stroke-width="3" stroke-linecap="round"/>
  <path d="M26 20c-4 6 4 8 0 14M60 14c-4 6 4 8 0 14M94 20c-4 6 4 8 0 14" fill="none" stroke="#C9C5B6" stroke-width="3" stroke-linecap="round" opacity=".8"/>${tops}`;
}
const TOP_EGG = '<ellipse cx="48" cy="55" rx="11" ry="7" fill="#fff" stroke="#141413" stroke-width="3"/><circle cx="48" cy="55" r="4" fill="#FF9F1C"/>';
const TOP_CHASHU = '<circle cx="74" cy="55" r="9" fill="#F4A29A" stroke="#141413" stroke-width="3"/><path d="M68 55c3-3 9-3 12 0" stroke="#fff" stroke-width="2" fill="none"/>';
const TOP_ONION = '<circle cx="60" cy="53" r="2.5" fill="#4CAF50"/><circle cx="64" cy="57" r="2.5" fill="#4CAF50"/><circle cx="56" cy="58" r="2.5" fill="#4CAF50"/>';
const TOP_NORI = '<rect x="88" y="40" width="8" height="22" rx="2" fill="#1f3a2a" transform="rotate(14 92 51)"/>';
const FOODS = {
  'ramen-tonkotsu': ['#FFF1CF', () => bowl('#F8E9C6', TOP_EGG + TOP_CHASHU + TOP_ONION + TOP_NORI)],
  'ramen-miso': ['#FFE3C4', () => bowl('#E39A3F', TOP_EGG + TOP_CHASHU + TOP_ONION + '<circle cx="36" cy="55" r="5" fill="#F7D154" stroke="#141413" stroke-width="2.5"/>')],
  'ramen-shoyu': ['#F1E3D6', () => bowl('#8A4B24', TOP_EGG + TOP_CHASHU + TOP_ONION + TOP_NORI)],
  rice: ['#EAF6D0', () => `<ellipse cx="60" cy="100" rx="30" ry="5" fill="rgba(20,20,19,.12)"/>
    <path d="M24 64h72c0 24-14 38-36 38S24 88 24 64z" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M28 64c2-22 18-30 32-30s30 8 32 30z" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M36 56c6-10 18-14 28-12 10 2 16 8 18 14z" fill="#9A5B33" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M44 54c8-6 20-6 30 0" stroke="#D49A6A" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="78" cy="42" r="5" fill="#6CBF4B" stroke="${INK}" stroke-width="2.5"/>`],
  gyoza: ['#FFF0D6', () => `<ellipse cx="60" cy="78" rx="46" ry="22" fill="#fff" stroke="${INK}" stroke-width="3.5"/>
    <g fill="#F6D9A0" stroke="${INK}" stroke-width="3" stroke-linejoin="round">
    <path d="M22 78c0-14 22-14 22 0z"/><path d="M49 74c0-14 22-14 22 0z"/><path d="M76 78c0-14 22-14 22 0z"/><path d="M32 90c0-12 20-12 20 0z"/><path d="M62 90c0-12 20-12 20 0z"/></g>
    <g stroke="${INK}" stroke-width="2" stroke-linecap="round"><path d="M27 70v-3M33 68v-3M39 70v-3M54 66v-3M60 64v-3M66 66v-3M81 70v-3M87 68v-3M93 70v-3"/></g>
    <path d="M24 78c4-6 16-6 20 0" fill="#C98A3B" opacity=".5"/>`],
  egg: ['#FFF5D9', () => `<ellipse cx="60" cy="100" rx="34" ry="5" fill="rgba(20,20,19,.12)"/>
    <path d="M60 18c-18 0-30 26-30 48 0 20 12 32 30 32s30-12 30-32c0-22-12-48-30-48z" fill="#E7B98A" stroke="${INK}" stroke-width="3.5"/>
    <path d="M60 28c-12 0-20 20-20 38 0 14 8 22 20 22s20-8 20-22c0-18-8-38-20-38z" fill="#fff" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="60" cy="66" rx="12" ry="14" fill="#FF9F1C" stroke="${INK}" stroke-width="3"/><ellipse cx="56" cy="61" rx="3" ry="4" fill="#FFD27A"/>`],
  eggroll: ['#FFF3C9', () => `<ellipse cx="60" cy="98" rx="40" ry="5" fill="rgba(20,20,19,.12)"/>
    <g transform="rotate(-8 60 60)"><rect x="18" y="44" width="84" height="38" rx="19" fill="#F6CF6A" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="96" cy="63" r="14" fill="#FFE9A0" stroke="${INK}" stroke-width="3"/><path d="M96 63m-6 0a6 6 0 1 1 12 0a3 3 0 1 1 -6 0" fill="none" stroke="#E0A63C" stroke-width="2.5"/>
    <path d="M40 44v38M64 44v38" stroke="#E0A63C" stroke-width="3"/><path d="M30 55h6M52 70h8M76 56h8" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>
    <circle cx="26" cy="36" r="5" fill="#E8453C"/><path d="M26 31c2-4 6-5 8-4" stroke="#4CAF50" stroke-width="3" fill="none" stroke-linecap="round"/>`],
  sandwich: ['#FFE9E1', () => `<ellipse cx="60" cy="100" rx="38" ry="5" fill="rgba(20,20,19,.12)"/>
    <path d="M16 48L60 20l44 28v8H16z" fill="#F2D49B" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M14 56h92l-4 10c-6 4-10-4-16 0s-10-4-16 0-10-4-16 0-10-4-16 0-10-4-16 0z" fill="#6CBF4B" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <rect x="16" y="66" width="88" height="10" rx="3" fill="#F4A29A" stroke="${INK}" stroke-width="3"/>
    <rect x="16" y="76" width="88" height="8" fill="#FFD84D" stroke="${INK}" stroke-width="3"/>
    <path d="M16 84h88v12c0 4-4 6-8 6H24c-4 0-8-2-8-6z" fill="#F2D49B" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`],
  cake: ['#FFEBCF', () => `<ellipse cx="60" cy="100" rx="40" ry="5" fill="rgba(20,20,19,.12)"/>
    <g stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"><rect x="16" y="54" width="46" height="40" rx="8" fill="#E9A648" transform="rotate(-6 39 74)"/><rect x="56" y="40" width="48" height="42" rx="8" fill="#F1BA62" transform="rotate(8 80 61)"/></g>
    <path d="M24 66h30M26 78h26" stroke="#B26A1C" stroke-width="3" stroke-linecap="round" opacity=".6" transform="rotate(-6 39 74)"/>
    <circle cx="74" cy="52" r="3.5" fill="#4CAF50"/><circle cx="88" cy="60" r="3.5" fill="#4CAF50"/><circle cx="80" cy="70" r="3.5" fill="#E8453C"/>`],
  noodle: ['#FFEAD6', () => `<ellipse cx="60" cy="100" rx="42" ry="5" fill="rgba(20,20,19,.12)"/>
    <ellipse cx="60" cy="78" rx="48" ry="22" fill="#2b2b2a" stroke="${INK}" stroke-width="3.5"/>
    <ellipse cx="60" cy="74" rx="40" ry="16" fill="#C98A3B" stroke="${INK}" stroke-width="3"/>
    <path d="M30 72c6-5 10 5 16 0s10 5 16 0 10 5 16 0 10 5 12 0M34 80c6-5 10 5 16 0s10 5 16 0 10 5 14 0" fill="none" stroke="#F2C26B" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="52" cy="66" rx="16" ry="10" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="52" cy="66" r="5.5" fill="#FF9F1C"/>
    <circle cx="82" cy="70" r="3" fill="#4CAF50"/><circle cx="76" cy="76" r="3" fill="#4CAF50"/><circle cx="86" cy="78" r="3" fill="#E8453C"/>`],
  tea: ['#FFE4D3', () => `<path d="M72 14l8 36" stroke="#FF6B2C" stroke-width="7" stroke-linecap="round"/>
    <path d="M30 40h60l-7 56c-.6 5-4 8-9 8H46c-5 0-8.400-3-9-8z" fill="#fff" fill-opacity=".6" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M33 56h54l-4.600 40c-.6 5-4 8-9 8H46c-5 0-8.400-3-9-8z" fill="#B5651D"/>
    <path d="M30 40h60l-1.200 9H31.200z" fill="#fff" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round"/>
    <rect x="44" y="64" width="14" height="14" rx="3" fill="#fff" opacity=".5" transform="rotate(12 51 71)"/><rect x="64" y="78" width="14" height="14" rx="3" fill="#fff" opacity=".5" transform="rotate(-10 71 85)"/>`],
  soy: ['#FFF4D6', () => `<path d="M72 14l6 30" stroke="#6CBF4B" stroke-width="7" stroke-linecap="round"/>
    <path d="M30 40h60l-7 56c-.6 5-4 8-9 8H46c-5 0-8.400-3-9-8z" fill="#fff" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M33 54h54l-4.400 42c-.6 5-4 8-9 8H46c-5 0-8.400-3-9-8z" fill="#F5E2A8"/>
    <path d="M30 40h60l-1 8H31z" fill="#fff" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round"/>
    <circle cx="60" cy="78" r="8" fill="#FFF8DF" opacity=".9"/><path d="M56 78c2-3 6-3 8 0" stroke="#D9B65C" stroke-width="2.500" fill="none" stroke-linecap="round"/>`],
  plain: ['#EFEDE3', () => `<ellipse cx="60" cy="64" rx="38" ry="38" fill="#fff" stroke="${INK}" stroke-width="3.500"/><ellipse cx="60" cy="64" rx="24" ry="24" fill="none" stroke="#D8D5C7" stroke-width="3"/><path d="M26 22v24M20 22v12c0 6 6 8 6 8M32 22v12c0 6-6 8-6 8M96 22c-8 4-8 22 0 24v22" fill="none" stroke="${INK}" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>`]
};
function foodSvg(kind) {
  const f = FOODS[kind] || FOODS.plain;
  return `<svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="商品縮圖"><rect width="120" height="120" fill="${f[0]}"/>${f[1]()}</svg>`;
}
function thumb(p) {
  if (p && p.img && p.img.indexOf('svg:') === 0) return foodSvg(p.img.slice(4));
  if (p && p.img) return `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">`;
  return foodSvg('plain');
}
const SAMPLES = {
  ramen: { label: '拉麵小店範例', items: [
    ['豚骨拉麵', '拉麵', 180, 'ramen-tonkotsu'], ['味噌拉麵', '拉麵', 190, 'ramen-miso'], ['醬油拉麵', '拉麵', 170, 'ramen-shoyu'],
    ['叉燒飯', '飯類', 80, 'rice'], ['煎餃（6顆）', '小菜', 70, 'gyoza'], ['溏心蛋', '小菜', 25, 'egg']] },
  breakfast: { label: '早餐／飲料店範例', items: [
    ['蛋餅', '餐點', 35, 'eggroll'], ['火腿三明治', '餐點', 45, 'sandwich'], ['蘿蔔糕', '餐點', 35, 'cake'],
    ['鐵板麵', '餐點', 55, 'noodle'], ['紅茶', '飲料', 20, 'tea'], ['豆漿', '飲料', 25, 'soy']] }
};

/* 裝置圖示（歡迎頁／方案說明用） */
const DEV_TABLET = '<svg viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"><rect x="3" y="3" width="58" height="42" rx="8"/><circle cx="57" cy="24" r="1.6" fill="currentColor"/></svg>';
const DEV_LAPTOP = '<svg viewBox="0 0 64 44" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"><rect x="9" y="3" width="46" height="29" rx="5"/><path d="M2 40h60l-5-8H7z"/></svg>';
const DEV_PHONE = '<svg viewBox="0 0 32 52" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="3" width="26" height="46" rx="7"/><path d="M12 42h8"/></svg>';
function oldBanner(slim) {
  return `<div class="oldbanner ${slim ? 'slim' : ''}"><div class="devs">${DEV_TABLET}${DEV_LAPTOP}${DEV_PHONE}</div>
  <div><b><span>免買新機！</span>店裡或家裡的舊平板、舊電腦、舊手機，打開瀏覽器就能直接當 POS 機用！</b>${slim ? '' : '<small>不用裝程式、不用另外買收銀機，網址打開就能收銀。</small>'}</div></div>`;
}

/* =========================================================
   五、微互動工具
   ========================================================= */
function animNum(el, to, opts) {
  if (!el) return;
  opts = opts || {};
  const pre = opts.prefix || '', from = el._v == null ? (opts.from == null ? 0 : opts.from) : el._v;
  el._v = to;
  cancelAnimationFrame(el._raf);
  if (reduced() || from === to) { el.textContent = pre + fmt(to); return; }
  const t0 = performance.now(), dur = opts.dur || 650;
  const step = t => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = pre + fmt(from + (to - from) * e);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}
document.addEventListener('pointerdown', e => {
  const t = e.target.closest('.btn,.chip,.pcard,.tab,.pay,.rip,.qbtn,.sample');
  if (!t || t.disabled || reduced()) return;
  const r = t.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2;
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
  t.appendChild(s);
  s.addEventListener('animationend', () => s.remove());
  setTimeout(() => s.remove(), 900);
}, { passive: true });

let toastT;
function toast(msg, opts) {
  opts = opts || {};
  const el = $('#toast'), act = $('.toast-act', el), text = $('.toast-msg', el);
  if (text) text.textContent = msg; else el.textContent = msg;
  clearTimeout(toastT);
  el.classList.add('show');
  if (act) {
    if (opts.action) { act.hidden = false; act.textContent = opts.action; act.onclick = function () { hideToast(); if (opts.onAction) opts.onAction(); }; }
    else { act.hidden = true; act.onclick = null; }
  }
  const ms = opts.ms != null ? opts.ms : (opts.action ? 5000 : 2000);
  toastT = setTimeout(hideToast, ms);
}
function hideToast() {
  const el = $('#toast'), act = $('.toast-act', el);
  if (el) el.classList.remove('show');
  if (act) act.onclick = null;
  clearTimeout(toastT);
}
function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

/* 中文注音 IME：選字時的 Enter 不算送出 */
function onEnter(input, fn) {
  let composing = false;
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; });
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (composing || e.isComposing || e.keyCode === 229) return;
    e.preventDefault(); fn(e);
  });
}

/* 彈窗：從觸發按鈕的位置展開（0.3s），乾脆關閉（0.15s） */
const openModals = [];
function openModal(html, origin, cls, opts) {
  opts = opts || {};
  const size = opts.size ? ' ' + opts.size : '';
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${cls || ''}${size}" role="dialog" aria-modal="true">${opts.noClose ? '' : '<button class="mclose rip" data-close aria-label="關閉">✕</button>'}${html}</div>`;
  $('#layer').appendChild(ov);
  const box = ov.firstElementChild;
  let ox = box.offsetWidth / 2, oy = box.offsetHeight / 2;
  if (origin && origin.getBoundingClientRect) {
    const b = origin.getBoundingClientRect();
    ox = b.left + b.width / 2 - box.offsetLeft; oy = b.top + b.height / 2 - box.offsetTop;
  }
  box.style.transformOrigin = ox + 'px ' + oy + 'px';
  void ov.offsetWidth;
  ov.classList.add('open');
  const m = { ov: ov, box: box, origin: origin, noMaskClose: !!opts.noMaskClose, close: () => closeModal(m) };
  openModals.push(m);
  ov.addEventListener('pointerdown', e => { if (e.target === ov && !opts.noClose && !opts.noMaskClose) m.close(); });
  $$('[data-close]', ov).forEach(b => b.addEventListener('click', () => m.close()));
  return m;
}
function openDrawer(html, origin, opts) {
  opts = opts || {};
  const ov = document.createElement('div');
  ov.className = 'overlay drawer-ov';
  ov.innerHTML = `<aside class="drawer ${opts.size || 'md'}" role="dialog" aria-modal="true">${opts.noClose ? '' : '<button class="mclose rip" data-close aria-label="關閉">✕</button>'}${html}</aside>`;
  $('#layer').appendChild(ov);
  const box = ov.firstElementChild;
  void ov.offsetWidth;
  ov.classList.add('open');
  const m = { ov: ov, box: box, origin: origin, noMaskClose: opts.noMaskClose !== false, close: () => closeModal(m) };
  openModals.push(m);
  ov.addEventListener('pointerdown', e => { if (e.target === ov && !m.noMaskClose) m.close(); });
  $$('[data-close]', ov).forEach(b => b.addEventListener('click', () => m.close()));
  return m;
}
function closeModal(m) {
  const i = openModals.indexOf(m);
  if (i < 0) return;
  openModals.splice(i, 1);
  m.ov.classList.remove('open');
  const done = () => { m.ov.remove(); if (m.onClose) m.onClose(); };
  if (reduced()) done(); else setTimeout(done, 160);
}
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !openModals.length) return; const top = openModals[openModals.length - 1]; if (top.noMaskClose) return; top.close(); });
function confirmBox(msg, okText, origin, danger) {
  return new Promise(res => {
    let result = false;
    const m = openModal(`<div class="mpad"><p>${esc(msg)}</p><div class="mfoot" style="justify-content:center"><button class="btn" data-no>先不要</button><button class="btn ${danger ? 'orange' : 'primary'}" data-yes>${esc(okText)}</button></div></div>`, origin, 'confirm', { noClose: false });
    m.onClose = () => res(result);
    $('[data-no]', m.box).addEventListener('click', () => m.close());
    $('[data-yes]', m.box).addEventListener('click', () => { result = true; m.close(); });
  });
}

/* =========================================================
   六、試用狀態
   ========================================================= */
function daysLeft() { return Math.max(0, Math.ceil((S.shop.endAt - Date.now()) / DAY)); }
function isExpired() { return S.shop && S.shop.endAt <= Date.now(); }
function inRemindWindow() {
  return !!(S.shop && S.shop.plan !== 'monthly' && !isExpired() && daysLeft() <= REMIND_DAYS);
}
function shouldShowPill() {
  if (!S.shop) return false;
  if (S.shop.plan === 'monthly') return true;
  return inRemindWindow();
}
function pillText() {
  const d = daysLeft();
  if (S.shop.plan === 'monthly') return ['月訂版・剩餘 ' + d + ' 天', '月訂 ' + d + ' 天'];
  return ['用得順手嗎？試用剩 ' + d + ' 天', '試用剩 ' + d + ' 天'];
}

/* 開通碼：向宇智速後台驗證（每組碼 +30 天、只能用一次）。
   沒有網路時不會卡住收銀，只是暫時無法開通，請連上網路再試。 */
function verifyCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return Promise.resolve({ ok: false });
  if (!TRACK_API_BASE) return Promise.resolve({ ok: false, offline: true });
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => { if (ctl) ctl.abort(); }, 10000);
  return fetch(TRACK_API_BASE.replace(/\/+$/, '') + '/code/verify', {
    method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain' }, signal: ctl ? ctl.signal : undefined,
    body: JSON.stringify({ code: c, vid: visitorId(), shop: S.shop ? S.shop.name : '' })
  }).then(r => r.json().then(j => {
    if (r.status === 429) return { ok: false, busy: true };
    return j && j.ok ? { ok: true, plan: j.plan || 'monthly', extendDays: +j.extendDays || 30 } : { ok: false, used: !!(j && j.used) };
  })).catch(() => ({ ok: false, offline: true })).finally(() => clearTimeout(t));
}

/* =========================================================
   七、建店引導（4 步：店名 → 菜單 → 商品 → 完成）
   ========================================================= */
const app = $('#app');
const WZ_STEPS = ['店名', '菜單', '商品', '完成'];
let wz = null;

/* 「重新建立資料」次數只放在本機，清資料時不會一起清掉，之後回報後台用 */
const RC_KEY = 'yzsu_pos_restarts';
function restartCount() { try { return parseInt(localStorage.getItem(RC_KEY), 10) || 0; } catch (e) { return 0; } }
function bumpRestart() { try { localStorage.setItem(RC_KEY, String(restartCount() + 1)); } catch (e) {} }

function sampleItems(k) { return SAMPLES[k].items.map(i => ({ name: i[0], cat: i[1], price: i[2], img: 'svg:' + i[3], fromSample: true })); }
const SAMPLE_MINI = k => SAMPLES[k].items.slice(0, 3).map(i => foodSvg(i[3])).join('');


/* 8g 首頁動效：打字機、造訪人次數字滾動（不改功能邏輯） */
function typewriter(el, opts) {
  if (!el) return;
  const html = el.getAttribute('data-tw') || el.innerHTML;
  el.setAttribute('data-tw', html);
  const plain = html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
  el.setAttribute('aria-label', el.getAttribute('aria-label') || plain);
  if (reduced()) { el.innerHTML = html; return; }
  const tokens = []; html.replace(/<[^>]+>|[^<]/g, m => tokens.push(m));
  const caret = document.createElement('span'); caret.className = 'tw-caret'; caret.setAttribute('aria-hidden', 'true');
  let i = 0, buf = '', n = 0;
  const delay = (opts && opts.delay) || (window.__FX_TW_DELAY||55);
  const freezeAt = window.__FX_TW_FREEZE_AT;
  (function tick() {
    if (i >= tokens.length) { el.innerHTML = html; return; }
    const tok = tokens[i++]; buf += tok;
    if (tok.charAt(0) === '<') { tick(); return; }
    n++;
    el.innerHTML = buf; el.appendChild(caret);
    if (freezeAt && n >= freezeAt) return;
    setTimeout(tick, delay);
  })();
}
function countToVisit(el, to, dur) {
  if (!el) return;
  const fmt = n => Math.round(n).toLocaleString('zh-TW');
  const from = parseInt(String(el.textContent || '0').replace(/\D/g, ''), 10) || 0;
  if (reduced() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); dur = dur || 300;
  (function step(t) {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  })(t0);
}
function showPosVisits(d) {
  if (!d || typeof d.total !== 'number' || d.total <= 0) return;
  $$('[data-visit-wrap]').forEach(w => { w.hidden = false; w.classList.add('is-ready'); });
  $$('[data-visit-total]').forEach(el => countToVisit(el, d.total, 300));
}
function loadPosVisits() {
  const demo = window.__YZSU_POS_PREVIEW_VISITS__;
  if (demo && typeof demo.total === 'number') { showPosVisits(demo); return; }
  if (!TRACK_API_BASE) return;
  fetch(TRACK_API_BASE.replace(/\/+$/, '') + '/visits')
    .then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(showPosVisits)
    .catch(function () {});
}
function enhanceWelcomeFx() {
  typewriter($('#heroTitle'));
  loadPosVisits();
}

function renderWelcome(opts) {
  opts = opts || {};
  document.body.classList.remove('sheet-open', 'sheet-full', 'print-cards', 'print-menu');
  wz = { step: 0, name: opts.name || '', contact: opts.contact || '', sample: null, items: [], restart: !!opts.restart, pvN: 0 };
  app.innerHTML = `<div class="welcome" id="welcome" data-step="1"><div class="w-wrap">
    <div class="w-brand"><span class="w-brand-l" style="display:inline-flex;align-items:center;gap:10px"><img src="icon.svg" width="38" height="38" alt="" style="border-radius:11px">宇智速 POS 試用版</span><span class="visit-pill" data-visit-wrap hidden>👀 累積造訪 <b data-visit-total>0</b> 人次</span></div>
    <div class="w-left">
      <div class="w-hero pane on" id="paneHero">
        <span class="badge-lime">${CHECK.replace('chk-svg', 'chk-svg draw')} 免費試用 37 天・不用刷卡</span>
        <h1 id="heroTitle" aria-label="30 秒變出你店裡的 POS 收銀機">30 秒變出<br>你店裡的 <em>POS 收銀機</em></h1>
        <p class="lead">輸入店名、挑範例或自己加商品，馬上能點餐、結帳、出紙單、看今日營收。</p>
        ${oldBanner(false)}
        <div class="steps"><div class="step"><i>1</i>填店名</div><div class="step"><i>2</i>選範例菜單</div><div class="step"><i>3</i>加商品與照片</div><div class="step"><i>4</i>開始收銀</div></div>
      </div>
      <div class="pane" id="panePv">
        <div class="pv card" aria-hidden="true">
          <div class="pv-top"><span class="pv-dot"></span><b id="pvName">你的店名</b><span class="pv-pill">免費試用 37 天</span></div>
          <div class="pv-tabs"><span class="on">點餐收銀</span><span>今日結帳</span><span>菜單管理</span></div>
          <div class="pv-grid" id="pvGrid"></div>
          <div class="pv-foot"><span id="pvCount">0 個商品</span><span>左邊跟著你填的內容即時長出來</span></div>
        </div>
      </div>
    </div>
    <div class="w-form card wiz">
      <div class="ind" id="ind"><div class="ind-line"><b id="indFill"></b></div>${WZ_STEPS.map((t, i) => `<div class="ind-s" data-s="${i + 1}"><i><span class="n">${i + 1}</span>${CHECK}</i><span class="l">${t}</span></div>`).join('')}</div>
      <div class="wz-stage" id="stage"></div>
    </div></div></div>`;
  showStep(1, true);
  enhanceWelcomeFx();
}

function updateInd(ready) {
  $$('.ind-s').forEach(s => {
    const n = +s.dataset.s;
    s.classList.toggle('done', n < wz.step || (n === 4 && !!ready));
    s.classList.toggle('cur', n === wz.step && !(n === 4 && ready));
  });
  $('#indFill').style.transform = 'scaleX(' + (Math.max(0, wz.step - 1) / 3) + ')';
}

function showStep(n, first) {
  const stage = $('#stage'), dir = first || n >= wz.step ? 1 : -1;
  const old = $('.wz-panel:not(.leave)', stage);
  wz.step = n;
  $('#welcome').dataset.step = n;
  updateInd(false);
  if (old) {
    $$('[id]', old).forEach(e => e.removeAttribute('id'));
    old.setAttribute('inert', ''); old.style.setProperty('--dir', dir);
    if (reduced()) old.remove(); else { old.classList.add('leave'); setTimeout(() => old.remove(), 220); }
  }
  const p = document.createElement('div');
  p.className = 'wz-panel' + (first ? ' first' : '');
  p.style.setProperty('--dir', dir);
  p.innerHTML = [null, wz1Html, wz2Html, wz3Html, wz4Html][n]();
  stage.appendChild(p);
  [null, wz1Bind, wz2Bind, wz3Bind, wz4Bind][n](p);
  renderPv();
  const sc = $('#welcome'); if (sc && !first) sc.scrollTo ? sc.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }) : 0;
}

/* ----- 第 1 步：店名 ----- */
function wz1Html() {
  return `${wz.restart ? '<span class="badge-lime" style="margin-bottom:10px">已清除舊資料・重新免費試用 37 天</span>' : ''}
    <h2 class="wz-h">先幫你的店取個名字</h2><p class="sub">不用註冊帳號，資料只放在這台裝置裡。</p>
    <label class="field"><span>店名 <small style="color:var(--orange)">必填</small></span><input class="input" id="wName" maxlength="20" autocomplete="off" placeholder="例如：小山拉麵" value="${esc(wz.name)}"></label>
    <label class="field"><span>聯絡手機或 LINE ID <small>選填，之後續約開通比較方便</small></span><input class="input" id="wContact" maxlength="40" autocomplete="off" placeholder="0912-345-678 或 LINE ID" value="${esc(wz.contact)}"></label>
    <div class="errtxt" id="wErr"></div>
    <button class="btn primary big sheen auto-sheen" id="wNext1" style="min-height:58px;font-size:19px">下一步：選菜單</button>
    <p class="w-foot">不用刷卡，建好就能立刻開始收銀</p>`;
}
function wz1Bind(p) {
  const name = $('#wName', p), contact = $('#wContact', p);
  const need = () => {
    if (name.value.trim()) { name.classList.remove('err'); $('#wErr', p).textContent = ''; return true; }
    name.classList.add('err'); shake(name); name.focus(); $('#wErr', p).textContent = '先幫你的店取個名字喔'; return false;
  };
  const next = () => { if (!need()) return; wz.name = name.value.trim(); wz.contact = contact.value.trim(); showStep(2); };
  onEnter(name, () => contact.focus());
  onEnter(contact, next);
  name.addEventListener('input', () => { if (name.value.trim()) { name.classList.remove('err'); $('#wErr', p).textContent = ''; } });
  $('#wNext1', p).addEventListener('click', next);
}

/* ----- 第 2 步：範例菜單（可選） ----- */
function wz2Html() {
  const card = (k, title, sub, mini) => `<button class="sample ${wz.sample === k ? 'on' : ''}" data-sample="${k}" aria-pressed="${wz.sample === k}"><div class="mini">${mini}</div><div class="st"><b>${title}</b><small>${sub}</small></div><span class="spk">${CHECK}</span></button>`;
  return `<h2 class="wz-h">要不要先帶入範例菜單？</h2><p class="sub">帶進來之後都可以改、可以刪，下一步還能再加自己的商品。</p>
    <div class="samples v">
      ${card('ramen', '拉麵小店範例', '6 個品項（拉麵、飯類、小菜）', SAMPLE_MINI('ramen'))}
      ${card('breakfast', '早餐／飲料店範例', '6 個品項（餐點、飲料）', SAMPLE_MINI('breakfast'))}
      ${card('blank', '從空白開始', '全部自己加，照片也可以自己拍', '<div class="mini-plus">＋</div>')}
    </div>
    <div class="errtxt" id="w2Err"></div>
    <div class="wz-nav"><button class="btn ghost" id="wBack">上一步</button><button class="btn primary" id="wNext2">下一步：加商品</button></div>`;
}
function wz2Bind(p) {
  $$('[data-sample]', p).forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.sample;
    wz.sample = k;
    wz.items = wz.items.filter(i => !i.fromSample).concat(k === 'blank' ? [] : sampleItems(k));
    $$('[data-sample]', p).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    $('#w2Err', p).textContent = '';
    renderPv();
  }));
  $('#wBack', p).addEventListener('click', () => showStep(1));
  $('#wNext2', p).addEventListener('click', () => {
    if (!wz.sample) { $('#w2Err', p).textContent = '先選一個喔，想全部自己加就選「從空白開始」'; shake($('.samples', p)); return; }
    showStep(3);
  });
}

/* ----- 第 3 步：新增商品（名稱／價格／照片） ----- */
function wzItemsHtml() {
  if (!wz.items.length) return '<div class="wi-empty">還沒有商品，從下面加第一個吧</div>';
  return wz.items.map((it, i) => `<div class="wi ${wz.lastAdded === i ? 'new' : ''}"><span class="wt">${thumb(it)}</span><span class="wn">${esc(it.name)}</span><b class="num">NT$${fmt(it.price)}</b><button class="wx" data-rm="${i}" aria-label="移除 ${esc(it.name)}">✕</button></div>`).join('');
}
function wz3Html() {
  return `<h2 class="wz-h">加入你的商品</h2>
    <p class="sub">填名稱、價格，照片可拍可選（會自動縮小）。目前 <b class="num" id="wzCount">${wz.items.length}</b> 個，左邊收銀畫面會即時長出來。</p>
    <div class="wz-items" id="wzItems">${wzItemsHtml()}</div>
    <div id="w3form" class="w3form"></div>
    <button class="btn" id="wzAdd" style="width:100%">＋ 加入這個商品</button>
    <div class="errtxt" id="wzErr"></div>
    <div class="wz-nav"><button class="btn ghost" id="wBack">上一步</button><button class="btn primary" id="wzDone">完成，產生我的 POS</button></div>`;
}
function wz3Bind(p) {
  const region = $('#w3form', p);
  let form;
  const refresh = () => {
    $('#wzItems', p).innerHTML = wzItemsHtml(); $('#wzCount', p).textContent = wz.items.length;
    $$('[data-rm]', p).forEach(b => b.addEventListener('click', () => { wz.items.splice(+b.dataset.rm, 1); wz.lastAdded = -1; refresh(); renderPv(); }));
    renderPv();
  };
  const mount = () => {
    region.innerHTML = formHtml(null, 'w3', [...new Set(wz.items.map(x => x.cat))]);
    form = wireForm(region, 'w3', null, data => {
      wz.items.push({ name: data.name, cat: data.cat, price: data.price, img: data.img });
      wz.lastAdded = wz.items.length - 1; $('#wzErr', p).textContent = '';
      refresh(); mount(); const n = $('#w3Name', region); if (n) n.focus({ preventScroll: true });
    });
  };
  mount(); refresh();
  $('#wzAdd', p).addEventListener('click', () => form.submit());
  $('#wBack', p).addEventListener('click', () => showStep(2));
  $('#wzDone', p).addEventListener('click', () => {
    const nm = $('#w3Name', region), pr = $('#w3Price', region);
    if (nm.value.trim() || pr.value) { const before = wz.items.length; form.submit(); if (wz.items.length === before) return; }
    if (!wz.items.length) { $('#wzErr', p).textContent = '至少加 1 個商品，才能開始點餐喔'; shake($('#wzDone', p)); return; }
    showStep(4);
  });
}

/* ----- 第 4 步：自動生成 → 完成 ----- */
function wz4Html() {
  const rows = ['整理 ' + wz.items.length + ' 個商品與價格', '做好點餐畫面與紙單', '準備今日結帳與營業紀錄'];
  return `<div class="stage4" id="stage4">
    <div class="gen"><h2 class="wz-h">正在做你的 POS…</h2><p class="sub">只要一下下，不用安裝任何東西。</p>
      <ul class="gen-list">${rows.map(r => `<li><span class="sp"></span><i>${CHECK}</i><span>${r}</span></li>`).join('')}</ul></div>
    <div class="done"><div class="okcircle">${CHECK}</div><h2 class="wz-h" id="doneH"></h2><p class="sub" id="doneP"></p>
      <div class="done-pts"><span>點餐收銀</span><span>紙單列印</span><span>今日結帳</span><span>QR 桌卡</span></div>
      <button class="btn primary big" id="wzStart" style="min-height:62px;font-size:21px">開始點餐收銀</button></div></div>`;
}
function wz4Bind(p) {
  const items = wz.items.slice();
  createShop(wz.name, wz.contact, items, wz.sample);
  $('#doneH', p).textContent = '「' + S.shop.name + '」的 POS 好了！';
  $('#doneP', p).textContent = items.length + ' 個商品已就緒，可以開始收銀了';
  const st = $('#stage4', p), lis = $$('.gen-list li', p);
  const finish = () => { st.classList.add('ready'); updateInd(true); const b = $('#wzStart', p); if (b) b.focus({ preventScroll: true }); };
  if (reduced()) { lis.forEach(l => l.classList.add('ok')); finish(); }
  else {
    lis[0].classList.add('run');
    lis.forEach((l, i) => setTimeout(() => { l.classList.remove('run'); l.classList.add('ok'); if (lis[i + 1]) lis[i + 1].classList.add('run'); }, 450 * (i + 1)));
    setTimeout(finish, 450 * lis.length + 250);
  }
  $('#wzStart', p).addEventListener('click', () => { wz = null; ui.tab = 'pos'; renderMain(); toast('建好了！可以開始收銀了'); if (window.YZSU_a2hs) setTimeout(function () { YZSU_a2hs.maybeShow('onboard'); }, 1600); });
}

/* 左側即時預覽：邊填邊長出收銀畫面（骨架佔位等高，不跳動） */
function renderPv() {
  const g = $('#pvGrid'); if (!g || !wz) return;
  $('#pvName').textContent = wz.name || '你的店名';
  const n = wz.items.length, slots = Math.max(6, Math.ceil(n / 3) * 3), prevN = wz.pvN;
  let h = '';
  for (let i = 0; i < slots; i++) {
    if (i < n) { const it = wz.items[i]; h += `<div class="pvc ${i >= prevN ? 'new' : ''}" style="--k:${Math.max(0, i - prevN)}"><div class="pvt">${thumb(it)}</div><b>${esc(it.name)}</b><small class="num">NT$${fmt(it.price)}</small></div>`; }
    else h += '<div class="pvc sk"><div class="pvt"></div><i></i><i class="s"></i></div>';
  }
  g.innerHTML = h; wz.pvN = n;
  $('#pvCount').textContent = n + ' 個商品';
}

function createShop(name, contact, items, sample) {
  const now = Date.now(), rc = restartCount();
  S = { shop: { name: name, contact: contact, startAt: now, endAt: now + TRIAL_DAYS * DAY, plan: 'trial' }, products: items.map(i => ({ id: uid(), name: i.name, cat: i.cat, price: i.price, img: i.img || '', active: true })), orders: [], tables: 6, pmLayout: 'photo', pmQr: true };
  save();
  // 預留：之後在這裡把 startAt 同步到宇智速授權 API（Mac mini），取得正式到期日
  trackPosEvent('register', { shop: name, contact: contact, startAt: now, endAt: S.shop.endAt, products: items.length, sample: sample || 'none', restarts: rc });
  ui.cart = []; ui.filter.clear(); ui.chipsSig = ''; ui.reportDate = null; ui.preview = false;
}

/* =========================================================
   八、主畫面骨架
   ========================================================= */
const IC = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON_POS = IC('<rect x="3" y="4" width="18" height="14" rx="3"/><path d="M7 9h4M7 13h10M8 21h8"/>');
const ICON_REP = IC('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>');
const ICON_MENU = IC('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>');
const ICON_PRINT = IC('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1.5"/>');
const TABS = [['pos', '點餐收銀', ICON_POS], ['rep', '今日結帳', ICON_REP], ['menu', '菜單管理', ICON_MENU], ['print', '列印', ICON_PRINT]];
const tabBtns = () => '<i class="tab-pill"></i>' + TABS.map(t => `<button class="tab" data-tab="${t[0]}">${t[2]}<span>${t[1]}</span></button>`).join('');

function renderMain() {
  $('#lockLayer') && $('#lockLayer').remove();
  app.innerHTML = `<div id="main">
    <header class="topbar">
      <div class="brand"><img src="icon.svg" width="40" height="40" alt="" style="border-radius:12px"><div class="bn"><b id="shopName"></b><small>宇智速 POS 試用版</small></div></div>
      <nav class="tabs" aria-label="主要功能" style="--n:${TABS.length}">${tabBtns()}</nav>
      <div class="toprt"><a class="wishbtn linecs rip" id="lineCsBtn" href="${LINE_CS_URL}" target="_blank" rel="noopener" aria-label="LINE 客服：宇智速AI工作室"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.8 5.2h14.4A2.2 2.2 0 0 1 21.4 7.4v8a2.2 2.2 0 0 1-2.2 2.2h-5.1L8.8 21.2v-3.6H4.8A2.2 2.2 0 0 1 2.6 15.4v-8A2.2 2.2 0 0 1 4.8 5.2z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/></svg><span class="long">LINE 客服</span><span class="short">客服</span></a><button class="wishbtn rip" id="wishBtn" aria-label="許願：想要的功能"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.4 5.6 6 .6-4.5 4 1.4 6-5.3-3.2L6.7 19l1.4-6-4.5-4 6-.6z"/></svg><span>許願</span></button><button class="pill rip" id="trialPill" hidden><span class="dot"></span><span class="long"></span><span class="short"></span></button></div>
    </header>
    <div class="views">
      <section class="view pos" id="v-pos">
        <div class="pos-left"><div class="chips" id="chips"></div><div class="grid" id="grid"></div>
          <div class="cartbar" id="cartbar"><div><small id="cbCount">0 項</small><b class="num" id="cbTotal">NT$0</b></div><button class="btn primary" id="openSheet">查看訂單</button></div></div>
        <aside class="order" id="order" aria-label="目前訂單">
          <div class="grab" id="grab" role="button" aria-label="拉高或收合訂單"><i></i></div>
          <div class="order-head"><h2>目前訂單</h2><div class="oh-r"><button class="link" id="clearCart">清空</button><button class="btn small sheet-close" id="closeSheet">收起</button></div></div>
          <div class="order-list" id="cartList"></div>
          <div class="order-foot">
            <input class="input note-in" id="note" maxlength="40" placeholder="備註（例如：不加蔥）" autocomplete="off">
            <div class="qnotes" id="qnotes">${['內用', '外帶', '不加蔥', '少辣', '加麵', '少冰', '去冰'].map(q => `<button class="qn" data-q="${q}">${q}</button>`).join('')}</div>
            <div class="pays" id="pays">${Object.keys(PAYS).map(k => `<button class="pay" data-pay="${k}"><span class="chk">${CHECK}</span>${PAYS[k]}</button>`).join('')}</div>
            <div class="total-row"><span>合計</span><b class="num" id="total">NT$0</b></div>
            <button class="btn primary big" id="checkout">結帳出單</button>
          </div>
        </aside>
        <div class="sheet-bd" id="sheetBd"></div>
      </section>
      <section class="view rep" id="v-rep"></section>
      <section class="view menu" id="v-menu"></section>
      <section class="view print" id="v-print"></section>
    </div>
    <div class="dock"><nav class="bnav" aria-label="主要功能" style="--n:${TABS.length}">${tabBtns()}</nav><button type="button" class="dock-add rip" id="dockAdd" aria-label="新增商品"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button></div>
  </div>`;
  $('#shopName').textContent = S.shop.name;
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('#trialPill').addEventListener('click', e => openPlanModal(e.currentTarget));
  $('#wishBtn').addEventListener('click', e => openWish(e.currentTarget));
  /* 第 5 招：右端獨立主色圓鈕，任何分頁點它都回到頂端並打開「新增商品」 */
  $('#dockAdd').addEventListener('click', () => {
    setTab('menu');
    const mv = $('#v-menu'); if (mv) mv.scrollTop = 0;
    const f = $('#fName'); if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  });
  bindPos();
  renderPill();
  maybeRemindTrial();
  setTab(ui.tab, true);
}
function renderPill() {
  const el = $('#trialPill');
  if (!el) return;
  const show = shouldShowPill();
  el.hidden = !show;
  document.body.classList.toggle('has-trial-pill', !!(show && S.shop && S.shop.plan !== 'monthly'));
  if (!show) return;
  const p = pillText();
  $('.long', el).textContent = p[0]; $('.short', el).textContent = p[1];
  el.classList.remove('warn');
  el.setAttribute('aria-label', p[0]);
}
function maybeRemindTrial() {
  if (!S.shop || S.shop.plan === 'monthly' || isExpired() || !inRemindWindow() || S.shop.reminded7) return;
  const d = daysLeft();
  setTimeout(function () {
    if (!S.shop || S.shop.reminded7 || isExpired() || !inRemindWindow()) return;
    if ($('#lockLayer') || document.querySelector('.pwa-ov.open, .pwa-bar.open')) return;
    S.shop.reminded7 = true; save();
    toast('用得順手嗎？試用剩 ' + d + ' 天', {
      action: '看看方案',
      ms: 5000,
      onAction: function () { openPlanModal($('#trialPill') || $('#wishBtn')); }
    });
  }, 700);
}
function setTab(t, first) {
  const prev = TABS.findIndex(x => x[0] === ui.tab), idx = TABS.findIndex(x => x[0] === t);
  ui.tab = t;
  $$('.tab-pill').forEach(p => {
    if (first) p.classList.add('noanim');
    p.style.setProperty('--i', idx);
    if (first) { void p.offsetWidth; requestAnimationFrame(() => p.classList.remove('noanim')); }
  });
  $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.view').forEach(v => {
    const on = v.id === 'v-' + t;
    if (on && !v.classList.contains('on')) v.style.setProperty('--dx', (idx >= prev ? 1 : -1) * 18 + 'px');
    v.classList.toggle('on', on);
  });
  document.body.classList.remove('sheet-open', 'sheet-full');
  if (ui.tab !== 'menu' && $('#fName')) {
    addDraft.name = $('#fName').value; addDraft.cat = $('#fCat') ? $('#fCat').value : ''; addDraft.price = $('#fPrice') ? $('#fPrice').value : '';
  }
  if (t === 'pos') { renderChips(); renderGrid(); renderCart(); }
  if (t === 'rep') renderReport();
  if (t === 'menu') renderMenu();
  if (t === 'print') renderPrint();
}

/* =========================================================
   九、點餐收銀
   ========================================================= */
function activeProducts() { return S.products.filter(p => p.active); }
function renderChips() {
  const cats = [...new Set(activeProducts().map(p => p.cat))];
  ui.filter.forEach(c => { if (cats.indexOf(c) < 0) ui.filter.delete(c); });
  const sig = cats.join('|'), box = $('#chips');
  if (sig !== ui.chipsSig) {
    ui.chipsSig = sig;
    box.innerHTML = ['<button class="chip" data-cat="">' + `<span class="chk">${CHECK}</span>全部</button>`].concat(cats.map(c => `<button class="chip" data-cat="${esc(c)}"><span class="chk">${CHECK}</span>${esc(c)}</button>`)).join('');
    $$('.chip', box).forEach(b => b.addEventListener('click', () => {
      const c = b.dataset.cat;
      if (!c) ui.filter.clear(); else { if (ui.filter.has(c)) ui.filter.delete(c); else ui.filter.add(c); if (ui.filter.size === cats.length) ui.filter.clear(); }
      renderChips(); renderGrid();
    }));
  }
  $$('.chip', box).forEach(b => b.classList.toggle('on', b.dataset.cat ? ui.filter.has(b.dataset.cat) : ui.filter.size === 0));
}
function renderGrid() {
  const g = $('#grid'), list = activeProducts().filter(p => !ui.filter.size || ui.filter.has(p.cat));
  if (!S.products.length) {
    g.innerHTML = `<div class="empty card"><b>還沒有商品</b>先到「菜單管理」新增你的第一個商品，30 秒就能開賣。<br><button class="btn primary" id="goMenu">去新增商品</button></div>`;
    $('#goMenu').addEventListener('click', () => setTab('menu')); return;
  }
  if (!list.length) { g.innerHTML = '<div class="empty"><b>這個分類目前沒有上架的商品</b>可以到「菜單管理」把商品重新上架。</div>'; return; }
  g.innerHTML = list.map((p, i) => `<button class="pcard" style="--i:${Math.min(i, 12)}" data-id="${p.id}" aria-label="${esc(p.name)} NT$${p.price}"><div class="pthumb">${thumb(p)}</div><div class="pinfo"><div class="pname">${esc(p.name)}</div><div class="pprice num">NT$${fmt(p.price)}</div></div><span class="badge" hidden>0</span></button>`).join('');
  $$('.pcard', g).forEach(b => b.addEventListener('click', () => addToCart(b.dataset.id, b)));
  updateBadges();
}
function updateBadges(bump) {
  $$('.pcard').forEach(c => {
    const l = ui.cart.find(x => x.id === c.dataset.id), b = $('.badge', c);
    if (l) { const changed = b.textContent !== String(l.qty); b.hidden = false; b.textContent = l.qty; if (bump === c.dataset.id && changed) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } } else b.hidden = true;
  });
}
function addToCart(id, card) {
  const l = ui.cart.find(x => x.id === id);
  if (l) l.qty++; else ui.cart.push({ id: id, qty: 1 });
  if (card) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); }
  renderCart(!l); updateBadges(id);
  if (!l) { const cl = $('#cartList'); cl.scrollTop = cl.scrollHeight; }
}
function cartLines() {
  return ui.cart.map(l => { const p = S.products.find(x => x.id === l.id); return p ? { p: p, qty: l.qty } : null; }).filter(Boolean);
}
function cartTotal() { return cartLines().reduce((s, l) => s + l.p.price * l.qty, 0); }
/* 數字滾動：舊數字往上／下滑出，新數字滑入（只動 transform／opacity） */
function rollNum(el, to) {
  const cur = el.lastElementChild;
  if (!cur) { el.innerHTML = '<span class="rv">' + to + '</span>'; el._n = to; return; }
  const from = el._n; if (from === to) return;
  el._n = to;
  if (reduced()) { cur.textContent = to; return; }
  const up = to > from, nw = document.createElement('span');
  nw.className = 'rv ' + (up ? 'in-up' : 'in-down'); nw.textContent = to;
  cur.classList.remove('in-up', 'in-down'); cur.classList.add(up ? 'out-up' : 'out-down');
  el.appendChild(nw);
  setTimeout(() => cur.remove(), 260);
}
function makeLine(p, qty) {
  const el = document.createElement('div');
  el.className = 'line new'; el.dataset.id = p.id;
  el.innerHTML = `<div class="lt">${thumb(p)}</div><div><div class="ln">${esc(p.name)}</div><div class="lp num">NT$${fmt(p.price)}</div></div>
    <div class="lr"><div class="stepper"><button class="qbtn" data-act="dec" aria-label="減少">−</button><span class="qty roll num"><span class="rv">${qty}</span></span><button class="qbtn plus" data-act="inc" aria-label="增加">+</button></div>
    <div class="lsub-row"><span class="lsub num">NT$${fmt(p.price * qty)}</span><button class="qbtn x" data-act="rm" aria-label="移除">✕</button></div></div>`;
  $('.qty', el)._n = qty; $('.lsub', el)._v = p.price * qty;
  $$('[data-act]', el).forEach(b => b.addEventListener('click', () => {
    const l = ui.cart.find(x => x.id === p.id); if (!l) return;
    if (b.dataset.act === 'inc') l.qty++;
    else if (b.dataset.act === 'dec') { l.qty--; if (l.qty <= 0) ui.cart.splice(ui.cart.indexOf(l), 1); }
    else ui.cart.splice(ui.cart.indexOf(l), 1);
    renderCart(); updateBadges();
  }));
  return el;
}
function dropLine(el) {
  if (reduced()) { el.remove(); return; }
  el.classList.add('leaving'); setTimeout(() => el.remove(), 170);
}
function renderCart() {
  const list = $('#cartList'), lines = cartLines();
  ui.cart = ui.cart.filter(l => S.products.some(p => p.id === l.id));
  let empty = $('.ol-empty', list);
  if (!lines.length) {
    $$('.line:not(.leaving)', list).forEach(dropLine);
    if (!empty) list.insertAdjacentHTML('beforeend', '<div class="ol-empty">點左邊的商品，<br>就會加到這張訂單</div>');
  } else {
    if (empty) empty.remove();
    const ids = new Set(lines.map(l => l.p.id));
    $$('.line:not(.leaving)', list).forEach(el => { if (!ids.has(el.dataset.id)) dropLine(el); });
    lines.forEach(({ p, qty }) => {
      let el = $$('.line:not(.leaving)', list).find(x => x.dataset.id === p.id);
      if (!el) { el = makeLine(p, qty); list.appendChild(el); list.scrollTop = list.scrollHeight; }
      else { rollNum($('.qty', el), qty); animNum($('.lsub', el), p.price * qty, { prefix: 'NT$', dur: 400 }); }
    });
  }
  const total = cartTotal(), n = lines.reduce((s, l) => s + l.qty, 0);
  animNum($('#total'), total, { prefix: 'NT$' }); animNum($('#cbTotal'), total, { prefix: 'NT$' });
  $('#cbCount').textContent = n ? n + ' 項餐點' : '尚未點餐';
  $('#openSheet').textContent = n ? '查看訂單／結帳' : '查看訂單';
}
function bindPos() {
  const note = $('#note'), body = document.body;
  onEnter(note, () => note.blur());
  note.addEventListener('input', () => $$('.qn', $('#qnotes')).forEach(q => q.classList.toggle('on', note.value.indexOf(q.dataset.q) >= 0)));
  $$('.qn', $('#qnotes')).forEach(q => q.addEventListener('click', () => {
    const k = q.dataset.q;
    if (note.value.indexOf(k) >= 0) note.value = note.value.split(k).join('').replace(/\s*[,，、]\s*[,，、]*/g, '，').replace(/^[，\s]+|[，\s]+$/g, '');
    else note.value = note.value ? note.value + '，' + k : k;
    note.dispatchEvent(new Event('input'));
  }));
  $$('.pay').forEach(b => b.addEventListener('click', () => { ui.pay = b.dataset.pay; syncPay(); }));
  syncPay();
  $('#clearCart').addEventListener('click', () => { ui.cart = []; renderCart(); updateBadges(); });
  const closeSheet = () => body.classList.remove('sheet-open', 'sheet-full');
  $('#openSheet').addEventListener('click', () => { body.classList.remove('sheet-full'); body.classList.add('sheet-open'); });
  $('#closeSheet').addEventListener('click', closeSheet);
  $('#sheetBd').addEventListener('click', closeSheet);
  /* 第 3 招：不壓暗；背後仍可點商品與分類，點到面板以外的空白處才收回 */
  document.addEventListener('pointerdown', e => {
    if (!body.classList.contains('sheet-open')) return;
    const t = e.target;
    if (!t || !t.closest || t.closest('#order, .pcard, .chip, #toast, .overlay, .pwa-ov, .pwa-bar, .dock, .wishbtn, .pill')) return;
    closeSheet();
  });
  /* 抽屜分段：先停半屏，拉把手往上拉再展開全屏，往下拉收回 */
  const grab = $('#grab'); let y0 = null;
  grab.addEventListener('pointerdown', e => { y0 = e.clientY; try { grab.setPointerCapture(e.pointerId); } catch (x) {} });
  grab.addEventListener('pointerup', e => {
    if (y0 == null) return;
    const dy = e.clientY - y0; y0 = null;
    const full = body.classList.contains('sheet-full');
    if (dy < -40) body.classList.add('sheet-full');
    else if (dy > 40) { if (full) body.classList.remove('sheet-full'); else closeSheet(); }
    else body.classList.toggle('sheet-full');
  });
  grab.addEventListener('pointercancel', () => { y0 = null; });
  $('#checkout').addEventListener('click', e => checkout(e.currentTarget));
}
function syncPay() { $$('.pay').forEach(b => b.classList.toggle('on', b.dataset.pay === ui.pay)); }

function checkout(btn) {
  const lines = cartLines();
  if (!lines.length) { shake(btn); toast('先點幾樣餐點再結帳喔'); return; }
  const now = new Date(), date = ymd(now), n = S.orders.filter(o => o.date === date).length + 1;
  const order = { id: uid(), no: '#' + String(n).padStart(3, '0'), date: date, ts: now.getTime(), items: lines.map(l => ({ id: l.p.id, name: l.p.name, price: l.p.price, qty: l.qty })), note: $('#note').value.trim(), pay: ui.pay, total: cartTotal(), void: false };
  S.orders.push(order);
  if (!save()) { S.orders.pop(); return; }
  trackPosEvent('checkout', { shop: S.shop.name, no: order.no, date: date, total: order.total, pay: order.pay, items: order.items.reduce((s, i) => s + i.qty, 0) });
  ui.cart = []; ui.quick.clear(); $('#note').value = ''; $('#note').dispatchEvent(new Event('input'));
  document.body.classList.remove('sheet-open');
  renderCart(); updateBadges();
  toast('已結帳 ' + order.no + '　NT$' + fmt(order.total), { action: '看紙單', onAction: () => showReceipt(order, btn, true) });
}

/* =========================================================
   十、模擬熱感應紙單
   ========================================================= */
function receiptHtml(o) {
  const d = new Date(o.ts);
  return `<div class="paper">
    ${o.void ? '<div class="stamp">已作廢</div>' : ''}
    <div class="r-shop">${esc(S.shop.name)}</div><div class="r-sub">結 帳 單</div><div class="r-no">${esc(o.no)}</div><hr>
    <div class="r-row"><span>時間</span><span>${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${hm(o.ts)}</span></div>
    <div class="r-row"><span>付款</span><span>${esc(PAYS[o.pay])}</span></div><hr>
    ${o.items.map(i => `<div class="r-it"><span>${esc(i.name)}</span><span>x${i.qty}</span><span>${fmt(i.price * i.qty)}</span></div>`).join('')}
    ${o.note ? `<div class="r-note">備註：${esc(o.note)}</div>` : ''}<hr>
    <div class="r-row r-total"><span>合計</span><span>NT$${fmt(o.total)}</span></div><hr>
    <div class="r-foot">宇智速 POS 免費試用版<br>謝謝光臨，歡迎再來</div></div>`;
}
function showReceipt(o, origin, fresh) {
  const m = openDrawer(`<div class="rm">
    <div class="ok-head">${fresh ? `<div class="okcircle">${CHECK}</div><div><b>已結帳，紙單來囉</b><div class="big num">NT$${fmt(o.total)}</div></div>` : `<div><b>補看紙單</b><div class="big">${esc(o.no)}</div></div>`}</div>
    <div class="paperwrap">${receiptHtml(o)}</div>
    <div class="hint"><b>試用版不含實體熱感應機連線。</b>想串接 58mm／80mm 熱感應出單機＋客人桌邊掃碼點餐，可升級專屬方案。</div>
    <div class="rm-acts"><button class="btn dark" data-print>瀏覽器列印此單</button><button class="btn primary" data-next>${fresh ? '下一筆點餐' : '關閉'}</button></div></div>`, origin, { size: 'lg', noMaskClose: false });
  $('[data-print]', m.box).addEventListener('click', () => { $('#printArea').innerHTML = receiptHtml(o); window.print(); });
  $('[data-next]', m.box).addEventListener('click', () => m.close());
}

/* =========================================================
   十一、今日結帳＆營業紀錄
   ========================================================= */
function renderReport() {
  const today = ymd(new Date());
  if (!ui.reportDate) ui.reportDate = today;
  const dates = [...new Set(S.orders.map(o => o.date).concat([today]))].sort().reverse();
  if (dates.indexOf(ui.reportDate) < 0) ui.reportDate = today;
  const day = S.orders.filter(o => o.date === ui.reportDate).sort((a, b) => b.ts - a.ts), ok = day.filter(o => !o.void);
  const rev = ok.reduce((s, o) => s + o.total, 0), cnt = ok.length, avg = cnt ? rev / cnt : 0;
  const isToday = ui.reportDate === today, label = isToday ? '今日' : ui.reportDate;
  const pays = Object.keys(PAYS).map(k => ({ k: k, amt: ok.filter(o => o.pay === k).reduce((s, o) => s + o.total, 0), n: ok.filter(o => o.pay === k).length }));
  const items = {};
  ok.forEach(o => o.items.forEach(i => { items[i.name] = (items[i.name] || 0) + i.qty; }));
  const rank = Object.keys(items).map(k => [k, items[k]]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const v = $('#v-rep');
  v.innerHTML = `<div class="wrap">
    <div class="rep-hero"><div class="rep-bar"><h2>${isToday ? '今日結帳' : label + ' 營業紀錄'}</h2>
      <button class="chip ${isToday ? 'on' : ''}" id="repToday"><span class="chk">${CHECK}</span>今日</button>
      <select class="select" id="repDate" aria-label="選擇日期">${dates.map(d => `<option value="${d}" ${d === ui.reportDate ? 'selected' : ''}>${d}${d === today ? '（今日）' : ''}</option>`).join('')}</select>
      <button class="btn dark" id="repCsv">${isToday ? '匯出今日 CSV' : '匯出此日 CSV'}</button></div></div>
    <div class="stats">
      <div class="stat card hl"><small>${label}總營收</small><b class="num" id="stRev">NT$0</b></div>
      <div class="stat card"><small>${label}總單數</small><b class="num" id="stCnt">0</b></div>
      <div class="stat card"><small>平均客單價</small><b class="num" id="stAvg">NT$0</b></div></div>
    <div class="two">
      <div class="panel card"><h3>付款方式小計</h3>${pays.map(p => `<div class="bar-row"><div class="br-t"><span>${PAYS[p.k]}</span><span class="num">NT$${fmt(p.amt)}・${p.n} 筆</span></div><div class="bar"><i class="${PAYCLS[p.k] === 'lp' ? 'lp' : PAYCLS[p.k] === 'jk' ? 'jk' : ''}" data-w="${rev ? Math.round(p.amt / rev * 100) : 0}"></i></div></div>`).join('')}</div>
      <div class="panel card"><h3>熱銷品項排行</h3>${rank.length ? rank.map((r, i) => `<div class="rank"><i>${i + 1}</i><span class="rn">${esc(r[0])}</span><span class="rq num">${r[1]} 份</span></div>`).join('') : '<div class="none">還沒有結帳紀錄，先去點一筆餐吧</div>'}</div></div>
    <div class="olist card"><h3>${label}訂單明細（${day.length} 筆）</h3>
      ${day.length ? day.map(o => `<div class="orow ${o.void ? 'void' : ''}" data-oid="${o.id}"><span class="t num">${hm(o.ts)}</span><span class="no">${esc(o.no)}</span>
        <div class="sum"><span class="tag ${PAYCLS[o.pay]}">${PAYS[o.pay]}</span>${o.void ? '<span class="tag void">已作廢</span>' : ''}${esc(o.items.map(i => i.name + '×' + i.qty).join('、'))}${o.note ? `<small>備註：${esc(o.note)}</small>` : ''}</div>
        <span class="amt num">NT$${fmt(o.total)}</span>
        <div class="acts"><button class="btn small" data-act="view">補看紙單</button><button class="btn small ghost" data-act="void" ${o.void ? 'disabled' : ''}>作廢</button></div></div>`).join('') : '<div class="none" style="padding:18px 10px">這天還沒有訂單</div>'}
    </div></div>`;
  bindRepHero(v);
  animNum($('#stRev'), rev, { prefix: 'NT$' }); animNum($('#stCnt'), cnt); animNum($('#stAvg'), avg, { prefix: 'NT$' });
  requestAnimationFrame(() => requestAnimationFrame(() => $$('.bar i', v).forEach(b => { b.style.width = b.dataset.w + '%'; })));
  $('#repToday').addEventListener('click', () => { ui.reportDate = today; renderReport(); });
  $('#repDate').addEventListener('change', e => { ui.reportDate = e.target.value; renderReport(); });
  $('#repCsv').addEventListener('click', () => exportCsv(day));
  $$('.orow', v).forEach(row => {
    const o = S.orders.find(x => x.id === row.dataset.oid);
    $('[data-act="view"]', row).addEventListener('click', e => showReceipt(o, e.currentTarget, false));
    $('[data-act="void"]', row).addEventListener('click', () => {
      o.void = true; save(); renderReport();
      toast(o.no + ' 已作廢', { action: '復原', onAction: () => { o.void = false; save(); renderReport(); toast(o.no + ' 已復原'); } });
    });
  });
}
/* 第 1 招：頭圖上滑時「只留標題列」吸頂，數字卡壓在頭圖下緣並吸在標題列下面 */
function bindRepHero(v) {
  const hero = $('.rep-hero', v), title = $('.rep-bar h2', v);
  if (!hero || !title) return;
  /* 吸頂後留下的高度 S = 標題列到頭圖底；數字卡再壓在這條的下緣 */
  const fit = () => {
    const h = $('.rep-hero', v), t = $('.rep-bar h2', v); if (!h || !t || !h.offsetHeight) return;
    const tt = t.getBoundingClientRect().top - h.getBoundingClientRect().top;
    const S = Math.max(40, h.offsetHeight - tt + 18);
    h.style.top = -(h.offsetHeight - S) + 'px';
    v.style.setProperty('--rep-th', (S - 50) + 'px');
    v._repS = S;
  };
  fit();
  requestAnimationFrame(fit);
  if (!v._repBound) {
    v._repBound = true;
    v.addEventListener('scroll', () => {
      const h = $('.rep-hero', v); if (!h) return;
      v.classList.toggle('rep-stuck', v.scrollTop > h.offsetHeight - (v._repS || 80) - 2);
    }, { passive: true });
    window.addEventListener('resize', () => { if (v.classList.contains('on')) fit(); });
  }
  v.classList.remove('rep-stuck');
}
function csvDownload(list, filename) {
  const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  const rows = [['單號', '日期', '時間', '付款方式', '品項', '備註', '金額', '狀態']].concat(list.slice().reverse().map(o => [o.no, o.date, hm(o.ts), PAYS[o.pay], o.items.map(i => i.name + '×' + i.qty).join(' / '), o.note, o.total, o.void ? '已作廢' : '正常']));
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('已匯出 CSV 備份');
}
function exportCsv(day) { csvDownload(day, '宇智速POS_營業紀錄_' + ui.reportDate + '.csv'); }
function exportAllCsv() { csvDownload(S.orders.slice().sort((a, b) => b.ts - a.ts), '宇智速POS_全部營業紀錄_' + ymd(new Date()) + '.csv'); }

/* =========================================================
   十二、菜單管理
   ========================================================= */
function compressImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const max = 400, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
    img.src = url;
  });
}
function formHtml(p, pre, catList) {
  const cats = catList || [...new Set(S.products.map(x => x.cat))];
  return `<label class="field"><span>商品名稱</span><input class="input" id="${pre}Name" maxlength="20" autocomplete="off" placeholder="例如：招牌豚骨拉麵" value="${esc(p ? p.name : '')}"></label>
  <label class="field"><span>分類 <small>可直接點選，或自己輸入新分類</small></span><input class="input" id="${pre}Cat" maxlength="10" autocomplete="off" placeholder="例如：拉麵" value="${esc(p ? p.cat : '')}">
    ${cats.length ? `<div class="catchips">${cats.map(c => `<button type="button" class="qn" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}</label>
  <label class="field"><span>金額（NT$）</span><input class="input num" id="${pre}Price" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" placeholder="例如：180" value="${p ? p.price : ''}"></label>
  <div class="field"><span>商品照片 <small>選填，手機可直接拍照</small></span><div class="photo-row"><div class="photo-prev" id="${pre}Prev">${p ? thumb(p) : '尚未<br>選照片'}</div>
    <div class="photo-btns"><button type="button" class="btn small" data-cam>拍照</button><button type="button" class="btn small" data-pick>從相簿選圖</button><button type="button" class="link" data-rmphoto>移除照片</button></div></div>
    <input type="file" accept="image/*" capture="environment" hidden id="${pre}Cam"><input type="file" accept="image/*" hidden id="${pre}File"></div>
  <div class="errtxt" id="${pre}Err"></div>`;
}
function wireForm(root, pre, p, onSubmit) {
  const f = { img: p ? p.img : '' };
  const name = $('#' + pre + 'Name', root), cat = $('#' + pre + 'Cat', root), price = $('#' + pre + 'Price', root), err = $('#' + pre + 'Err', root), prev = $('#' + pre + 'Prev', root);
  price.addEventListener('input', () => { price.value = price.value.replace(/[^0-9]/g, ''); });
  $$('.catchips .qn', root).forEach(b => b.addEventListener('click', () => { cat.value = b.dataset.cat; }));
  const showPrev = () => { prev.innerHTML = f.img ? thumb({ img: f.img, name: name.value }) : '尚未<br>選照片'; };
  const onFile = async e => {
    const file = e.target.files[0]; if (!file) return;
    try { f.img = await compressImage(file); showPrev(); err.textContent = ''; } catch (x) { err.textContent = '這張照片讀不到，換一張試試'; }
    e.target.value = '';
  };
  $('#' + pre + 'Cam', root).addEventListener('change', onFile); $('#' + pre + 'File', root).addEventListener('change', onFile);
  $('[data-cam]', root).addEventListener('click', () => $('#' + pre + 'Cam', root).click());
  $('[data-pick]', root).addEventListener('click', () => $('#' + pre + 'File', root).click());
  $('[data-rmphoto]', root).addEventListener('click', () => { f.img = ''; showPrev(); });
  const submit = () => {
    const nm = name.value.trim(), ct = cat.value.trim() || '未分類', pr = parseInt(price.value, 10);
    [name, price].forEach(x => x.classList.remove('err'));
    if (!nm) { name.classList.add('err'); shake(name); name.focus(); err.textContent = '請輸入商品名稱'; return; }
    if (isNaN(pr) || pr < 0) { price.classList.add('err'); shake(price); price.focus(); err.textContent = '請輸入金額（數字）'; return; }
    onSubmit({ name: nm, cat: ct, price: pr, img: f.img });
  };
  onEnter(name, () => cat.focus()); onEnter(cat, () => price.focus()); onEnter(price, submit);
  return { submit: submit, reset: () => { name.value = ''; price.value = ''; f.img = ''; showPrev(); err.textContent = ''; }, getImg: () => f.img, setImg: (v) => { f.img = v || ''; showPrev(); } };
}
function renderMenu() {
  const v = $('#v-menu');
  const seed = (addDraft.name || addDraft.cat || addDraft.price || addDraft.img) ? { name: addDraft.name, cat: addDraft.cat, price: addDraft.price, img: addDraft.img } : null;
  v.innerHTML = `<div class="wrap"><div class="menu-grid">
    <div class="formcard card" id="addForm"><h2>新增商品</h2>${formHtml(seed, 'f')}<button class="btn primary big" id="fSave" style="min-height:58px;font-size:19px">加入菜單</button></div>
    <div class="mlist card"><h2>目前菜單（${S.products.length} 個商品）</h2>
      ${S.products.length ? S.products.map(p => `<div class="mrow ${p.active ? '' : 'off'}" data-id="${p.id}"><div class="mt">${thumb(p)}</div><div class="mi"><b>${esc(p.name)}</b><small>${esc(p.cat)}・NT$${fmt(p.price)}${p.active ? '' : '・暫停販售中'}</small></div>
        <div class="macts"><button class="switch ${p.active ? 'on' : ''}" data-act="toggle" aria-pressed="${p.active}"><i></i>${p.active ? '販售中' : '已停售'}</button><button class="btn small" data-act="edit">編輯</button><button class="btn small ghost" data-act="del">刪除</button></div></div>`).join('') : '<div class="none" style="padding:20px 6px">還沒有商品，從左邊新增第一個吧！</div>'}
    </div></div></div>`;
  const form = wireForm($('#addForm'), 'f', seed, data => {
    S.products.push(Object.assign({ id: uid(), active: true }, data));
    if (!save()) { S.products.pop(); return; }
    addDraft.name = addDraft.cat = addDraft.price = addDraft.img = '';
    const b = $('#fSave'); b.innerHTML = CHECK + ' 已加入'; b.classList.add('draw');
    toast('「' + data.name + '」已加入菜單');
    setTimeout(() => renderMenu(), 700);
  });
  const saveAddDraft = () => {
    const n = $('#fName'), c = $('#fCat'), p = $('#fPrice');
    if (!n) return;
    addDraft.name = n.value; addDraft.cat = c ? c.value : ''; addDraft.price = p ? p.value : ''; addDraft.img = form.getImg();
  };
  $('#addForm').addEventListener('input', saveAddDraft);
  $('#addForm').addEventListener('change', () => setTimeout(saveAddDraft, 50));
  $('#fSave').addEventListener('click', form.submit);
  $$('.mrow', v).forEach(row => {
    const p = S.products.find(x => x.id === row.dataset.id);
    $('[data-act="toggle"]', row).addEventListener('click', () => { p.active = !p.active; save(); ui.chipsSig = ''; renderMenu(); });
    $('[data-act="edit"]', row).addEventListener('click', e => editProduct(p, e.currentTarget));
    $('[data-act="del"]', row).addEventListener('click', () => {
      const snap = { idx: S.products.indexOf(p), item: p, cart: ui.cart.filter(l => l.id === p.id) };
      S.products = S.products.filter(x => x.id !== p.id);
      ui.cart = ui.cart.filter(l => l.id !== p.id);
      save(); ui.chipsSig = ''; renderMenu();
      toast('已刪除「' + p.name + '」', { action: '復原', onAction: () => {
        S.products.splice(snap.idx, 0, snap.item);
        snap.cart.forEach(l => ui.cart.push(l));
        save(); ui.chipsSig = ''; renderMenu(); toast('已復原「' + p.name + '」');
      } });
    });
  });
}
function editProduct(p, origin) {
  const seed = (editDraft && editDraft.id === p.id) ? Object.assign({}, p, editDraft) : p;
  const m = openDrawer(`<div class="mpad"><h2 class="mt">編輯商品</h2>${formHtml(seed, 'e')}<div class="mfoot"><button class="btn" id="eCancel">取消</button><button class="btn primary" id="eSave">儲存變更</button></div></div>`, origin, { size: 'md', noMaskClose: true });
  const form = wireForm(m.box, 'e', seed, data => {
    Object.assign(p, data); save(); ui.chipsSig = ''; editDraft = null; m.close(); renderMenu(); toast('已更新「' + p.name + '」');
  });
  const saveEditDraft = () => { editDraft = { id: p.id, name: $('#eName', m.box).value, cat: $('#eCat', m.box).value, price: $('#ePrice', m.box).value, img: form.getImg() }; };
  ['#eName', '#eCat', '#ePrice'].forEach(s => $(s, m.box).addEventListener('input', saveEditDraft));
  $('#eCam', m.box).addEventListener('change', () => setTimeout(saveEditDraft, 0));
  $('#eFile', m.box).addEventListener('change', () => setTimeout(saveEditDraft, 800));
  $('[data-rmphoto]', m.box).addEventListener('click', () => setTimeout(saveEditDraft, 0));
  $('#eSave', m.box).addEventListener('click', form.submit);
  $('#eCancel', m.box).addEventListener('click', () => { editDraft = null; m.close(); });
}

/* =========================================================
   十三、方案與到期鎖定
   ========================================================= */
function planCards(mode) {
  const a = mode === 'lock'
    ? '<button class="btn dark" id="planAcode">輸入續約開通碼</button>'
    : `<a class="btn dark" href="${SITE_URL}" target="_blank" rel="noopener">聯絡宇智速開通</a>`;
  return `<div class="plans">
    <div class="plan a"><span class="ptag">最多人選</span><h3>方案 A｜輕量月訂版</h3><div class="pr num">NT$399<small> ／月</small></div><div class="ps">不綁約，想停隨時停</div>
      <ul><li>${CHECK}<span>原本的菜單與每日結帳紀錄，立刻解鎖繼續用</span></li><li>${CHECK}<span>舊平板、舊電腦、舊手機打開瀏覽器就能用，免買新機</span></li><li>${CHECK}<span>點餐、紙單列印、今日結帳、CSV 備份全都有</span></li></ul>${a}</div>
    <div class="plan b"><h3>方案 B｜專屬進階版</h3><div class="pr num">NT$2,000<small> ／月</small></div><div class="ps">繳滿半年，軟體直接送你！</div>
      <ul><li>${CHECK}<span>串接 58mm／80mm 熱感應出單機，結帳自動出單</span></li><li>${CHECK}<span>客人桌邊掃碼直接下單，單子自動跳到平板，一台平板全搞定</span></li><li>${CHECK}<span>硬體可自己買，也能請宇智速代購（訂金多付一點，幫你測試到好）</span></li><li>${CHECK}<span>硬體原本就是你的，不用再付租金；軟體繳滿 6 個月後免費送你</span></li></ul>
      <a class="btn orange" href="${SITE_URL}" target="_blank" rel="noopener">了解專屬方案</a></div></div>`;
}
function openPlanModal(origin) {
  const s = S.shop, d = daysLeft(), end = new Date(s.endAt);
  const endStr = end.getFullYear() + '/' + pad(end.getMonth() + 1) + '/' + pad(end.getDate());
  const title = s.plan === 'monthly' ? '月訂版使用中' : '用得順手嗎？';
  const sub = s.plan === 'monthly'
    ? '剩餘 <b class="num">' + d + '</b> 天，到期日 ' + endStr + '。到期後菜單與營業紀錄都會保留。'
    : '試用還有 <b class="num">' + d + '</b> 天。菜單與營業紀錄都會保留，想繼續用可以看看方案。';
  const m = openModal(`<div class="mpad"><h2 class="mt">${title}</h2>
    <p class="msub">${sub}</p>
    ${oldBanner(true)}<div style="height:22px"></div>${planCards('modal')}
    <button type="button" class="btn ghost" id="a2hsTeach" style="width:100%;margin-top:18px;min-height:52px">加到主畫面教學</button>
    <p class="msub" style="text-align:center;margin:8px 0 0">加了以後，下次直接點桌面圖示就能收銀，不用再找網址。</p></div>`, origin, 'wide');
  $('#a2hsTeach', m.box).addEventListener('click', e => { if (window.YZSU_a2hs) YZSU_a2hs.open(e.currentTarget); });
}
function showLock(preview) {
  if (!S.shop) return;
  ui.preview = !!preview;
  $('#lockLayer') && $('#lockLayer').remove();
  const nProd = S.products.length, nOrd = S.orders.filter(o => !o.void).length, nDays = new Set(S.orders.map(o => o.date)).size;
  const lock = document.createElement('div');
  lock.className = 'lock'; lock.id = 'lockLayer';
  lock.innerHTML = `<div class="lock-in">
    <span class="badge-lime">${preview ? '預覽：' : ''}37 天免費試用已結束</span>
    <h1>謝謝你試用宇智速 POS！<br>要不要繼續用下去？</h1>
    <div class="keep"><div class="okcircle">${CHECK}</div><div><b>您的菜單與每日營業紀錄都已完整保留，沒有消失！</b><small>${esc(S.shop.name)}：${nProd} 個商品、${nOrd} 筆訂單、${nDays} 天營業紀錄，開通後馬上接著用。</small></div></div>
    ${oldBanner(false)}
    ${planCards('lock')}
    <div class="restart-row" id="restartRow"><div class="rr-t"><span class="rr-tag">或者</span><b>還不想付費？可以重新開始，再免費試用 37 天</b><small>會清除舊菜單與營業紀錄，建議先匯出 CSV 備份。</small></div><button class="btn" id="restartBtn">重新建立資料，再免費試用 37 天</button></div>
    <div class="code-box card"><h3>已經跟宇智速聯絡了？輸入續約開通碼</h3>
      <div class="code-row"><input class="input" id="codeIn" placeholder="輸入開通碼" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn primary" id="codeBtn">解鎖繼續用</button></div>
      <div class="errtxt" id="codeErr"></div>
      <div class="contact-row"><a class="btn" href="${SITE_URL}" target="_blank" rel="noopener">聯絡宇智速開通</a><small>匯款或聯絡後，我們會給你開通碼</small>${preview ? '<button class="btn ghost small" id="lockBack" style="margin-left:auto">返回試用畫面</button>' : ''}</div>
    </div></div>`;
  document.body.appendChild(lock);
  const input = $('#codeIn'), err = $('#codeErr');
  const go = async () => {
    const btn = $('#codeBtn'); if (btn.disabled) return; btn.disabled = true; btn.textContent = '驗證中…';
    const r = await verifyCode(input.value);
    btn.disabled = false; btn.textContent = '解鎖繼續用';
    if (!r.ok) { input.classList.add('err'); shake(input); err.textContent = r.offline ? '現在連不上網路，開通碼需要上網驗證，請連上網路再試一次' : r.busy ? '嘗試太多次了，請 10 分鐘後再試' : r.used ? '這組開通碼已經用過了，請聯絡宇智速' : '開通碼不正確，請再確認一次，或聯絡宇智速'; return; }
    S.shop.plan = r.plan; S.shop.endAt = Math.max(Date.now(), S.shop.endAt) + r.extendDays * DAY; save();
    trackPosEvent('unlock', { shop: S.shop.name, plan: r.plan, endAt: S.shop.endAt });
    $('.lock-in', lock).innerHTML = `<div class="unlocked"><div class="okcircle" style="margin:0 auto;width:96px;height:96px;font-size:54px">${CHECK}</div><h2>解鎖成功！已延長 30 天</h2><p style="color:var(--muted)">菜單與營業紀錄都在，馬上接著收銀。</p></div>`;
    setTimeout(() => { ui.preview = false; lock.remove(); renderMain(); toast('歡迎回來，已延長 30 天'); }, reduced() ? 300 : 1500);
  };
  $('#codeBtn').addEventListener('click', go);
  onEnter(input, go);
  input.addEventListener('input', () => { input.classList.remove('err'); err.textContent = ''; });
  $('#planAcode') && $('#planAcode').addEventListener('click', () => { input.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); input.focus(); });
  $('#lockBack') && $('#lockBack').addEventListener('click', () => { ui.preview = false; lock.remove(); });
  $('#restartBtn').addEventListener('click', e => openRestartConfirm(e.currentTarget));
}

/* 免費重新開始：先彈確認（從按鈕展開），說明會清掉什麼、建議先匯出 CSV */
function openRestartConfirm(origin) {
  const nProd = S.products.length, nOrd = S.orders.length, nDays = new Set(S.orders.map(o => o.date)).size;
  const m = openModal(`<div class="mpad rsc"><h2 class="mt">重新建立資料，再免費試用 37 天？</h2>
    <p class="msub">確認後會從建店第一步重新開始，並重新計算 37 天。下面這些會被清除，<b>清除後無法復原</b>：</p>
    <ul class="rs-list"><li><b class="num">${nProd}</b> 個商品（舊菜單與商品照片）</li><li><b class="num">${nOrd}</b> 筆訂單・<b class="num">${nDays}</b> 天營業紀錄</li></ul>
    <div class="rs-export"><div><b>建議先備份營業紀錄</b><small>${nOrd ? '一鍵下載全部紀錄（CSV 檔，可用 Excel 開啟）' : '目前沒有營業紀錄，不需要備份'}</small></div><button class="btn dark small" id="rsCsv" ${nOrd ? '' : 'disabled'}>匯出全部紀錄 CSV</button></div>
    <div class="mfoot"><button class="btn" id="rsNo">先不要</button><button class="btn orange" id="rsGo">清除並重新試用</button></div></div>`, origin, 'rs md');
  $('#rsNo', m.box).addEventListener('click', () => m.close());
  $('#rsCsv', m.box).addEventListener('click', e => { exportAllCsv(); const b = e.currentTarget; b.classList.add('done'); b.innerHTML = CHECK + ' 已匯出，可以放心清除'; });
  $('#rsGo', m.box).addEventListener('click', () => { m.close(); doRestart(); });
}
function doRestart() {
  const old = S.shop;
  bumpRestart();
  trackPosEvent('restart', { shop: old.name, contact: old.contact, prevStartAt: old.startAt, prevEndAt: old.endAt, prevPlan: old.plan, products: S.products.length, orders: S.orders.length, restarts: restartCount() });
  try { localStorage.removeItem(KEY); } catch (e) {}
  S = load();
  ui.cart = []; ui.filter.clear(); ui.chipsSig = ''; ui.reportDate = null; ui.preview = false; ui.tab = 'pos';
  const lock = $('#lockLayer');
  renderWelcome({ restart: true, name: old.name, contact: old.contact });
  if (lock) { if (reduced()) lock.remove(); else { lock.classList.add('leaving'); setTimeout(() => lock.remove(), 170); } }
}


/* =========================================================
   許願：想要的功能（本機留一份，並預留回報接口 trackPosEvent('wish')）
   ========================================================= */
const WISH_KEY = 'yzsu_pos_wishes';
function loadWishes() { try { const j = JSON.parse(localStorage.getItem(WISH_KEY)); return Array.isArray(j) ? j : []; } catch (e) { return []; } }
function openWish(origin) {
  const shop = S.shop ? S.shop.name : '';
  const m = openModal(`<div class="mpad wishm"><div class="wish-form" id="wishForm">
    <div class="yzsu-cat" role="tablist" aria-label="留言類型" style="display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;margin:0 0 14px;border-radius:14px;background:var(--wash)">
      <button type="button" role="tab" data-cat-btn="wish" aria-selected="true" class="btn" style="min-height:40px;border-radius:11px;font-weight:800">💡 許願／建議</button>
      <button type="button" role="tab" data-cat-btn="collab" aria-selected="false" class="btn" style="min-height:40px;border-radius:11px;font-weight:800;background:transparent;border-color:transparent">🤝 合作洽談</button>
    </div>
    <h2 class="mt" id="wishTitle">許願：你想要什麼功能？</h2>
    <p class="msub">想到什麼都可以說，送出後會進到宇智速共用許願池，我們會認真看。</p>
    <label class="field"><span id="wishLbl">想要的功能／建議 <small style="color:var(--orange)">必填</small></span><textarea class="input wish-ta" id="wishText" maxlength="1000" rows="4" placeholder="例如：想要可以印出標籤貼紙、想要看每週營收比較…">${esc(wishDraft.text)}</textarea></label>
    <div class="field"><span>店名 <small>自動帶入</small></span><div class="wish-shop">${esc(shop) || '（尚未命名）'}</div></div>
    <label class="field"><span id="wishContactLbl">聯絡方式 <small>選填，LINE ID、Email 或電話，做好了可以通知你</small></span><input class="input" id="wishContact" maxlength="120" autocomplete="off" placeholder="LINE ID、Email 或 0912-345-678" value="${esc(wishDraft.contact != null ? wishDraft.contact : (S.shop ? S.shop.contact : ''))}"></label>
    <input type="text" id="wishWeb" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hp-field">
    <div class="errtxt" id="wishErr"></div>
    <div class="mfoot"><button class="btn" id="wishNo">先不要</button><button class="btn primary" id="wishSend">送出許願</button></div>
    <a class="btn" id="wishLineBtn" href="${LINE_CS_URL}" target="_blank" rel="noopener noreferrer" style="margin-top:10px;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#06C755;color:#fff;border-color:#06C755;text-decoration:none">💬 直接加宇智速官方 LINE（@551nbgfj）</a></div>
    <div class="wish-ok" id="wishOk"><div class="okcircle">${CHECK}</div><h2 id="wishOkTitle">收到你的願望了！</h2><p id="wishOkText">謝謝你，宇智速會認真看每一個願望。</p><a class="btn" href="${LINE_CS_URL}" target="_blank" rel="noopener noreferrer" style="margin-bottom:8px;width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#06C755;color:#fff;border-color:#06C755;text-decoration:none">💬 加宇智速官方 LINE</a><button class="btn primary" id="wishOkBtn">好的</button></div></div>`, origin, 'wish md', { noMaskClose: true });
  const ta = $('#wishText', m.box), contact = $('#wishContact', m.box), err = $('#wishErr', m.box), sendBtn = $('#wishSend', m.box);
  let wishCat = 'wish';
  const catOrig = { title: $('#wishTitle', m.box).textContent, sub: ($('.msub', m.box) || {}).textContent || '', lbl: $('#wishLbl', m.box).innerHTML, cl: $('#wishContactLbl', m.box).innerHTML, ph: ta.getAttribute('placeholder'), cph: contact.getAttribute('placeholder'), send: sendBtn.textContent };
  const setCat = (c) => {
    wishCat = c === 'collab' ? 'collab' : 'wish'; const col = wishCat === 'collab';
    $$('[data-cat-btn]', m.box).forEach(b => { const on = b.dataset.catBtn === wishCat; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.style.background = on ? '' : 'transparent'; b.style.borderColor = on ? '' : 'transparent'; });
    $('#wishTitle', m.box).textContent = col ? '🤝 合作洽談留言' : catOrig.title;
    if ($('.msub', m.box)) $('.msub', m.box).textContent = col ? '想討論客製系統、AI 自動化、異業合作或其他商業想法，歡迎留言，送出後會進到宇智速共用許願池。' : catOrig.sub;
    $('#wishLbl', m.box).innerHTML = col ? '合作洽談留言 <small style="color:var(--orange)">必填</small>' : catOrig.lbl;
    ta.setAttribute('placeholder', col ? '想討論客製網站、AI 自動化、異業合作或其他商業想法，歡迎留言…' : catOrig.ph);
    $('#wishContactLbl', m.box).innerHTML = col ? '聯絡方式（建議填寫 LINE ID、電話或 Email，方便我們聯繫您）' : catOrig.cl;
    contact.setAttribute('placeholder', col ? 'LINE ID、電話或 Email' : catOrig.cph);
    sendBtn.textContent = col ? '送出合作留言' : catOrig.send;
    err.textContent = '';
  };
  $$('[data-cat-btn]', m.box).forEach(b => b.addEventListener('click', () => setCat(b.dataset.catBtn)));
  const send = async () => {
    if (sendBtn.disabled) return;
    if (($('#wishWeb', m.box) || {}).value) return;
    const text = ta.value.trim();
    if (!text) { ta.classList.add('err'); shake(ta); ta.focus(); err.textContent = '請先寫下你想要的功能喔'; return; }
    err.textContent = '';
    sendBtn.disabled = true; sendBtn.textContent = '送出中…';
    const wishFull = (shop ? '【' + shop + '】' : '') + text;
    try {
      await window.YZSU_SHARED_WISH.submitWish({
        site: '宇智速 POS 試用',
        siteUrl: window.location.href,
        wish: wishFull.slice(0, 1000),
        contact: contact.value.trim(),
        category: wishCat
      });
      wishDraft.text = ''; wishDraft.contact = contact.value.trim();
      $('#wishOkTitle', m.box).textContent = wishCat === 'collab' ? '收到你的合作洽談留言了！' : '收到你的願望了！';
      $('#wishOkText', m.box).textContent = wishCat === 'collab' ? '宇智速會盡快聯繫你。' : '謝謝你，宇智速會認真看每一個願望。';
      $('.wishm', m.box).classList.add('sent');
      $('.wish-ok .okcircle', m.box).classList.add('go');
      setTimeout(() => m.close(), reduced() ? 1200 : 2600);
    } catch (e) {
      sendBtn.disabled = false; sendBtn.textContent = wishCat === 'collab' ? '送出合作留言' : '送出許願';
      err.textContent = '送出失敗，請稍後再試，或直接點下方按鈕加官方 LINE。';
    }
  };
  const saveWishDraft = () => { wishDraft.text = ta.value; wishDraft.contact = contact.value; };
  ta.addEventListener('input', () => { ta.classList.remove('err'); err.textContent = ''; saveWishDraft(); });
  contact.addEventListener('input', saveWishDraft);
  onEnter(contact, send);
  $('#wishSend', m.box).addEventListener('click', send);
  $('#wishNo', m.box).addEventListener('click', () => { saveWishDraft(); m.close(); });
  $('#wishOkBtn', m.box).addEventListener('click', () => m.close());
  m.box.querySelector('.mclose') && m.box.querySelector('.mclose').addEventListener('click', saveWishDraft);
  setTimeout(() => ta.focus({ preventScroll: true }), reduced() ? 0 : 340);
}

/* =========================================================
   十三之二、QR 桌卡・列印菜單・唯讀菜單頁
   ---------------------------------------------------------
   試用版沒有伺服器：QR 的內容是「本網站網址 + #m=壓縮後的店名與品名價格」，
   客人掃到後由同一個網頁解開、顯示唯讀菜單（不含照片）。
   QR 產生器（qrcode-generator）與壓縮（lz-string）都放在本機 vendor.js，完全不連外。
   ========================================================= */
function menuBase() { return location.href.split('#')[0].split('?')[0]; }
function menuText() {
  const clean = s => String(s).replace(/[\n\t]/g, ' ').trim();
  return [clean(S.shop.name)].concat(activeProducts().map(p => clean(p.cat) + '\t' + clean(p.name) + '\t' + p.price)).join('\n');
}
function menuUrl(table) {
  return menuBase() + '#m=' + LZString.compressToEncodedURIComponent(menuText()) + (table ? '&t=' + table : '');
}
function parseMenuHash(h) {
  const m = /^#m=([^&]+)(?:&t=(\d{1,3}))?/.exec(h || '');
  if (!m || typeof LZString === 'undefined') return null;
  try {
    const txt = LZString.decompressFromEncodedURIComponent(m[1]);
    if (!txt) return null;
    const lines = txt.split('\n');
    const items = lines.slice(1).map(l => l.split('\t')).filter(a => a.length === 3).map(a => ({ cat: a[0], name: a[1], price: parseInt(a[2], 10) || 0 }));
    if (!lines[0] || !items.length) return null;
    return { name: lines[0], items: items, table: m[2] ? parseInt(m[2], 10) : 0 };
  } catch (e) { return null; }
}
function makeQr(text) {
  if (typeof qrcode === 'undefined') return null;
  for (const lvl of ['M', 'L']) {
    try { const q = qrcode(0, lvl); q.addData(text, 'Byte'); q.make(); return q; } catch (e) { /* 太長就換較低的容錯 */ }
  }
  return null;
}
function qrSvg(q) {
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) { if (q.isDark(r, c)) { const s = c; while (c < n && q.isDark(r, c)) c++; d += 'M' + s + ' ' + r + 'h' + (c - s) + 'v1h-' + (c - s) + 'z'; } else c++; }
  }
  return `<svg class="qrsvg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="菜單 QR Code"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
/* QR 狀態：version 越大越密；太密會提示 */
function qrState() {
  const n = activeProducts().length;
  if (!n) return { ok: false, level: 'empty', msg: '菜單還是空的，請先到「菜單管理」加幾個商品，桌卡才有菜單可以看。' };
  const q = makeQr(menuUrl(0));
  if (!q) return { ok: false, level: 'big', msg: '商品太多，放不進一張 QR。請到「菜單管理」把不常賣的品項先停售，再回來產生。' };
  const ver = (q.getModuleCount() - 17) / 4;
  if (ver > 16) return { ok: true, ver: ver, level: 'dense', msg: '商品很多，QR 會很密，手機要靠近才掃得到。建議印大一點，或把不常賣的品項先停售。' };
  if (ver > 10) return { ok: true, ver: ver, level: 'mid', msg: 'QR 稍微偏密，桌卡建議印大一點、保持清晰，掃之前先自己試掃一次。' };
  return { ok: true, ver: ver, level: 'ok', msg: 'QR 疏密剛好，手機很容易掃到。' };
}
let qrCache = { key: '', map: {} };
function qrFor(t) {
  const key = menuText();
  if (qrCache.key !== key) qrCache = { key: key, map: {} };
  if (!qrCache.map[t]) { const q = makeQr(menuUrl(t)); qrCache.map[t] = q ? qrSvg(q) : ''; }
  return qrCache.map[t];
}
function tablesN() { return Math.min(30, Math.max(1, S.tables || 6)); }
function cardsHtml(n) {
  let h = '';
  for (let t = 1; t <= n; t++) h += `<div class="tcard" data-t="${t}"><div class="tc-shop">${esc(S.shop.name)}</div><div class="tc-no"><small>桌號</small><b>${t}</b></div><div class="tc-qr">${qrFor(t)}</div><div class="tc-scan">掃碼看菜單</div><div class="tc-foot">宇智速 POS</div></div>`;
  return h;
}

function bindA2hsTeach(root) {
  const b = $('#a2hsTeach', root || document);
  if (b && window.YZSU_a2hs) b.addEventListener('click', e => YZSU_a2hs.open(e.currentTarget));
}
const A2HS_TEACH_BTN = '<button type="button" class="btn ghost" id="a2hsTeach" style="width:100%;margin-top:14px;min-height:52px">加到主畫面教學</button>';

/* ---------- 列印分頁（QR 桌卡 / 菜單紙） ---------- */
function renderPrint() {
  const v = $('#v-print'); if (!v) return;
  const sub = ui.printSub || 'qr';
  v.innerHTML = `<div class="wrap"><div class="seg" id="seg" role="tablist"><i class="seg-pill" style="--i:${sub === 'qr' ? 0 : 1}"></i>
      <button class="seg-b ${sub === 'qr' ? 'on' : ''}" data-sub="qr" role="tab">QR 桌卡</button><button class="seg-b ${sub === 'menu' ? 'on' : ''}" data-sub="menu" role="tab">列印菜單</button></div>
    <div id="prBody"></div></div>`;
  $$('[data-sub]', v).forEach(b => b.addEventListener('click', () => {
    ui.printSub = b.dataset.sub;
    $$('.seg-b', v).forEach(x => x.classList.toggle('on', x === b));
    $('.seg-pill', v).style.setProperty('--i', b.dataset.sub === 'qr' ? 0 : 1);
    renderPrintBody(true);
  }));
  renderPrintBody(false);
}
function renderPrintBody(animate) {
  const b = $('#prBody'); if (!b) return;
  b.className = animate ? 'swap' : '';
  if ((ui.printSub || 'qr') === 'qr') renderQrCards(b); else renderMenuPaper(b);
}

/* ---------- QR 桌卡 ---------- */
function renderQrCards(box) {
  const st = qrState(), n = tablesN();
  box.innerHTML = `<div class="qr-grid">
    <div class="qr-side card">
      <h2>QR 桌卡</h2><p class="msub">每桌一張，客人用手機掃一下就能看你的菜單。</p>
      <div class="field"><span>桌數</span><div class="tbl-step"><button class="qbtn" id="tbMinus" aria-label="少一桌">−</button><span class="tbn roll num" id="tbN"><span class="rv">${n}</span></span><button class="qbtn plus" id="tbPlus" aria-label="多一桌">+</button><small>桌（1～30）</small></div>
        <div class="catchips" id="tbPre">${[4, 6, 8, 10, 12, 20].map(x => `<button type="button" class="qn ${x === n ? 'on' : ''}" data-n="${x}">${x} 桌</button>`).join('')}</div></div>
      <div class="qr-stat ${st.level}" id="qrStat"><b>${st.ok ? '菜單 ' + activeProducts().length + ' 個商品' : '還不能產生'}</b><span>${st.msg}</span></div>
      <button class="btn primary big" id="qrPrint" ${st.ok ? '' : 'disabled'}>列印桌卡</button>
      <a class="link" id="qrPreviewLink" href="${st.ok ? esc(menuUrl(0)) : '#'}" target="_blank" rel="noopener">先看看客人掃到的菜單頁</a>
      <div class="hint upsell"><b>想要客人掃碼直接下單？</b>升級專屬方案：客人掃碼直接下單，單子自動跳到平板，不用再人工輸入。 <a href="${SITE_URL}" target="_blank" rel="noopener">了解專屬方案</a></div>
      <small class="qr-note">A4 每頁 6 張，印完沿虛線裁開就能放桌上。試用版的 QR 只會顯示菜單（品名與價格，不含照片）；菜單改了價格或商品，記得重新列印桌卡。</small>${A2HS_TEACH_BTN}
    </div>
    <div class="qr-cards" id="qrCards">${st.ok ? cardsHtml(n) : '<div class="empty card"><b>' + (st.level === 'empty' ? '還沒有商品' : '商品太多了') + '</b>' + st.msg + '</div>'}</div></div>`;
  const setN = x => {
    x = Math.min(30, Math.max(1, x)); if (x === tablesN() && S.tables === x) return;
    S.tables = x; save(); rollNum($('#tbN'), x);
    $$('#tbPre .qn').forEach(q => q.classList.toggle('on', +q.dataset.n === x));
    if (st.ok) $('#qrCards').innerHTML = cardsHtml(x);
  };
  $('#tbMinus').addEventListener('click', () => setN(tablesN() - 1));
  $('#tbPlus').addEventListener('click', () => setN(tablesN() + 1));
  $$('#tbPre .qn').forEach(q => q.addEventListener('click', () => setN(+q.dataset.n)));
  $('#qrPrint').addEventListener('click', () => printHtml('<div class="pc-sheet">' + cardsHtml(tablesN()) + '</div>', 'print-cards'));
  const lk = $('#qrPreviewLink'); if (!st.ok) lk.addEventListener('click', e => e.preventDefault());
  bindA2hsTeach(box);
}

/* 把要印的內容放進列印區再呼叫瀏覽器列印（印完自動還原） */
function printHtml(html, cls) {
  const pa = $('#printArea');
  pa.innerHTML = html;
  document.body.classList.add(...cls.split(' '));
  const done = () => { document.body.classList.remove(...cls.split(' ')); pa.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  try { window.print(); } catch (e) { done(); }
}

/* ---------- 列印菜單（自動排版） ---------- */
const PM_LAYOUTS = [
  ['photo', 'A4 直式・圖文', '有照片的品項用圖卡，沒照片的用文字列', 'port'],
  ['land', 'A4 橫式', '三欄並排，品項小圖加價格，看得多', 'land'],
  ['text', '文字精簡', '只有品名與價格，最省墨、最清爽', 'port']
];
const pmLayout = () => PM_LAYOUTS.find(l => l[0] === S.pmLayout) || PM_LAYOUTS[0];
function pmGroups() {
  const g = [];
  activeProducts().forEach(p => { let c = g.find(x => x.cat === p.cat); if (!c) { c = { cat: p.cat, items: [] }; g.push(c); } c.items.push(p); });
  return g;
}
function menuPaperHtml(layout, withQr) {
  const groups = pmGroups();
  let qrBox = '';
  if (withQr) { const q = makeQr(menuUrl(0)); if (q) qrBox = `<div class="pm-qr">${qrSvg(q)}<b>掃碼看菜單</b></div>`; }
  const head = `<header class="pm-head"><div class="pm-t"><h1>${esc(S.shop.name)}</h1><span>菜 單　MENU</span></div>${qrBox}</header>`;
  const price = p => '$' + fmt(p.price);
  let body = '';
  if (!groups.length) body = '<p class="pm-empty">菜單還是空的，先到「菜單管理」加商品。</p>';
  else if (layout === 'photo') {
    body = groups.map(c => {
      const pics = c.items.filter(p => p.img), txt = c.items.filter(p => !p.img);
      return `<section class="pm-cat"><h2>${esc(c.cat)}</h2>${pics.length ? `<div class="pm-cards">${pics.map(p => `<div class="pm-card"><div class="pm-img">${thumb(p)}</div><div class="pm-n">${esc(p.name)}</div><div class="pm-p">${price(p)}</div></div>`).join('')}</div>` : ''}
        ${txt.length ? `<div class="pm-rows ${pics.length ? 'after' : ''}">${txt.map(p => `<div class="pm-row"><span class="n">${esc(p.name)}</span><i></i><b>${price(p)}</b></div>`).join('')}</div>` : ''}</section>`;
    }).join('');
  } else if (layout === 'land') {
    body = `<div class="pm-cols">${groups.map(c => `<section class="pm-cat"><h2>${esc(c.cat)}</h2>${c.items.map(p => `<div class="pm-item ${p.img ? 'has' : ''}">${p.img ? `<span class="pm-th">${thumb(p)}</span>` : ''}<span class="n">${esc(p.name)}</span><i></i><b>${price(p)}</b></div>`).join('')}</section>`).join('')}</div>`;
  } else {
    body = `<div class="pm-cols2">${groups.map(c => `<section class="pm-cat"><h2>${esc(c.cat)}</h2>${c.items.map(p => `<div class="pm-row"><span class="n">${esc(p.name)}</span><i></i><b>${price(p)}</b></div>`).join('')}</section>`).join('')}</div>`;
  }
  return `<div class="pm-sheet pm-${layout}">${head}${body}<footer class="pm-foot">價格單位為新台幣（NT$）</footer></div>`;
}
function fitPaper() {
  const wrap = $('#pmPrev'); if (!wrap) return;
  const paper = $('.pm-sheet', wrap); if (!paper) return;
  const land = pmLayout()[3] === 'land', w = land ? 1123 : 794;
  const avail = wrap.clientWidth - 24;
  wrap.style.setProperty('--z', Math.min(1, Math.max(.3, avail / w)).toFixed(3));
}
function renderMenuPaper(box) {
  const lay = pmLayout(), n = activeProducts().length;
  box.innerHTML = `<div class="pm-grid">
    <div class="pm-side card">
      <h2>列印菜單</h2><p class="msub">用你的品名、價格、照片自動排好，不用再找人做菜單紙。</p>
      <div class="sec-label">選一種版型</div>
      <div class="lay-list" id="layList">${PM_LAYOUTS.map(l => `<button class="lay ${l[0] === lay[0] ? 'on' : ''}" data-lay="${l[0]}" aria-pressed="${l[0] === lay[0]}"><span class="lay-ic ${l[0]}"><i></i><i></i><i></i><i></i></span><span class="lt2"><b>${l[1]}</b><small>${l[2]}</small></span><span class="lay-ck">${CHECK}</span></button>`).join('')}</div>
      <button class="sw-row" id="pmQrSw" aria-pressed="${!!S.pmQr}"><span class="switch ${S.pmQr ? 'on' : ''}" id="pmQrSwi"><i></i></span><span class="swt"><b>角落放「掃碼看菜單」QR</b><small>客人掃了可在手機看菜單（品名與價格）</small></span></button>
      <button class="btn primary big" id="pmPrint" ${n ? '' : 'disabled'}>列印／另存 PDF</button>
      <small class="qr-note">在列印視窗的「目的地」選「另存為 PDF」就能存成檔案。商品多的話會自動分頁，不會把圖卡切一半。</small>${A2HS_TEACH_BTN}
    </div>
    <div class="pm-prev" id="pmPrev"><div class="pm-paperbox">${menuPaperHtml(lay[0], !!S.pmQr)}</div></div></div>`;
  $$('[data-lay]', box).forEach(b => b.addEventListener('click', () => {
    S.pmLayout = b.dataset.lay; save();
    $$('[data-lay]', box).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    swapPaper();
  }));
  $('#pmQrSw').addEventListener('click', e => {
    S.pmQr = !S.pmQr; save();
    e.currentTarget.setAttribute('aria-pressed', !!S.pmQr); $('#pmQrSwi').classList.toggle('on', !!S.pmQr);
    swapPaper();
  });
  $('#pmPrint').addEventListener('click', () => {
    const l = pmLayout();
    printHtml(menuPaperHtml(l[0], !!S.pmQr), 'print-menu pm-' + l[3]);
  });
  bindA2hsTeach(box);
  fitPaper();
}
function swapPaper() {
  const box = $('.pm-paperbox'); if (!box) return;
  box.innerHTML = menuPaperHtml(pmLayout()[0], !!S.pmQr);
  box.classList.remove('flip'); void box.offsetWidth; box.classList.add('flip');
  fitPaper();
}
window.addEventListener('resize', () => { if (ui.tab === 'print') fitPaper(); });

/* ---------- 客人掃碼看到的唯讀菜單頁 ---------- */
function renderMenuPage(info) {
  document.title = info.name + '｜菜單';
  const groups = [];
  info.items.forEach(i => { let g = groups.find(x => x.cat === i.cat); if (!g) { g = { cat: i.cat, items: [] }; groups.push(g); } g.items.push(i); });
  app.innerHTML = `<div class="mpage"><div class="mp-wrap">
    <header class="mp-head"><span class="badge-lime">${info.table ? '桌號 ' + info.table : '線上菜單'}</span><h1>${esc(info.name)}</h1><p>菜單 MENU・價格為新台幣</p></header>
    ${groups.length ? groups.map((g, gi) => `<section class="mp-cat card" style="--k:${gi}"><h2>${esc(g.cat)}</h2>${g.items.map(i => `<div class="mp-it"><span class="n">${esc(i.name)}</span><b class="num">$${fmt(i.price)}</b></div>`).join('')}</section>`).join('') : '<div class="empty card"><b>' + (info.bad ? '請重新掃一次 QR，或向店員詢問' : '這份菜單目前沒有商品') + '</b>' + (info.bad ? '連結可能被截斷了。' : '請向店員詢問。') + '</div>'}
    <div class="mp-tip">掃碼看菜單，點餐請告訴店員喔！</div>
    <a class="mp-promo" href="${esc(menuBase())}"><b>你也想要自己的 POS 收銀機？</b><span>30 秒建好菜單，舊平板、舊手機就能用，免費試用 37 天 →</span></a>
  </div></div>`;
}

/* =========================================================
   十四、啟動
   ========================================================= */
const MENU_MODE = /^#m=/.test(location.hash);
/* 除錯用：網址加 ?preview=expired 才看得到到期畫面（一般使用者畫面上沒有任何入口） */
const DEBUG_EXPIRED = new URLSearchParams(location.search).get('preview') === 'expired';
function boot() {
  if (MENU_MODE) {
    const info = parseMenuHash(location.hash);
    trackPosEvent('menuview', { shop: info ? info.name : '', table: info ? info.table : 0 });
    renderMenuPage(info || { name: '這個菜單連結讀不到', items: [], table: 0, bad: true });
    return;
  }
  if (!S.shop) { renderWelcome(); return; }
  renderMain();
  if (isExpired()) showLock(false);
  else if (DEBUG_EXPIRED) showLock(true);
  else if (window.YZSU_a2hs) setTimeout(function () { YZSU_a2hs.maybeShow('visit'); }, 900);
}
if (!MENU_MODE) trackPosEvent('visit', { path: location.pathname, w: window.innerWidth, h: window.innerHeight, standalone: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches), hasShop: !!S.shop, shop: S.shop ? S.shop.name : '', restarts: restartCount() });
setInterval(() => { if (!MENU_MODE && S.shop && !ui.preview && !$('#lockLayer')) { renderPill(); maybeRemindTrial(); if (isExpired()) showLock(false); } }, 60000);
window.addEventListener('hashchange', () => location.reload());
boot();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
