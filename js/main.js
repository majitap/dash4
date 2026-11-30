// 시작점: 틀 그리기, 화면 전환, 부분 갱신, 이벤트 연결

import { state, actions, subscribe, step, inbox } from "./world.js";
import { INSTANCE } from "./data.js";
import { esc, icon, initTips, hideTip } from "./ui.js";
import { mountCharts } from "./charts.js";
import { mountScore, drawScore, startReplay, stopReplay } from "./score.js";
import { renderDrawer } from "./drawers.js";
import { openPalette, isPaletteOpen, closePalette } from "./palette.js";
import * as today from "./views/today.js";
import * as inboxView from "./views/inbox.js";
import * as flow from "./views/flow.js";
import * as repos from "./views/repos.js";
import * as system from "./views/system.js";

// 새 화면을 추가하려면 여기에 한 줄을 넣는다.
export const ROUTES = [
  { key: "today", label: "오늘", view: today },
  { key: "inbox", label: "할 일", view: inboxView },
  { key: "flow", label: "흐름", view: flow },
  { key: "repos", label: "저장소", view: repos },
  { key: "system", label: "시스템", view: system },
];

const $ = (id) => document.getElementById(id);
const viewEl = $("view");
const topEl = $("top");
const drawerRoot = $("drawer-root");

// ---------- 테마 ----------

function currentTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("dash4-theme", next);
  } catch (e) {}
  topSrc = "";
  renderTop();
  drawScore();
  viewEl.querySelectorAll(".chart").forEach((c) => c._draw?.());
}

// ---------- 머리 ----------

const MARK = `<svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8h9M17 8h3M4 14h5M13 14h7M4 20h12"/></g><path d="M22.500 3.500v21" stroke="var(--live)" stroke-width="2.400" stroke-linecap="round" fill="none"/></svg>`;

let topSrc = "";
function renderTop() {
  const dark = currentTheme() === "dark";
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
  const items = inbox(state);
  const urgent = items.some((i) => i.urgency === "now");
  const html = `
    <a class="brand" href="#/today" aria-label="GitLab 하루 첫 화면">${MARK}<span class="brand-name">GitLab 하루</span></a>
    <nav class="tabs" aria-label="주요 화면">
      ${ROUTES.map((r, i) => {
        const cur = state.route === r.key;
        const n = r.key === "inbox" ? items.length : 0;
        return `<a class="tab" href="#/${r.key}"${cur ? ' aria-current="page"' : ""} aria-keyshortcuts="${i + 1}">${esc(r.label)}${n ? `<span class="tab-count"${urgent ? ' data-tone="crit"' : ""}><span class="sr-only">, </span>${n}<span class="sr-only">건</span></span>` : ""}</a>`;
      }).join("")}
    </nav>
    <div class="top-tools">
      <button class="search" type="button" data-palette aria-label="검색 열기">${icon("search", 16)}<span>찾기</span><kbd>${mac ? "⌘" : "Ctrl"} K</kbd></button>
      <button class="live" type="button" data-action="toggleLive" aria-pressed="${state.live}" aria-label="실시간 갱신 ${state.live ? "멈추기" : "다시 시작"}"><i></i><span>${state.live ? "실시간" : "멈춤"}</span></button>
      <button class="icon-btn" type="button" data-theme-toggle aria-label="${dark ? "밝은" : "어두운"} 테마로 바꾸기">${icon(dark ? "sun" : "moon", 18)}</button>
    </div>`;
  if (html !== topSrc) {
    const tabs = topEl.querySelector(".tabs");
    const left = tabs ? tabs.scrollLeft : 0;
    const refocus = topEl.contains(document.activeElement) && document.activeElement.matches(".tab") ? document.activeElement.getAttribute("href") : null;
    topEl.innerHTML = html;
    topSrc = html;
    topEl.querySelector(".tabs").scrollLeft = left;
    if (refocus) topEl.querySelector(`.tab[href="${refocus}"]`)?.focus({ preventScroll: true });
  }
}

function renderFoot() {
  $("foot").innerHTML = `
    <span>시연용 데이터입니다. 실제 GitLab 인스턴스에 연결되어 있지 않으며, 버튼을 눌러도 바뀌는 것은 이 화면뿐입니다.</span>
    <span>${esc(INSTANCE.host)}, ${esc(INSTANCE.edition)} ${esc(INSTANCE.version)}</span>`;
}

// ---------- 화면 그리기 ----------

let mountedRoute = null;

function setSources(root) {
  root.querySelectorAll("[data-live]").forEach((el) => {
    el._src = el.innerHTML;
  });
}

