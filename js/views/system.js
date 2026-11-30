// 시스템: GitLab을 돌리는 기계들. 러너, 노드, 가용성, 스토리지, 업그레이드, 보안, 감사 로그.

import { esc, tag, num, fix1, agoTs, ago, bullet, legend, size, icon, hhmm } from "../ui.js";
import { runnerTotals } from "../world.js";
import { dataTable } from "../charts.js";
import { INSTANCE, SERVICES, STORAGE_TREND, EXECUTOR_LABEL, AUDIT_LABEL, PEOPLE, MTTR } from "../data.js";
import { head, seg, tableToggle, state as st, gauge, sevTag, approvals, RUNNER_STATUS, NODE_STATUS, SEVERITY, VULN_STATUS, USER_STATUS, INC_STATUS } from "../parts.js";

const ANCHORS = [
  ["runners", "러너"],
  ["nodes", "노드"],
  ["uptime", "가용성"],
  ["storage", "스토리지"],
  ["upgrade", "업그레이드"],
  ["security", "보안"],
  ["audit", "감사 로그"],
];

function contact(sec) {
  if (sec < 60) return `${sec}초 전`;
  if (sec < 3600) return `${Math.round(sec / 60)}분 전`;
  return `${Math.round(sec / 3600)}시간 전`;
}

// 칸 하나가 동시 실행 슬롯 하나. 채워진 칸에서 지금 잡이 돈다.
function runners(s) {
  return `<div class="rgrid">${s.runners
    .map((r) => {
      const rs = RUNNER_STATUS[r.status];
      const off = r.status !== "online";
      const cells = Array.from({ length: r.max }, (_, i) => `<i${!off && i < r.active ? ' class="on"' : ""}></i>`).join("");
      const act =
        r.status === "offline"
          ? `<button class="btn btn-sm" type="button" data-action="runner-restart" data-arg="${r.id}">${icon("retry", 13)}재시작</button>`
          : `<button class="btn btn-sm btn-quiet" type="button" data-action="runner-toggle" data-arg="${r.id}">${r.status === "online" ? "일시 중지" : "다시 켜기"}</button>`;
      return `<div class="rrow"${off ? ' data-off="true"' : ""}>
        <div class="rrow-name">
          <button type="button" class="mono rrow-link" data-open="runner:${r.id}">${esc(r.name)}</button>
          <span>${esc(EXECUTOR_LABEL[r.executor])}, ${esc(r.region)}${r.current ? "" : `, <span class="mono">${esc(r.version)}</span>`}</span>
        </div>
        <div class="slots" role="img" aria-label="${esc(r.name)}: 슬롯 ${r.max}개 중 ${off ? 0 : r.active}개 사용">${cells}</div>
        <div class="rrow-val num">${off ? st(rs.tone, rs.label) : `<b>${r.active}</b>/${r.max}`}${!r.current && !off ? tag("구버전", "warn") : ""}</div>
        <div class="rrow-meta num">${off ? `응답 ${contact(r.contactSec)}` : `대기 ${fix1(r.queueSec)}초`}</div>
        <div class="rrow-act">${act}</div>
      </div>`;
    })
    .join("")}</div>`;
}

function nodes(s) {
  const c = s.cluster;
  return `
  <div class="figs figs-4">
    <div class="fig"><div class="fig-label">CPU</div><div class="fig-value num">${Math.round(c.cpu)}<small>%</small></div><div class="fig-note">네트워크 <span class="num">${num(c.network)}</span> Mbps</div></div>
    <div class="fig"><div class="fig-label">메모리</div><div class="fig-value num">${Math.round(c.mem)}<small>%</small></div><div class="fig-note">Redis 메모리 <span class="num">${Math.round(c.redisMem)}</span>%</div></div>
    <div class="fig"${c.iops >= 80 ? ' data-tone="crit"' : ""}><div class="fig-label">Gitaly NVMe IOPS</div><div class="fig-value num">${Math.round(c.iops)}<small>%</small></div><div class="fig-note">${c.iops >= 80 ? "포화에 가깝습니다" : "여유가 있습니다"}</div></div>
    <div class="fig"><div class="fig-label">PostgreSQL 커넥션 풀</div><div class="fig-value num">${Math.round(c.pgPool)}<small>%</small></div><div class="fig-note">Sidekiq 대기 <span class="num">${c.sidekiq}</span>건</div></div>
  </div>
  <div class="scroll-x" style="margin-top:22px"><table>
    <thead><tr><th>노드</th><th>상태</th><th>CPU</th><th>메모리</th><th>디스크</th></tr></thead>
    <tbody>${c.nodes
      .map((n) => {
        const ns = NODE_STATUS[n.status];
        return `<tr>
          <td><div class="list-main mono">${esc(n.name)}</div><div class="list-sub">${esc(n.role)}</div></td>
          <td>${st(ns.tone, ns.label)}</td>
          <td>${gauge(n.cpu, { label: "CPU" })}</td>
          <td>${gauge(n.mem, { label: "메모리" })}</td>
          <td>${gauge(n.disk, { label: "디스크" })}</td>
        </tr>`;
      })
      .join("")}</tbody></table></div>`;
}

