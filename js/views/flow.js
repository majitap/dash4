// 흐름: 변경 하나가 운영에 닿기까지 시간이 어디에 쓰이는가.

import { esc, tag, legend, icon } from "../ui.js";
import { spark, dataTable } from "../charts.js";
import { STREAM, TEAM_STREAM, AGING, DORA, THROUGHPUT, FAILURE_BY_STAGE } from "../data.js";
import { head, tableToggle, approvals, diffStat } from "../parts.js";

const fmtH = (h) => (h >= 10 ? Math.round(h) : h.toFixed(1));

// 일하는 시간은 진하게, 기다리는 시간은 옅게. 가장 긴 기다림에만 표식을 단다.
function stream() {
  const total = STREAM.reduce((a, s) => a + s.hours, 0);
  const wait = STREAM.filter((s) => s.kind === "wait").reduce((a, s) => a + s.hours, 0);
  const worst = STREAM.filter((s) => s.kind === "wait").sort((a, b) => b.hours - a.hours)[0];
  return `
  <div class="stream-lede">
    <p class="lede">변경 하나가 운영에 닿기까지 <b class="num">${total.toFixed(1)}시간</b>. 그중 <b class="num">${wait.toFixed(1)}시간</b>은 누군가를 기다린 시간입니다.</p>
  </div>
  <div class="stream" role="img" aria-label="${esc(STREAM.map((s) => `${s.label} ${s.hours}시간`).join(", "))}">
    ${STREAM.map(
      (s) => `<div class="stream-seg" data-kind="${s.kind}"${s === worst ? ' data-worst="true"' : ""} style="flex:${s.hours} 1 0">
        <div class="stream-top"><b>${esc(s.label)}</b>${s === worst ? `<span class="stream-flag">${icon("bang", 10, 3.400)}가장 긴 기다림</span>` : ""}</div>
        <div class="stream-bar"></div>
        <div class="stream-bot"><span class="num">${fmtH(s.hours)}시간</span><span>${esc(s.note)}</span></div>
      </div>`
    ).join("")}
  </div>
  <div class="legend-row">${legend([{ label: "일하는 시간", color: "var(--ink)" }, { label: "기다리는 시간", color: "var(--seq-1)" }])}</div>`;
}

function teams() {
  const rows = TEAM_STREAM.map((t) => ({ ...t, total: t.hours.reduce((a, b) => a + b, 0), wait: t.hours[1] + t.hours[4] })).sort((a, b) => a.total - b.total);
  const max = Math.max(...rows.map((r) => r.total));
  return `<div class="tstream">
    ${rows
      .map(
        (r) => `<div class="tstream-row">
          <div class="tstream-name">${esc(r.team)}</div>
          <div class="tstream-bar" role="img" aria-label="${esc(r.team)}: ${STREAM.map((s, i) => `${s.label} ${r.hours[i]}시간`).join(", ")}">
            <div style="width:${(r.total / max) * 100}%">${r.hours.map((h, i) => `<i data-kind="${STREAM[i].kind}" style="flex:${h} 1 0" data-tip="${esc(STREAM[i].label)}\n${h}시간"></i>`).join("")}</div>
          </div>
          <div class="tstream-val num"><b>${r.total.toFixed(1)}</b>시간<span>기다림 ${Math.round((r.wait / r.total) * 100)}%</span></div>
        </div>`
      )
      .join("")}
  </div>
  <p class="sec-note" style="margin-top:14px">막대 길이는 같은 눈금입니다. 데이터·ML팀은 리뷰 대기가 다른 팀의 두세 배입니다. 리뷰어가 한 사람에게 몰려 있습니다.</p>`;
}

function dora() {
  return `<div class="figs figs-dora">${DORA.map(
    (d) => `<div class="fig">
      <div class="fig-label">${esc(d.label)}</div>
      <div class="fig-value num">${esc(d.value)}<small>${esc(d.unit)}</small></div>
      <div class="fig-spark">${spark(d.series, { w: 132, h: 34, label: `${d.label} 최근 12주 추이` })}</div>
      <div class="fig-note">4주 전보다 <b class="num">${esc(d.delta.replace("-", "−"))}</b> ${tag(d.grade)}</div>
    </div>`
  ).join("")}</div>`;
}

