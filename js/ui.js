// 공통 도구: 이스케이프, 숫자·시간 표기, 아이콘, 상태 표시, 말풍선, 알림

import { groupOf, PEOPLE } from "./data.js";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const num = (n) => Math.round(n).toLocaleString("ko-KR");
export const fix1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function dur(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec}초`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return s ? `${m}분 ${s}초` : `${m}분`;
  const h = Math.floor(m / 60);
  return `${h}시간 ${m % 60}분`;
}

export function ago(min) {
  min = Math.max(0, Math.floor(min));
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d === 1) return "어제";
  return `${d}일 전`;
}

export const agoTs = (ts, now) => ago((now - ts) / 60000);

export function size(mb) {
  if (mb >= 1024 * 1024) return `${fix1(mb / 1024 / 1024)} TB`;
  if (mb >= 1024) return `${fix1(mb / 1024)} GB`;
  return `${Math.round(mb)} MB`;
}

const p2 = (n) => String(n).padStart(2, "0");
export const hhmm = (ts) => {
  const d = new Date(ts);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const hhmmss = (ts) => {
  const d = new Date(ts);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
export const dateLong = (ts) => {
  const d = new Date(ts);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`;
};
export const dateShort = (ts) => {
  const d = new Date(ts);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};

// ---------- 아이콘 ----------

const PATHS = {
  check: '<path d="M5 12.5l4.500 4.500L19 7.500"/>',
  x: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  minus: '<path d="M7 12h10"/>',
  spin: '<path d="M12 4.500a7.500 7.500 0 1 0 7.500 7.500"/>',
  bang: '<path d="M12 6.500v7M12 17.200v.300"/>',
  pause: '<path d="M9 6.500v11M15 6.500v11"/>',
  play: '<path d="M8.500 6l10 6-10 6z" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  sun: '<circle cx="12" cy="12" r="3.800"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>',
  moon: '<path d="M20 14.300A8 8 0 0 1 9.700 4a8 8 0 1 0 10.300 10.300z"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  up: '<path d="M12 18.500V5.500M6.500 11L12 5.500l5.500 5.500"/>',
  down: '<path d="M12 5.500v13M6.500 13l5.500 5.500 5.500-5.500"/>',
  fold: '<path d="M11.500 6.500L6 12l5.500 5.500M18 6.500L12.500 12l5.500 5.500"/>',
  retry: '<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500"/><path d="M19.800 4.500v4.200h-4.200"/>',
  list: '<path d="M4.500 7h15M4.500 12h15M4.500 17h15"/>',
  bars: '<path d="M6 19v-8M12 19V5M18 19v-5"/>',
  merge: '<circle cx="6.500" cy="6" r="2.200"/><circle cx="6.500" cy="18" r="2.200"/><circle cx="17.500" cy="12" r="2.200"/><path d="M6.500 8.200v7.600M8.700 6.300c5 .400 3.600 5.700 6.600 5.700"/>',
  commit: '<circle cx="12" cy="12" r="3.200"/><path d="M3 12h5.800M15.200 12H21"/>',
  shield: '<path d="M12 3.500l7 2.700v5.300c0 4.300-2.900 7.300-7 9-4.100-1.700-7-4.700-7-9V6.200z"/>',
  server: '<rect x="4" y="4.500" width="16" height="6.500" rx="1.800"/><rect x="4" y="13" width="16" height="6.500" rx="1.800"/><path d="M7.500 7.800h.100M7.500 16.300h.100"/>',
  box: '<path d="M12 3.500l8 4.200v8.600l-8 4.200-8-4.200V7.700z"/><path d="M4.300 7.900L12 12l7.700-4.100M12 12v8.300"/>',
  flow: '<circle cx="5" cy="12" r="2.200"/><circle cx="19" cy="12" r="2.200"/><circle cx="12" cy="12" r="2.200"/><path d="M7.200 12h2.600M14.200 12h2.600"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3.500V7M14 3.500V7M10 17v3.500M14 17v3.500M3.500 10H7M3.500 14H7M17 10h3.500M17 14h3.500"/>',
  user: '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 19.500c.800-3.500 3.600-5 7-5s6.200 1.500 7 5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  eye: '<path d="M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.600"/>',
  bolt: '<path d="M13 3.500L5.500 13.500H12l-1 7 7.500-10H12z"/>',
};

export function icon(name, sz = 16, sw = 2) {
  return `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ""}</svg>`;
}

// ---------- 상태 ----------

export const STATUS = {
  success: { label: "성공", ico: "check" },
  failed: { label: "실패", ico: "x" },
  running: { label: "실행 중", ico: "spin" },
  waiting: { label: "대기", ico: "" },
  pending: { label: "대기", ico: "" },
  canceled: { label: "취소", ico: "minus" },
  skipped: { label: "건너뜀", ico: "minus" },
};

// 모양(아이콘)과 색, 글자를 항상 함께 쓴다. 색만으로 상태를 말하지 않는다.
export function st(kind, label, icoName) {
  const map = { success: "check", good: "check", failed: "x", crit: "bang", running: "spin", run: "play", warn: "bang", waiting: "", hollow: "", canceled: "minus", idle: "minus", paused: "pause" };
  const key = kind === "pending" ? "waiting" : kind === "skipped" ? "canceled" : kind;
  const text = label ?? STATUS[kind]?.label ?? "";
  const name = icoName ?? map[key] ?? "";
  return `<span class="st" data-s="${esc(key)}"><span class="st-ico">${name ? icon(name, 11, 3) : ""}</span>${esc(text)}</span>`;
}