function uptime(s) {
  const DAY = 86400000;
  const today = new Date(s.now);
  today.setHours(0, 0, 0, 0);
  const names = ["정상", "성능 저하", "중단"];
  return `<div class="up">${SERVICES.map(
    (sv) => `<div class="up-row">
      <div class="up-name"><b>${esc(sv.name)}</b><span>${esc(sv.tier)}</span></div>
      <div class="days" role="img" aria-label="${esc(sv.name)} 최근 90일 가용성 ${sv.uptime}%, 성능 저하 ${sv.days.filter((d) => d === 1).length}일">${sv.days
        .map((d, i) => {
          const date = new Date(today.getTime() - (89 - i) * DAY);
          return `<i data-d="${d}" data-tip="${date.getMonth() + 1}월 ${date.getDate()}일\n${names[d]}"></i>`;
        })
        .join("")}</div>
      <div class="up-val num"><b>${sv.uptime.toFixed(2)}%</b><span>${sv.latency}ms</span></div>
    </div>`
  ).join("")}</div>
  <div class="up-axis"><span>90일 전</span><span>오늘</span></div>
  <p class="sec-note" style="margin-top:14px">복구에 걸리는 시간은 여섯 달 사이 ${MTTR[0].mttr}분에서 ${MTTR[MTTR.length - 1].mttr}분으로 줄었습니다.</p>`;
}

function incidents(s) {
  return `<ul class="list">${s.incidents
    .map((i) => {
      const is = INC_STATUS[i.status];
      const mins = Math.round(((i.end ?? s.now) - i.start) / 60000);
      return `<li class="is-link" data-open="incident:${i.id}" tabindex="0">
        ${tag(i.severity, i.severity === "S1" ? "crit" : i.severity === "S2" ? "warn" : "")}
        <div class="list-body">
          <div class="list-main">${esc(i.title)}</div>
          <div class="list-sub">${esc(i.service)}, ${esc(i.owner)}, ${agoTs(i.start, s.now)} 시작, <span class="num">${mins}분</span>${i.end ? " 걸림" : "째"}</div>
        </div>
        ${st(is.tone, is.label)}
      </li>`;
    })
    .join("")}</ul>`;
}

function storage(s) {
  const used = STORAGE_TREND[STORAGE_TREND.length - 1];
  const usedGb = used.repo + used.artifacts + used.registry + used.other;
  const first = STORAGE_TREND[0];
  const firstGb = first.repo + first.artifacts + first.registry + first.other;
  const perMonth = (usedGb - firstGb) / (STORAGE_TREND.length - 1);
  const left = Math.floor((INSTANCE.storageQuotaGb - usedGb) / perMonth);
  const on = s.ui.tables.storage;
  const parts = [
    { label: "저장소", value: used.repo, color: "var(--cat-1)" },
    { label: "CI 아티팩트", value: used.artifacts, color: "var(--cat-2)" },
    { label: "컨테이너", value: used.registry, color: "var(--cat-3)" },
    { label: "패키지·LFS", value: used.other, color: "var(--cat-4)" },
  ];
  return `
    <p class="lede"><b class="num">${num(INSTANCE.storageQuotaGb)} GB</b> 중 <b class="num">${num(usedGb)} GB</b>를 씁니다. 한 달에 <span class="num">${Math.round(perMonth)} GB</span>씩 늘고 있어, 이대로면 <b class="num">${left}개월</b> 뒤에 가득 찹니다.</p>
    <div class="quota" role="img" aria-label="스토리지 ${num(usedGb)} GB 사용, 한도 ${num(INSTANCE.storageQuotaGb)} GB">
      ${parts.map((p) => `<i style="width:${(p.value / INSTANCE.storageQuotaGb) * 100}%;background:${p.color}" data-tip="${esc(p.label)}\n${num(p.value)} GB"></i>`).join("")}
    </div>
    <div class="legend-row" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">${legend(parts.map((p) => ({ label: `${p.label} ${num(p.value)} GB`, color: p.color })))}${tableToggle("storage", on)}</div>
    ${on ? `<div style="margin-top:14px">${dataTable(STORAGE_TREND, [{ key: "label", label: "월" }, { key: "repo", label: "저장소" }, { key: "artifacts", label: "CI 아티팩트" }, { key: "registry", label: "컨테이너" }, { key: "other", label: "패키지·LFS" }])}</div>` : ""}`;
}

