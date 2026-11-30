// 할 일: 사람이 손을 대야 풀리는 것만 한 줄씩 모은다. 왼쪽에서 고르고 오른쪽에서 처리한다.

import { esc, agoTs, hhmm, icon } from "../ui.js";
import { inbox } from "../world.js";
import { detail } from "../drawers.js";

const GROUPS = [
  { key: "now", label: "지금", note: "미루면 다른 사람의 일이 멈춥니다" },
  { key: "today", label: "오늘 안에", note: "" },
  { key: "week", label: "이번 주", note: "" },
];

const KIND = {
  incident: { type: "incident", word: "인시던트", ico: "bolt" },
  pipeline: { type: "pipeline", word: "파이프라인", ico: "flow" },
  vuln: { type: "vuln", word: "취약점", ico: "shield" },
  runner: { type: "runner", word: "러너", ico: "cpu" },
  mr: { type: "mr", word: "머지 리퀘스트", ico: "merge" },
  access: { type: "access", word: "권한 요청", ico: "user" },
  user: { type: "user", word: "계정", ico: "user" },
};

export function selected(s, items = inbox(s)) {
  return items.find((i) => i.key === s.ui.inboxSel) || items[0] || null;
}

function list(s, items, sel) {
  if (!items.length) {
    return `<div class="empty empty-big"><strong>할 일이 없습니다</strong>실패한 파이프라인, 멈춘 리뷰, 결재 요청이 생기면 급한 순서로 여기에 쌓입니다.</div>${done(s)}`;
  }
  return (
    GROUPS.map((g) => {
      const rows = items.filter((i) => i.urgency === g.key);
      if (!rows.length) return "";
      return `<div class="ib-group">
        <div class="ib-group-head"><h2>${g.label}</h2><span class="num">${rows.length}</span>${g.note ? `<span class="ib-group-note">${g.note}</span>` : ""}</div>
        <ul>${rows
          .map((i) => {
            const k = KIND[i.kind];
            const on = sel && sel.key === i.key;
            return `<li><button type="button" class="ib-item" data-sel="${esc(i.key)}" data-narrow="${k.type}:${esc(i.ref)}" aria-pressed="${on}"${i.tone ? ` data-tone="${i.tone}"` : ""}>
              <span class="ib-mark" aria-hidden="true">${icon(k.ico, 16, 1.800)}</span>
              <span class="ib-body">
                <span class="ib-title">${esc(i.title)}</span>
                <span class="ib-where clip">${esc(i.where)}${i.sub ? `, ${esc(i.sub)}` : ""}</span>
              </span>
              <span class="ib-meta"><span class="num">${agoTs(i.since, s.now)}</span>${i.who ? `<span>${esc(i.who)}</span>` : ""}</span>
            </button></li>`;
          })
          .join("")}</ul>
      </div>`;
    }).join("") + done(s)
  );
}

function done(s) {
  if (!s.handled.length) return "";
  return `<div class="ib-group ib-done">
    <div class="ib-group-head"><h2>방금 처리한 일</h2><span class="num">${s.handled.length}</span></div>
    <ul>${s.handled.map((h) => `<li><span class="ib-done-mark" aria-hidden="true">${icon("check", 12, 3)}</span><span>${esc(h.text)}</span><span class="num">${hhmm(h.ts)}</span></li>`).join("")}</ul>
  </div>`;
}

function pane(s, sel) {
  if (!sel) return `<div class="empty"><strong>고를 것이 없습니다</strong>왼쪽 목록이 비어 있습니다.</div>`;
  const m = detail(s, KIND[sel.kind].type, sel.ref);
  if (!m) return "";
  return `
    <div class="kicker">${m.kicker}</div>
    <h2 class="pane-title">${m.title}</h2>
    ${m.actions ? `<div class="pane-actions">${m.actions}</div>` : ""}
    <div class="pane-body">${m.body}</div>`;
}

export function render(s) {
  const items = inbox(s);
  const sel = selected(s, items);
  const n = (k) => items.filter((i) => i.urgency === k).length;
  const sentence = items.length
    ? `지금 처리할 일이 <span class="num">${n("now")}</span>건, 오늘 안에 볼 일이 <span class="num">${n("today")}</span>건, 이번 주 안에 볼 일이 <span class="num">${n("week")}</span>건입니다.`
    : "모두 처리했습니다.";
  return `
  <div class="page-head">
    <div data-live="ib-head">
      <h1 class="page-title">할 일</h1>
      <p class="page-sub">${sentence}</p>
    </div>
    <p class="keys" aria-hidden="true"><kbd>J</kbd> <kbd>K</kbd> 또는 <kbd>↑</kbd> <kbd>↓</kbd> 로 옮겨 다닙니다</p>
  </div>
  <div class="inbox">
    <div class="ib-list" data-live="ib-list">${list(s, items, sel)}</div>
    <div class="ib-pane" data-live="ib-pane">${pane(s, sel)}</div>
  </div>`;
}