function focusKey(el) {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const d = el.dataset || {};
  for (const k of ["action", "open", "ui", "sort", "table", "nav", "sel", "goto"]) {
    if (d[k] != null) {
      const arg = d.arg != null ? `[data-arg="${CSS.escape(d.arg)}"]` : d.value != null ? `[data-value="${CSS.escape(d.value)}"]` : "";
      return `[data-${k}="${CSS.escape(d[k])}"]${arg}`;
    }
  }
  return null;
}

function patch(root, html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const fresh = new Map();
  tpl.content.querySelectorAll("[data-live]").forEach((n) => fresh.set(n.dataset.live, n));
  const active = document.activeElement;
  const key = root.contains(active) ? focusKey(active) : null;
  let changed = false;
  root.querySelectorAll("[data-live]").forEach((cur) => {
    const next = fresh.get(cur.dataset.live);
    if (!next) return;
    const src = next.innerHTML;
    if (cur._src !== src) {
      const scroll = cur.scrollTop;
      cur.innerHTML = src;
      cur._src = src;
      cur.scrollTop = scroll;
      changed = true;
    }
  });
  if (changed) {
    mountCharts(root, state);
    if (key && !root.contains(document.activeElement)) root.querySelector(key)?.focus({ preventScroll: true });
  }
}

function render() {
  const route = ROUTES.find((r) => r.key === state.route) || ROUTES[0];
  renderTop();
  const html = route.view.render(state);
  if (mountedRoute !== route.key) {
    hideTip();
    viewEl.innerHTML = html;
    viewEl.dataset.route = route.key;
    setSources(viewEl);
    mountedRoute = route.key;
    document.title = route.key === "today" ? "GitLab 하루 · dash4" : `${route.label} · GitLab 하루`;
    mountScore(viewEl, { onCursor: render });
    mountCharts(viewEl, state);
  } else {
    patch(viewEl, html);
  }
  renderDrawerHost();
}

// ---------- 서랍 ----------

let drawerKey = null;
let drawerReturn = null;

function renderDrawerHost() {
  const d = state.drawer;
  const model = d ? renderDrawer(state, d) : null;
  if (!model) {
    if (drawerKey) {
      drawerRoot.innerHTML = "";
      drawerKey = null;
      document.body.style.overflow = "";
      drawerReturn?.focus?.({ preventScroll: true });
      drawerReturn = null;
    }
    return;
  }
  const key = `${d.type}:${d.id}`;
  if (drawerKey !== key) {
    if (!drawerKey) drawerReturn = document.activeElement;
    drawerRoot.innerHTML = `
      <div class="scrim" data-close></div>
      <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <button class="icon-btn drawer-close" type="button" data-close aria-label="닫기">${icon("x", 18)}</button>
        <div class="drawer-scroll" data-part="body"></div>
        <div class="drawer-foot" data-part="foot"></div>
      </aside>`;
    drawerKey = key;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => drawerRoot.querySelector(".drawer-close")?.focus({ preventScroll: true }));
  }
  const parts = { body: model.body, foot: model.foot || "" };
  const active = document.activeElement;
  const fk = drawerRoot.contains(active) ? focusKey(active) : null;
  for (const [name, html] of Object.entries(parts)) {
    const el = drawerRoot.querySelector(`[data-part="${name}"]`);
    if (el && el._src !== html) {
      const scroll = el.scrollTop;
      el.innerHTML = html;
      el._src = html;
      el.scrollTop = scroll;
      if (name === "foot") el.style.display = html ? "" : "none";
    }
  }
  if (fk && !drawerRoot.contains(document.activeElement)) drawerRoot.querySelector(fk)?.focus({ preventScroll: true });
}

// ---------- 주소 ----------