function cleanup(s) {
  const left = s.cleanup.filter((c) => !c.cleaned);
  const gb = left.reduce((a, c) => a + c.sizeMb, 0);
  if (!left.length) return `<div class="empty"><strong>정리할 것이 남아 있지 않습니다</strong>보존 기간을 넘긴 아티팩트와 쓰지 않는 태그가 생기면 다시 나타납니다.</div>`;
  return `<ul class="list">${s.cleanup
    .map(
      (c) => `<li${c.cleaned ? ' class="is-done"' : ""}>
        ${bullet(c.project)}
        <div class="list-body"><div class="list-main clip">${esc(c.project)}</div><div class="list-sub">${esc(c.kind)}, ${c.ageDays}일 지남</div></div>
        <span class="num"><b>${size(c.sizeMb)}</b></span>
        ${c.cleaned ? `<span class="dim">정리함</span>` : `<button class="btn btn-sm" type="button" data-action="cleanup" data-arg="${c.id}">정리</button>`}
      </li>`
    )
    .join("")}</ul>
    <div class="list-foot"><span>남은 ${left.length}건을 정리하면 <b class="num">${size(gb)}</b>가 비워집니다.</span><button class="btn" type="button" data-action="cleanup-all">남은 ${left.length}건 모두 정리</button></div>`;
}

// 업그레이드는 실제로 순서가 있는 여정이다. 그래서 번호 대신 경로로 그린다.
function upgrade(s) {
  const steps = s.upgrade;
  const doneOf = (x) => x.checklist.filter((c) => c.done).length;
  const open = steps.find((x) => x.version === s.ui.upgradeOpen) || steps[1];
  const stops = [{ version: INSTANCE.version, kind: "지금", state: "now" }, ...steps.map((x) => ({ version: x.version, kind: x.kind === "목표" ? "목표" : "경유", state: doneOf(x) === x.checklist.length ? "done" : doneOf(x) ? "doing" : "todo", count: `${doneOf(x)}/${x.checklist.length}`, pick: true }))];
  return `
  <div class="path" role="group" aria-label="업그레이드 경로">
    ${stops
      .map((x, i) => {
        const inner = `<span class="path-dot" data-s="${x.state}">${x.state === "done" ? icon("check", 10, 3.600) : ""}</span><span class="path-ver mono">${esc(x.version)}</span><span class="path-kind">${esc(x.kind)}${x.count ? `, 점검 ${x.count}` : ""}</span>`;
        const next = stops[i + 1]?.state === "done" ? ' data-next="done"' : "";
        return x.pick ? `<button type="button" class="path-stop"${next} data-ui="upgradeOpen" data-value="${x.version}" aria-pressed="${open.version === x.version}">${inner}</button>` : `<div class="path-stop"${next}>${inner}</div>`;
      })
      .join("")}
  </div>
  <div class="path-detail">
    <div>
      <h3 class="path-title"><span class="mono">${esc(open.version)}</span>${tag(open.kind === "목표" ? "목표 버전" : "필수 경유")}</h3>
      <p class="prose">${esc(open.notes)}</p>
      <ul class="dash-list">${open.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
    </div>
    <ul class="checks">${open.checklist.map((c) => `<li><button type="button" class="check" data-action="check" data-arg="${c.id}" role="checkbox" aria-checked="${c.done}"><span class="check-box">${c.done ? icon("check", 12, 3.400) : ""}</span><span>${esc(c.label)}</span></button></li>`).join("")}</ul>
  </div>
  <p class="sec-note" style="margin-top:14px">다음 점검 시간은 ${esc(INSTANCE.maintenance)}입니다. 경유 버전을 건너뛰면 배치 마이그레이션이 깨질 수 있습니다.</p>`;
}

