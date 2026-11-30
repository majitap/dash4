// 오늘: 하루를 한 장의 기록표로 본다. 지금을 보다가, 끌어서 어느 순간으로든 되돌아갈 수 있다.

import { esc, num, dur, hhmm, dateLong, icon, bullet } from "../ui.js";
import { HOUR, MIN, viewTime, isLive, runningAt, incidentsAt, summary, moments, openFailures, currentStage, progressAt } from "../world.js";
import { scoreHtml } from "../score.js";
import { head, seg, stageBar } from "../parts.js";

const p2 = (n) => String(n).padStart(2, "0");

function nowPanel(s) {
  const vt = viewTime(s);
  const live = isLive(s);
  const d = new Date(vt);
  const inc = incidentsAt(vt);
  const top = inc.find((i) => i.severity === "S1") || inc[0];
  const run = runningAt(vt).length;
  const fails = openFailures(s).length;
  const lines = [];
  if (top) {
    const mins = Math.max(1, Math.round((vt - top.start) / MIN));
    lines.push(`<button type="button" class="now-line" data-tone="${top.severity === "S1" ? "crit" : "warn"}" data-open="incident:${top.id}"><i></i><span><b>${esc(top.severity)} ${esc(top.title)}</b>, ${mins}분째</span>${icon("right", 14)}</button>`);
  } else {
    lines.push(`<div class="now-line"><i></i><span>진행 중인 인시던트가 없습니다</span></div>`);
  }
  lines.push(`<div class="now-line" data-tone="live"><i></i><span>파이프라인 <b class="num">${run}</b>개가 ${live ? "돌고 있습니다" : "돌고 있었습니다"}</span></div>`);
  if (live) {
    lines.push(
      fails
        ? `<a class="now-line" data-tone="crit" href="#/inbox"><i></i><span>실패한 파이프라인 <b class="num">${fails}</b>건이 손을 기다립니다</span>${icon("right", 14)}</a>`
        : `<div class="now-line"><i></i><span>손을 기다리는 실패가 없습니다</span></div>`
    );
  } else {
    lines.push(`<div class="now-line"><i></i><span>지금보다 <b class="num">${dur((s.now - vt) / 1000)}</b> 전의 모습입니다</span></div>`);
  }
  return `
    <div class="now-clock" data-mode="${live ? "live" : "past"}">
      <div class="now-label">${s.ui.replay ? "다시 보는 중" : live ? "지금" : "되돌아본 시각"}</div>
      <div class="now-time num" aria-label="${d.getHours()}시 ${d.getMinutes()}분">${p2(d.getHours())}:${p2(d.getMinutes())}<small>${p2(d.getSeconds())}</small></div>
      <div class="now-date">${dateLong(vt)}</div>
    </div>
    <div class="now-lines">${lines.join("")}</div>`;
}

function tools(s) {
  const live = isLive(s);
  return `
    ${seg("range", s.ui.range, [{ value: 1, label: "1시간" }, { value: 6, label: "6시간" }, { value: 24, label: "24시간" }], "보는 구간")}
    <button type="button" class="btn" data-replay aria-pressed="${!!s.ui.replay}">${icon(s.ui.replay ? "pause" : "play", 14)}${s.ui.replay ? "멈추기" : "처음부터 다시 보기"}</button>
    ${!live && !s.ui.replay ? `<button type="button" class="btn btn-live" data-action="cursor">${icon("right", 14)}지금으로</button>` : ""}`;
}

function momentList(s) {
  const list = moments(s);
  return `<ol class="moments">${list
    .map(
      (m) => `<li>
        <button type="button" class="moment" data-goto="${m.ts}"${m.tone ? ` data-tone="${m.tone}"` : ""}>
          <span class="moment-time num">${hhmm(m.ts)}${m.end && m.end - m.ts > 5 * MIN ? `<small>${m.end >= s.now - 1000 ? "지금까지" : `${hhmm(m.end)}까지`}</small>` : ""}</span>
          <span class="moment-body"><b>${esc(m.title)}</b><span>${esc(m.note)}</span></span>
        </button>
      </li>`
    )
    .join("")}</ol>`;
}