function aging(s) {
  const max = Math.max(...AGING.map((a) => a.count));
  const total = AGING.reduce((a, b) => a + b.count, 0);
  const old = s.mrs.filter((m) => m.status === "open" || m.status === "draft").sort((a, b) => b.ageHours - a.ageHours).slice(0, 4);
  return `
  <ul class="hbars">${AGING.map(
    (a, i) => `<li${i === AGING.length - 1 ? ' data-tone="crit"' : i === AGING.length - 2 ? ' data-tone="warn"' : ""}><span class="hbar-label">${esc(a.label)}</span><span class="hbar-track"><i style="width:${(a.count / max) * 100}%"></i></span><span class="hbar-val num">${a.count}건 <span>${Math.round((a.count / total) * 100)}%</span></span></li>`
  ).join("")}</ul>
  <h3 class="sub-title">가장 오래 열려 있는 MR</h3>
  <ul class="list">${old
    .map(
      (m) => `<li class="is-link" data-open="mr:${m.iid}" tabindex="0">
        <div class="list-body">
          <div class="list-main clip">${esc(m.title)}</div>
          <div class="list-sub clip"><span class="num">!${m.iid}</span> ${esc(m.project)}, 리뷰어 ${esc(m.reviewer)}</div>
        </div>
        ${approvals(m.approvals, m.required)}
        <span class="num age"${m.ageHours >= 72 ? ' data-tone="crit"' : m.ageHours >= 48 ? ' data-tone="warn"' : ""}>${m.ageHours}시간</span>
      </li>`
    )
    .join("")}</ul>`;
}

function failBars() {
  const max = Math.max(...FAILURE_BY_STAGE.map((f) => f.count));
  const total = FAILURE_BY_STAGE.reduce((a, f) => a + f.count, 0);
  return `<ul class="hbars">${FAILURE_BY_STAGE.map(
    (f, i) => `<li${i === 0 ? ' data-tone="crit"' : ""}><span class="hbar-label">${esc(f.stage)}</span><span class="hbar-track"><i style="width:${(f.count / max) * 100}%"></i></span><span class="hbar-val num">${f.count}건 <span>${Math.round((f.count / total) * 100)}%</span></span></li>`
  ).join("")}</ul>
  <p class="sec-note" style="margin-top:14px">실패 열 건 중 네 건이 통합 테스트에서 납니다. 대부분 테스트용 DB와 Redis를 기다리다 시간이 초과됩니다.</p>`;
}

export function render(s) {
  const tp = s.ui.tables.throughput;
  const last = THROUGHPUT[THROUGHPUT.length - 1];
  return `
  <div class="page-head">
    <div>
      <h1 class="page-title">흐름</h1>
      <p class="page-sub">커밋이 리뷰와 검증을 지나 운영에 닿기까지. 최근 30일의 중앙값입니다.</p>
    </div>
  </div>

  <section>${stream()}</section>

  <section style="margin-top:56px">
    ${head("팀마다 어디서 시간이 가는가", "같은 다섯 단계를 팀별로. 위에서부터 빠른 순서")}
    ${teams()}
  </section>

  <section style="margin-top:56px">
    ${head("배포의 네 가지 지표", "DORA, 최근 12주")}
    ${dora()}
  </section>

  <div class="cols cols-2" style="margin-top:56px">
    <section>
      <div data-live="fl-tp-head">${head("주마다 열리고 머지된 MR", `지난주 ${last.opened}건이 열리고 ${last.merged}건이 머지됐습니다`, tableToggle("throughput", tp))}</div>
      <div data-live="fl-tp">${tp
        ? dataTable(THROUGHPUT, [{ key: "label", label: "주" }, { key: "opened", label: "열림" }, { key: "merged", label: "머지됨" }, { key: "lead", label: "리드타임(시간)" }])
        : `<div class="chart" data-chart="throughput"></div><div class="legend-row">${legend([{ label: "열림", color: "var(--seq-1)" }, { label: "머지됨", color: "var(--ink)" }])}</div>`}</div>
    </section>
    <section>
      ${head("열려 있는 MR이 묵은 정도", "지금 열려 있는 44건")}
      <div data-live="fl-aging">${aging(s)}</div>
    </section>
  </div>

  <div class="cols cols-2" style="margin-top:56px">
    <section>
      ${head("실패가 나는 단계", "최근 30일, 실패 93건")}
      ${failBars()}
    </section>
    <section>
      ${head("커밋이 몰리는 시간", "최근 4주, 요일과 시간대별. 진할수록 많습니다")}
      <div class="chart" data-chart="hourly"></div>
      <p class="sec-note" style="margin-top:12px">평일 15시와 16시에 가장 많이 올라옵니다. 이 시간대에 러너 대기가 길어집니다.</p>
    </section>
  </div>`;
}

export { diffStat };