function vulns(s) {
  const rows = [...s.vulns].sort((a, b) => (a.status === "resolved") - (b.status === "resolved") || SEVERITY[a.severity].rank - SEVERITY[b.severity].rank || a.days - b.days);
  return `<div class="scroll-x"><table>
    <thead><tr><th>심각도</th><th>취약점</th><th>프로젝트</th><th>스캐너</th><th class="r">발견</th><th>상태</th><th><span class="sr-only">동작</span></th></tr></thead>
    <tbody>${rows
      .map((v) => {
        const vs = VULN_STATUS[v.status];
        const act = v.status === "open" ? `<button class="btn btn-sm" type="button" data-action="vuln-review" data-arg="${v.id}">검토 시작</button>` : v.status === "in-review" ? `<button class="btn btn-sm" type="button" data-action="vuln-resolve" data-arg="${v.id}">조치 완료</button>` : "";
        return `<tr class="is-link${v.status === "resolved" ? " is-done" : ""}" data-open="vuln:${v.id}" tabindex="0">
          <td>${sevTag(v.severity)}</td>
          <td class="td-wide"><div class="list-main clip">${esc(v.title)}</div><div class="list-sub clip"><span class="mono">${esc(v.cve)}</span> <span class="mono">${esc(v.pkg)}</span></div></td>
          <td class="nowrap">${bullet(v.project, true)} ${esc(v.project)}</td>
          <td>${esc(v.scanner)}</td>
          <td class="r num dim nowrap">${ago(v.days * 1440)}</td>
          <td>${st(vs.tone, vs.label)}</td>
          <td class="r">${act}</td>
        </tr>`;
      })
      .join("")}</tbody></table></div>`;
}

function accounts(s) {
  const rows = [...s.users].sort((a, b) => a.twoFactor - b.twoFactor || (a.status === "active") - (b.status === "active"));
  return `<div class="scroll-x"><table>
    <thead><tr><th>계정</th><th>역할</th><th>상태</th><th>2단계 인증</th><th class="r">최근 접속</th><th><span class="sr-only">동작</span></th></tr></thead>
    <tbody>${rows
      .map((u) => {
        const us = USER_STATUS[u.status];
        const act = !u.twoFactor && u.status !== "blocked" ? `<button class="btn btn-sm" type="button" data-action="user-2fa" data-arg="${esc(u.name)}"${u.reminded ? " disabled" : ""}>${u.reminded ? "안내 보냄" : "안내 보내기"}</button>` : "";
        return `<tr>
          <td><div class="list-main">${esc(u.name)}</div><div class="list-sub">${esc(u.dept || PEOPLE[u.name]?.dept || "")}</div></td>
          <td>${esc(u.role)}</td>
          <td>${st(us.tone, us.label)}</td>
          <td>${u.twoFactor ? st("", "켜짐") : st("warn", "꺼짐")}</td>
          <td class="r num dim nowrap">${u.lastActiveDays === 0 ? "오늘" : `${u.lastActiveDays}일 전`}</td>
          <td class="r">${act}</td>
        </tr>`;
      })
      .join("")}</tbody></table></div>`;
}

function requests(s) {
  const rows = [...s.access].sort((a, b) => (a.status !== "pending") - (b.status !== "pending") || b.ts - a.ts);
  return `<ul class="list">${rows
    .map((a) => {
      const need = a.twoPerson ? 2 : 1;
      const word = a.status === "approved" ? "승인됨" : a.status === "rejected" ? "반려됨" : a.status === "waiting" ? "두 번째 승인 대기" : "";
      const tools = a.status === "pending" ? `<div class="btn-row"><button class="btn btn-sm btn-primary" type="button" data-action="access-approve" data-arg="${a.id}">승인</button><button class="btn btn-sm" type="button" data-action="access-reject" data-arg="${a.id}">반려</button></div>` : `<span class="dim">${word}</span>`;
      return `<li class="is-top${a.status === "pending" ? "" : " is-done"}">
        <div class="list-body">
          <div class="list-main">${esc(a.requester)} <span class="dim" style="font-weight:400">${esc(a.from)} → ${esc(a.to)}</span></div>
          <div class="list-sub">${bullet(a.target, true)} ${esc(a.target)}, ${agoTs(a.ts, s.now)}${a.expiresDays ? `, ${a.expiresDays}일 동안` : ""}</div>
          <p class="list-note">${esc(a.reason)}</p>
          <div class="list-sub" style="display:flex;gap:8px;align-items:center">${approvals(Math.min(a.approvals, need), need)}${a.twoPerson ? "<span>두 사람이 승인해야 합니다</span>" : ""}</div>
        </div>
        ${tools}
      </li>`;
    })
    .join("")}</ul>`;
}