function routeFromHash() {
  const key = location.hash.replace(/^#\/?/, "").split("?")[0];
  return ROUTES.some((r) => r.key === key) ? key : "today";
}

function onHash() {
  const key = routeFromHash();
  if (key !== state.route || state.drawer) {
    stopReplay();
    state.route = key;
    state.drawer = null;
    render();
    window.scrollTo({ top: 0 });
    viewEl.focus({ preventScroll: true });
  }
}

export function go(route) {
  if (location.hash !== `#/${route}`) location.hash = `#/${route}`;
  else onHash();
}

// ---------- 이벤트 ----------

function parseValue(v) {
  if (v === "true") return true;
  if (v === "false") return false;
  return v !== "" && !isNaN(Number(v)) ? Number(v) : v;
}

const ctx = { go, toggleTheme, startReplay };

document.addEventListener("click", (e) => {
  const t = e.target;
  if (t.closest("[data-palette]")) return openPalette(state, ctx);
  if (t.closest("[data-theme-toggle]")) return toggleTheme();
  if (t.closest("[data-replay]")) return startReplay();
  const anchor = t.closest("[data-anchor]");
  if (anchor) {
    e.preventDefault();
    document.getElementById(anchor.dataset.anchor)?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return;
  }
  const act = t.closest("[data-action]");
  if (act) {
    e.preventDefault();
    const fn = actions[act.dataset.action];
    if (fn) fn(act.dataset.arg);
    return;
  }
  const jump = t.closest("[data-goto]");
  if (jump) {
    stopReplay();
    state.drawer = null;
    if (state.route !== "today") {
      state.route = "today";
      history.replaceState(null, "", "#/today");
    }
    actions.goto(jump.dataset.goto);
    setTimeout(() => document.getElementById("score")?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 140);
    return;
  }
  const ui = t.closest("button[data-ui]");
  if (ui) {
    if (ui.dataset.ui === "range") stopReplay();
    actions.ui(ui.dataset.ui, parseValue(ui.dataset.value));
    if (ui.dataset.ui === "range") {
      if (state.ui.cursor != null && state.ui.cursor < state.now - state.ui.range * 3600000) state.ui.cursor = null;
      drawScore();
    }
    return;
  }
  const sort = t.closest("[data-sort]");
  if (sort) {
    const cur = state.ui.repoSort;
    const key = sort.dataset.sort;
    return actions.ui("repoSort", { key, dir: cur.key === key ? -cur.dir : sort.dataset.dir === "asc" ? 1 : -1 });
  }
  const table = t.closest("[data-table]");
  if (table) return actions.toggleTable(table.dataset.table);
  const sel = t.closest("[data-sel]");
  if (sel) {
    // 좁은 화면에는 오른쪽 칸이 없으니 서랍으로 연다.
    if (window.innerWidth < 900 && sel.dataset.narrow) return actions.open(sel.dataset.narrow);
    return actions.ui("inboxSel", sel.dataset.sel);
  }
  const nav = t.closest("[data-nav]");
  if (nav) {
    e.preventDefault();
    if (nav.dataset.set) {
      const [k, v] = nav.dataset.set.split("=");
      state.ui[k] = parseValue(v);
    }
    return go(nav.dataset.nav);
  }
  if (t.closest("[data-close]")) return actions.close();
  const open = t.closest("[data-open]");
  if (open) return actions.open(open.dataset.open);
});

document.addEventListener("input", (e) => {
  const el = e.target.closest?.("input[data-ui]");
  if (el) actions.ui(el.dataset.ui, el.value);
});

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    return isPaletteOpen() ? closePalette() : openPalette(state, ctx);
  }
  if (e.key === "Escape") {
    if (isPaletteOpen()) return closePalette();
    if (state.drawer) return actions.close();
    if (state.ui.replay) return stopReplay();
    if (state.ui.cursor != null) return actions.cursor(null);
  }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (typing || isPaletteOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "/") {
    e.preventDefault();
    return openPalette(state, ctx);
  }
  if (!state.drawer && /^[1-9]$/.test(e.key) && ROUTES[Number(e.key) - 1]) return go(ROUTES[Number(e.key) - 1].key);
  if (!state.drawer && state.route === "inbox" && (e.key === "j" || e.key === "k" || e.key === "ArrowDown" || e.key === "ArrowUp") && !e.target.closest?.(".score-hit")) {
    const items = inbox(state);
    if (!items.length) return;
    const i = Math.max(0, items.findIndex((x) => x.key === state.ui.inboxSel));
    const next = items[Math.min(items.length - 1, Math.max(0, i + (e.key === "j" || e.key === "ArrowDown" ? 1 : -1)))];
    e.preventDefault();
    actions.ui("inboxSel", next.key);
    requestAnimationFrame(() => viewEl.querySelector(`[data-sel="${CSS.escape(next.key)}"]`)?.scrollIntoView({ block: "nearest" }));
    return;
  }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-open][tabindex], [data-nav][tabindex], [data-goto][tabindex], [data-sel][tabindex]")) {
    e.preventDefault();
    e.target.click();
  }
  if (e.key === "Tab" && state.drawer) {
    const f = [...drawerRoot.querySelectorAll("button, a[href], input, select, [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!drawerRoot.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }
});

window.addEventListener("hashchange", onHash);
window.addEventListener("scroll", () => topEl.classList.toggle("is-stuck", window.scrollY > 4), { passive: true });

// ---------- 시작 ----------

state.route = routeFromHash();
renderFoot();
initTips();
subscribe(() => {
  render();
  drawScore();
});
render();

let last = performance.now();
setInterval(() => {
  const t = performance.now();
  const dt = Math.min(3, (t - last) / 1000);
  last = t;
  step(dt);
  if (!state.live || state.ui.replay) return;
  render();
  drawScore();
}, 1000);

window.__dash4 = { state, actions };
