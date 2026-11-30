// 검색 팔레트: 화면 이동, 동작 실행, 파이프라인·프로젝트·MR·사람 찾기

import { actions, openFailures } from "./world.js";
import { esc, icon } from "./ui.js";

const root = () => document.getElementById("palette-root");
let open = false;
let items = [];
let index = 0;
let returnFocus = null;

export const isPaletteOpen = () => open;

function build(state, ctx) {
  const nav = [
    ["today", "오늘", "하루 기록표와 지금 상태"],
    ["inbox", "할 일", "사람이 손을 대야 풀리는 일"],
    ["flow", "흐름", "변경이 운영에 닿기까지 걸리는 시간"],
    ["repos", "저장소", "저장소를 같은 잣대로 견주기"],
    ["system", "시스템", "러너, 노드, 가용성, 스토리지, 보안"],
  ].map(([key, title, sub]) => ({ group: "화면", ico: "right", title, sub, run: () => ctx.go(key) }));

  const cmds = [
    { group: "동작", ico: "play", title: "하루를 처음부터 다시 보기", sub: "기록표가 구간의 처음부터 지금까지 다시 그려집니다", run: () => { ctx.go("today"); setTimeout(() => ctx.startReplay(), 120); } },
    { group: "동작", ico: "flow", title: "파이프라인 실행", sub: "임의의 프로젝트에서 새 파이프라인을 시작합니다", run: () => actions.run() },
    { group: "동작", ico: state.live ? "pause" : "play", title: state.live ? "실시간 갱신 멈추기" : "실시간 갱신 다시 시작", sub: "화면의 값을 지금 시점에 고정하거나 풉니다", run: () => actions.toggleLive() },
    { group: "동작", ico: "moon", title: "테마 바꾸기", sub: "밝은 테마와 어두운 테마를 오갑니다", run: () => ctx.toggleTheme() },
  ];

  const now = state.now;
  const running = state.pipelines.filter((p) => now >= p.start && now < p.end);
  const failed = openFailures(state);
  const recent = state.pipelines.filter((p) => p.end <= now).slice(-14).reverse();
  const seen = new Set();
  const pipes = [...failed, ...running, ...recent]
    .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
    .map((p) => ({
      group: "파이프라인", ico: "flow", title: `#${p.id} ${p.title}`, sub: `${p.project}, ${p.author}`, text: `${p.id} ${p.title} ${p.project} ${p.author} ${p.ref}`,
      run: () => actions.open(`pipeline:${p.id}`),
    }));
  const projects = state.projects.map((p) => ({ group: "저장소", ico: "box", title: p.path, sub: p.desc, text: `${p.path} ${p.desc} ${p.lang}`, run: () => actions.open(`project:${p.id}`) }));
  const mrs = state.mrs.map((m) => ({ group: "머지 리퀘스트", ico: "merge", title: `!${m.iid} ${m.title}`, sub: `${m.project}, ${m.author}`, text: `${m.iid} ${m.title} ${m.project} ${m.author} ${m.reviewer}`, run: () => actions.open(`mr:${m.iid}`) }));
  const incs = state.incidents.map((i) => ({ group: "인시던트", ico: "bolt", title: `${i.severity} ${i.title}`, sub: `${i.service}, ${i.owner}`, text: `${i.id} ${i.title} ${i.service}`, run: () => actions.open(`incident:${i.id}`) }));
  return [...nav, ...cmds, ...pipes, ...incs, ...projects, ...mrs];
}

function filter(all, q) {
  q = q.trim().toLowerCase();
  if (!q) return all.filter((i) => i.group === "화면" || i.group === "동작").concat(all.filter((i) => i.group === "파이프라인").slice(0, 5));
  const words = q.split(/\s+/);
  return all.filter((i) => {
    const hay = `${i.title} ${i.sub} ${i.text || ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }).slice(0, 40);
}

function listHtml() {
  if (!items.length) return `<div class="empty"><strong>찾는 것이 없습니다</strong>저장소 경로, 파이프라인 번호, MR 제목으로 다시 찾아보세요.</div>`;
  let lastGroup = "";
  return items
    .map((it, i) => {
      const head = it.group !== lastGroup ? `<div class="palette-group">${esc(it.group)}</div>` : "";
      lastGroup = it.group;
      return `${head}<button type="button" class="palette-item" role="option" id="pal-${i}" data-i="${i}" aria-selected="${i === index}"><span class="p-ico">${icon(it.ico, 15)}</span><span class="p-text"><span class="p-title clip" style="display:block">${esc(it.title)}</span><span class="p-sub clip" style="display:block">${esc(it.sub)}</span></span></button>`;
    })
    .join("");
}

export function openPalette(state, ctx) {
  if (open) return;
  open = true;
  returnFocus = document.activeElement;
  const all = build(state, ctx);
  items = filter(all, "");
  index = 0;
  const el = root();
  el.innerHTML = `
    <div class="scrim" style="z-index:70" data-pal-close></div>
    <div class="palette" role="dialog" aria-modal="true" aria-label="검색">
      <div class="palette-input">${icon("search", 18)}<input type="text" placeholder="무엇을 찾으세요?" aria-label="검색어" aria-controls="pal-list" autocomplete="off" spellcheck="false" /><kbd>Esc</kbd></div>
      <div class="palette-list" id="pal-list" role="listbox">${listHtml()}</div>
      <div class="palette-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> 이동</span><span><kbd>Enter</kbd> 열기</span></div>
    </div>`;
  const input = el.querySelector("input");
  const list = el.querySelector(".palette-list");
  const refresh = () => {
    list.innerHTML = listHtml();
    input.setAttribute("aria-activedescendant", items.length ? `pal-${index}` : "");
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  };
  const run = (i) => {
    const it = items[i];
    if (!it) return;
    closePalette(true);
    it.run();
  };
  input.addEventListener("input", () => {
    items = filter(all, input.value);
    index = 0;
    refresh();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      index = Math.min(items.length - 1, index + 1);
      refresh();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      index = Math.max(0, index - 1);
      refresh();
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(index);
    } else if (e.key === "Tab") {
      e.preventDefault();
    }
  });
  el.addEventListener("click", onClick);
  function onClick(e) {
    if (e.target.closest("[data-pal-close]")) return closePalette();
    const b = e.target.closest(".palette-item");
    if (b) run(Number(b.dataset.i));
  }
  el._off = () => el.removeEventListener("click", onClick);
  input.focus();
}

export function closePalette(skipFocus) {
  if (!open) return;
  open = false;
  const el = root();
  el._off?.();
  el.innerHTML = "";
  if (!skipFocus) returnFocus?.focus?.({ preventScroll: true });
  returnFocus = null;
}