function audit(s) {
  const f = s.ui.auditCat;
  const rows = s.audit.filter((a) => f === "all" || a.category === f).slice(0, 30);
  if (!rows.length) return `<div class="empty"><strong>이 분류에는 기록이 없습니다</strong>다른 분류를 골라 보세요.</div>`;
  return `<div class="scroll-x"><table>
    <thead><tr><th>시각</th><th>누가</th><th>분류</th><th>무엇을</th><th>대상</th><th>IP</th><th>결과</th></tr></thead>
    <tbody>${rows
      .map(
        (a) => `<tr${a.mine ? ' class="is-mine"' : ""}>
          <td class="num nowrap">${hhmm(a.ts)} <span class="dim">${agoTs(a.ts, s.now)}</span></td>
          <td class="nowrap"><b>${esc(a.actor)}</b> <span class="dim">${esc(a.role)}</span></td>
          <td>${tag(AUDIT_LABEL[a.category] || a.category)}</td>
          <td><b>${esc(a.action)}</b></td>
          <td class="dim">${esc(a.target)}</td>
          <td class="mono dim">${esc(a.ip)}</td>
          <td>${a.ok ? st("", "허용") : st("crit", "거부")}</td>
        </tr>`
      )
      .join("")}</tbody></table></div>
    <p class="sec-note" style="margin-top:12px">이 대시보드에서 누른 동작도 '나'의 이름으로 여기에 남습니다.</p>`;
}

export function render(s) {
  const t = runnerTotals(s);
  const healthy = s.cluster.nodes.filter((n) => n.status === "healthy").length;
  return `
  <div class="page-head">
    <div data-live="sy-head">
      <h1 class="page-title">시스템</h1>
      <p class="page-sub">러너 <span class="num">${s.runners.length}</span>대 중 <span class="num">${t.online}</span>대가 온라인이고 슬롯 <span class="num">${t.max}</span>개 중 <span class="num">${t.active}</span>개를 씁니다. 코어 노드는 <span class="num">${s.cluster.nodes.length}</span>개 중 <span class="num">${healthy}</span>개가 정상입니다.</p>
    </div>
  </div>
  <nav class="anchors" aria-label="이 화면 안에서 이동">${ANCHORS.map(([id, label]) => `<a href="#sec-${id}" data-anchor="sec-${id}">${label}</a>`).join("")}</nav>

  <section id="sec-runners">
    ${head("러너", "칸 하나가 동시 실행 슬롯 하나입니다. 채워진 칸에서 지금 잡이 돌고 있습니다.")}
    <div data-live="sy-runners">${runners(s)}</div>
  </section>

  <section id="sec-nodes" class="sec-gap">
    ${head("노드", "")}
    <div data-live="sy-nodes">${nodes(s)}</div>
  </section>

  <div class="cols cols-2 sec-gap" id="sec-uptime">
    <section>
      ${head("서비스 가용성", "최근 90일, 하루 한 칸. 문제가 있던 날만 색이 있습니다.")}
      ${uptime(s)}
    </section>
    <section>
      ${head("인시던트", "")}
      <div data-live="sy-inc">${incidents(s)}</div>
    </section>
  </div>

  <div class="cols cols-2 sec-gap" id="sec-storage">
    <section>
      ${head("스토리지", "")}
      <div data-live="sy-storage">${storage(s)}</div>
    </section>
    <section>
      ${head("정리할 수 있는 것", "보존 기간을 넘겼거나 쓰이지 않는 데이터")}
      <div data-live="sy-clean">${cleanup(s)}</div>
    </section>
  </div>

  <section id="sec-upgrade" class="sec-gap">
    ${head("업그레이드 경로", `${INSTANCE.version}에서 ${INSTANCE.targetVersion}까지`)}
    <div data-live="sy-up">${upgrade(s)}</div>
  </section>

  <section id="sec-security" class="sec-gap">
    ${head("취약점", "치명적과 높음 등급은 할 일에도 올라갑니다")}
    <div data-live="sy-vulns">${vulns(s)}</div>
  </section>

  <div class="cols cols-2 sec-gap">
    <section>
      ${head("권한 요청", "")}
      <div data-live="sy-req">${requests(s)}</div>
    </section>
    <section>
      ${head("계정", "2단계 인증을 켜지 않은 계정부터")}
      <div data-live="sy-acc">${accounts(s)}</div>
    </section>
  </div>

  <section id="sec-audit" class="sec-gap">
    <div class="sec-head"><div><h2 class="sec-title">감사 로그</h2></div><div class="sec-tools" data-live="sy-audit-f">${seg("auditCat", s.ui.auditCat, [{ value: "all", label: "전체" }, ...Object.entries(AUDIT_LABEL).map(([value, label]) => ({ value, label }))], "분류")}</div></div>
    <div data-live="sy-audit">${audit(s)}</div>
  </section>`;
}