function runningList(s) {
  const vt = viewTime(s);
  const list = runningAt(vt).sort((a, b) => a.start - b.start);
  if (!list.length) return `<div class="empty"><strong>이 시각에는 돌고 있는 파이프라인이 없습니다</strong>기록표를 끌어 다른 시각을 보거나, 지금으로 돌아가 보세요.</div>`;
  const shown = list.slice(0, 9);
  return `<ul class="list">${shown
    .map((p) => {
      const st = currentStage(p, vt);
      return `<li class="is-link" data-open="pipeline:${p.id}" tabindex="0">
        ${bullet(p.project)}
        <div class="list-body">
          <div class="list-main clip">${esc(p.title)}</div>
          <div class="list-sub clip"><span class="num">#${p.id}</span> ${esc(p.project)}, ${esc(p.author)}</div>
        </div>
        <div class="run-stage">${stageBar(p, vt)}<span class="list-sub">${esc(st.label)} <span class="num">${Math.round(st.progress * 100)}%</span>, <span class="num">${dur((vt - p.start) / 1000)}</span></span></div>
      </li>`;
    })
    .join("")}</ul>${list.length > shown.length ? `<p class="sec-note" style="margin-top:10px">먼저 시작한 순서로 ${shown.length}개를 보여 줍니다. 모두 ${list.length}개.</p>` : ""}`;
}

// 하루 전 같은 구간과 견준다. 시연 데이터라 고정 비율을 쓴다.
const BEFORE = { done: 0.94, deploys: 0.88, merges: 1.07, commits: 0.96 };

function totals(s) {
  const vt = viewTime(s);
  const a = s.now - s.ui.range * HOUR;
  const sum = summary(a, vt);
  const fig = (label, value, unit, key, extra) => {
    const prev = Math.round(value * BEFORE[key]);
    const diff = value - prev;
    return `<div class="fig">
      <div class="fig-label">${label}</div>
      <div class="fig-value num">${num(value)}<small>${unit}</small></div>
      <div class="fig-note">${extra ? `${extra} ` : ""}${diff === 0 ? "하루 전 같은 구간과 같습니다" : `하루 전 같은 구간보다 <b class="num">${diff > 0 ? "+" : "−"}${Math.abs(diff)}</b>`}</div>
    </div>`;
  };
  return `<div class="figs">
    ${fig("끝난 파이프라인", sum.done, "건", "done", `성공률 <b class="num">${sum.rate.toFixed(1)}%</b>,`)}
    ${fig("운영 배포", sum.deploys, "회", "deploys")}
    ${fig("머지", sum.merges, "건", "merges")}
    ${fig("커밋", sum.commits, "건", "commits")}
  </div>`;
}

export function render(s) {
  const vt = viewTime(s);
  const live = isLive(s);
  const rangeLabel = s.ui.range === 1 ? "지난 1시간" : `지난 ${s.ui.range}시간`;
  return `
  <section class="now" data-live="td-now" aria-label="${live ? "지금" : "되돌아본 시각"}">${nowPanel(s)}</section>

  <div class="score-bar">
    <div>
      <h2 class="sec-title">하루 기록표</h2>
      <p class="sec-note">오른쪽 끝이 지금입니다. 끌면 그 시각으로 되돌아가고, 세로로 읽으면 같은 순간에 일어난 일이 보입니다.</p>
    </div>
    <div class="sec-tools" data-live="td-tools">${tools(s)}</div>
  </div>
  ${scoreHtml()}
  <div class="score-key" aria-label="기록표 읽는 법">
    <span><i class="k k-ok"></i>성공</span><span><i class="k k-live"></i>실행 중</span><span><i class="k k-bad"></i>실패</span><span><i class="k k-cancel"></i>취소</span>
    <span><i class="k k-deploy"></i>배포</span><span><i class="k k-merge"></i>머지</span><span><i class="k k-thr"></i>임계선, 넘은 부분은 빨갛게</span><span><i class="k k-inc"></i>인시던트가 있던 시간</span>
  </div>

  <div data-live="td-sum" style="margin-top:44px">
    ${head(live ? `${rangeLabel} 동안` : `${rangeLabel} 구간의 처음부터 ${hhmm(vt)}까지`, "")}
    ${totals(s)}
  </div>

  <div class="cols cols-2" style="margin-top:52px">
    <section>
      ${head("주목할 구간", "기록에서 이야기가 되는 순간들. 누르면 기록표가 그 시각으로 갑니다.")}
      <div data-live="td-moments">${momentList(s)}</div>
    </section>
    <section>
      <div data-live="td-run-head">${head(live ? "지금 돌고 있는 파이프라인" : `${hhmm(vt)}에 돌고 있던 파이프라인`, "")}</div>
      <div data-live="td-run">${runningList(s)}</div>
    </section>
  </div>`;
}