export const tag = (text, tone) => `<span class="tag"${tone ? ` data-tone="${tone}"` : ""}>${tone ? "<i></i>" : ""}${esc(text)}</span>`;

export function bullet(path, small) {
  const g = groupOf(path);
  return `<span class="bullet${small ? " bullet-sm" : ""}" title="${esc(g.label)} 그룹" aria-hidden="true">${g.code}</span>`;
}

export function who(name, withDept) {
  const p = PEOPLE[name];
  const init = esc(String(name).slice(-2));
  return `<span class="who"><span class="avatar" aria-hidden="true">${init}</span><span class="clip">${esc(name)}${withDept && p ? ` <span style="color:var(--ink-3);font-weight:400">${esc(p.dept)}</span>` : ""}</span></span>`;
}

export function meter(pct, opts = {}) {
  const warnAt = opts.warn ?? 75;
  const critAt = opts.crit ?? 88;
  const level = pct >= critAt ? "crit" : pct >= warnAt ? "warn" : "";
  const label = opts.label ? `${opts.label} ` : "";
  return `<span class="meter"${level ? ` data-level="${level}"` : ""} role="img" aria-label="${esc(label)}${Math.round(pct)}%${level === "crit" ? ", 위험" : level === "warn" ? ", 주의" : ""}"><span class="meter-track"><span class="meter-fill" style="width:${clamp(pct, 0, 100)}%"></span></span><span class="meter-val">${Math.round(pct)}%</span></span>`;
}

export function segbar(parts, opts = {}) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const tall = opts.tall;
  const label = parts.filter((p) => p.value > 0).map((p) => `${p.label} ${opts.fmt ? opts.fmt(p.value) : Math.round((p.value / total) * 100) + "%"}`).join(", ");
  const inner = parts
    .filter((p) => p.value > 0)
    .map((p) => {
      const share = (p.value / total) * 100;
      const text = tall && share >= 11 ? `${Math.round(share)}%` : "";
      const tip = `${p.label}\n${opts.fmt ? opts.fmt(p.value) : ""} ${Math.round(share)}%`.trim();
      return `<i style="flex:${p.value} 0 0;background:${p.color}${p.dark ? ";color:#0e1726" : ""}" data-tip="${esc(tip)}">${text}</i>`;
    })
    .join("");
  return `<span class="segbar${tall ? " segbar-tall" : ""}" role="img" aria-label="${esc(label)}">${inner}</span>`;
}

export const legend = (items) =>
  `<div class="legend">${items.map((i) => `<span><i${i.line ? ' class="line"' : ""} style="background:${i.color}"></i>${esc(i.label)}</span>`).join("")}</div>`;

export function delta(text, good, dirUp) {
  return `<span class="delta" data-good="${good}">${icon(dirUp ? "up" : "down", 12, 2.600)}${esc(text)}</span>`;
}

// ---------- 말풍선 ----------

const tipEl = () => document.getElementById("tip");

export function showTip(html, x, y) {
  const el = tipEl();
  if (!el) return;
  el.innerHTML = html;
  el.hidden = false;
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = x + 14;
  let top = y + 16;
  if (left + r.width > vw - 8) left = x - r.width - 14;
  if (left < 8) left = 8;
  if (top + r.height > vh - 8) top = y - r.height - 12;
  if (top < 8) top = 8;
  el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

export function hideTip() {
  const el = tipEl();
  if (el) el.hidden = true;
}

// data-tip="첫 줄\n다음 줄": 첫 줄이 제목이 된다.
export function tipHtmlFromText(text) {
  const [head, ...rest] = String(text).split("\n");
  return `<b>${esc(head)}</b>${rest.map((l) => `<div class="tip-dim">${esc(l)}</div>`).join("")}`;
}

export function initTips() {
  let current = null;
  const over = (e) => {
    const t = e.target.closest?.("[data-tip]");
    if (!t) {
      if (current) {
        current = null;
        hideTip();
      }
      return;
    }
    current = t;
    showTip(tipHtmlFromText(t.dataset.tip), e.clientX, e.clientY);
  };
  document.addEventListener("mousemove", over, { passive: true });
  document.addEventListener("focusin", (e) => {
    const t = e.target.closest?.("[data-tip]");
    if (!t) return;
    const r = t.getBoundingClientRect();
    current = t;
    showTip(tipHtmlFromText(t.dataset.tip), r.left + r.width / 2, r.bottom - 8);
  });
  document.addEventListener("focusout", () => {
    if (current) {
      current = null;
      hideTip();
    }
  });
  document.addEventListener("scroll", () => {
    current = null;
    hideTip();
  }, { passive: true, capture: true });
}

// ---------- 알림 ----------

export function toast({ title, desc, tone = "good" }) {
  const host = document.getElementById("toasts");
  if (!host) return;
  const el = document.createElement("div");
  el.className = "toast";
  const kind = tone === "crit" ? "crit" : tone === "warn" ? "warn" : tone === "run" ? "run" : "good";
  el.innerHTML = `<span class="st" data-s="${kind}"><span class="st-ico">${icon(kind === "good" ? "check" : kind === "run" ? "play" : "bang", 11, 3)}</span></span><div><div class="toast-title">${esc(title)}</div>${desc ? `<div class="toast-desc">${esc(desc)}</div>` : ""}</div>`;
  host.appendChild(el);
  while (host.children.length > 4) host.firstChild.remove();
  setTimeout(() => {
    el.style.transition = "opacity .3s, transform .3s";
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    setTimeout(() => el.remove(), 320);
  }, 4200);
}
