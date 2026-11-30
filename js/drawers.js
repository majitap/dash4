// 한 건을 자세히 본다. 서랍과 "할 일"의 오른쪽 칸이 같은 내용을 쓴다.

import { esc, tag, dur, agoTs, ago, bullet, who, size, segbar, legend, hhmm, num, icon } from "./ui.js";
import { getPipeline, pipelineLog, statusAt, failedJob, DAY } from "./world.js";
import { STORAGE_KINDS, STAGES, EXECUTOR_LABEL, PEOPLE } from "./data.js";
import { TRIGGER, MR_STATUS, INC_STATUS, VULN_STATUS, RUNNER_STATUS, USER_STATUS, state as st, pipeState, stageList, approvals, diffStat, sevTag, gauge } from "./parts.js";

const fact = (k, v) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
const mono = (t) => `<span class="mono">${esc(t)}</span>`;
const btn = (label, action, arg, kind = "", ico = "", off = false) => `<button class="btn${kind ? ` btn-${kind}` : ""}" type="button" data-action="${action}" data-arg="${esc(arg)}"${off ? " disabled" : ""}>${ico ? icon(ico, 15) : ""}${esc(label)}</button>`;

function pipeline(s, id) {
  const p = getPipeline(id);
  if (!p) return null;
  const now = s.now;
  const status = statusAt(p, now);
  const log = pipelineLog(p, now);
  let actions = "";
  if (status === "failed" && !p.retried) actions = btn("실패한 잡부터 재시도", "retry", p.id, "primary", "retry") + (p.dismissed ? "" : btn("재시도 없이 확인함", "dismiss", p.id));
  else if (status === "running" || status === "waiting") actions = btn("파이프라인 취소", "cancel", p.id);
  const note =
    status === "failed"
      ? `<p class="prose"><b>${esc(STAGES[p.failStage].label)}</b> 단계의 ${mono(failedJob(p))} 잡에서 멈췄습니다.${p.retried ? " 이미 재시도했습니다." : " 로그에서 원인을 확인한 뒤 재시도할 수 있습니다."}</p>`
      : p.retryOf
        ? `<p class="prose">#${p.retryOf}의 재시도입니다.</p>`
        : "";
  return {
    kicker: `${pipeState(p, now)}<span class="num">#${p.id}</span>${bullet(p.project, true)}<span>${esc(p.project)}</span>${tag(TRIGGER[p.trigger] || p.trigger)}`,
    title: esc(p.title),
    body: `
      ${note}
      <dl class="facts">
        ${fact("브랜치", mono(p.ref))}
        ${fact("커밋", mono(p.sha))}
        ${fact("작성자", who(p.author, true))}
        ${fact("러너", mono(p.runner))}
        ${fact("시작", `${hhmm(p.start)} (${agoTs(p.start, now)})`)}
        ${fact(status === "running" ? "경과" : "소요", `<span class="num">${dur((Math.min(p.end, now) - p.start) / 1000)}</span>`)}
      </dl>
      <h3>단계</h3>
      ${stageList(p, now)}
      <h3>잡 로그</h3>
      <div class="log" tabindex="0" aria-label="잡 로그">${log.map((l) => `<div${l.cls ? ` class="${l.cls}"` : ""}><span class="t">${esc(l.t)}</span> ${esc(l.text)}</div>`).join("")}</div>`,
    actions,
  };
}

function mr(s, iid) {
  const m = s.mrs.find((x) => x.iid === Number(iid));
  if (!m) return null;
  const ms = MR_STATUS[m.status];
  let actions = "";
  if (m.status === "approved") actions = btn("머지", "mr-merge", m.iid, "primary", "merge");
  else if (m.status === "open") actions = (m.approvals < m.required ? btn("승인", "mr-approve", m.iid, "primary", "check") : "") + btn(m.nudged ? "리뷰 요청함" : `${m.reviewer} 님에게 리뷰 요청`, "mr-nudge", m.iid, "", "", m.nudged);
  else if (m.status === "draft") actions = btn(m.nudged ? "리뷰 요청함" : "미리 리뷰 요청", "mr-nudge", m.iid, "", "", m.nudged);
  return {
    kicker: `${st(ms.tone, ms.label)}<span class="num">!${m.iid}</span>${bullet(m.project, true)}<span>${esc(m.project)}</span>`,
    title: esc(m.title),
    body: `
      <p class="prose">${esc(m.summary)}</p>
      <dl class="facts">
        ${fact("작성자", who(m.author, true))}
        ${fact("리뷰어", who(m.reviewer, true))}
        ${fact("브랜치", `${mono(m.source)} → ${mono(m.target)}`)}
        ${fact("변경", diffStat(m.added, m.removed))}
        ${fact("승인", approvals(m.approvals, m.required))}
        ${fact("파이프라인", st(m.pipeline === "failed" ? "crit" : m.pipeline === "running" ? "live" : "", m.pipeline === "failed" ? "실패" : m.pipeline === "running" ? "실행 중" : "성공"))}
        ${fact("열린 지", `<span class="num">${m.ageHours}시간</span>`)}
        ${fact("댓글", `<span class="num">${m.comments}개</span>`)}
      </dl>
      <div class="tags">${m.labels.map((l) => tag(l)).join("")}</div>
      ${m.pipeline === "failed" ? `<p class="prose">파이프라인이 실패한 상태입니다. 통과하기 전에는 머지할 수 없습니다.</p>` : ""}`,
    actions,
  };
}

function incident(s, id) {
  const i = s.incidents.find((x) => x.id === id);
  if (!i) return null;
  const is = INC_STATUS[i.status];
  const mins = Math.round(((i.end ?? s.now) - i.start) / 60000);
  let actions = "";
  if (i.status === "investigating") actions = btn("완화로 전환", "incident-status", `${i.id}|mitigated`, "primary") + btn("복구 완료로 전환", "incident-status", `${i.id}|resolved`);
  else if (i.status === "mitigated") actions = btn("복구 완료로 전환", "incident-status", `${i.id}|resolved`, "primary") + btn("다시 조사 중으로", "incident-status", `${i.id}|investigating`);
  return {
    kicker: `${tag(i.severity, i.severity === "S1" ? "crit" : i.severity === "S2" ? "warn" : "")}${st(is.tone, is.label)}<span class="num">${esc(i.id)}</span>`,
    title: esc(i.title),
    body: `
      <p class="prose"><b>영향.</b> ${esc(i.impact)}</p>
      <p class="prose">${esc(i.summary)}</p>
      <dl class="facts">
        ${fact("서비스", esc(i.service))}
        ${fact("담당", `${who(i.owner)} <span class="dim">${esc(i.ownerRole)}</span>`)}
        ${fact("시작", `${hhmm(i.start)} (${agoTs(i.start, s.now)})`)}
        ${fact(i.end ? "지속 시간" : "지금까지", `<span class="num">${mins}분</span>`)}
      </dl>
      <p><button class="btn btn-quiet btn-sm" type="button" data-goto="${i.start}" data-close>${icon("clock", 14)}기록표에서 이 시각 보기</button></p>
      <h3>대응 기록</h3>
      <ol class="timeline">${i.timeline.map((t) => `<li><time>${hhmm(t.ts)}</time> <b>${esc(t.actor)}</b><p>${esc(t.message)}</p></li>`).join("")}</ol>`,
    actions,
  };
}

function project(s, id) {
  const p = s.projects.find((x) => x.id === Number(id));
  if (!p) return null;
  const parts = STORAGE_KINDS.map((k) => ({ label: k.label, value: p.storage[k.key], color: k.color }));
  const total = parts.reduce((a, x) => a + x.value, 0);
  const runs = s.pipelines.filter((x) => x.project === p.path && x.start <= s.now).slice(-5).reverse();
  const v = p.vulns;
  return {
    kicker: `${bullet(p.path, true)}<span>${esc(p.path)}</span>${tag(p.visibility)}${tag(p.lang)}`,
    title: esc(p.name),
    body: `
      <p class="prose">${esc(p.desc)}</p>
      <dl class="facts">
        ${fact("30일 커밋", `<span class="num">${num(p.commits30d)}건</span>`)}
        ${fact("파이프라인 성공률", `<span class="num">${p.success30d}%</span>`)}
        ${fact("평균 소요", `<span class="num">${p.avgMin}분</span>`)}
        ${fact("열린 MR", `<span class="num">${p.openMRs}건</span>`)}
        ${fact("열린 이슈", `<span class="num">${p.openIssues}건</span>`)}
        ${fact("메인테이너", p.maintainers.map((m) => esc(m)).join(", "))}
      </dl>
      <h3>스토리지 ${esc(size(total))}</h3>
      ${segbar(parts, { tall: true, fmt: size })}
      <div class="legend-row">${legend(parts.filter((x) => x.value > 0).map((x) => ({ label: `${x.label} ${size(x.value)}`, color: x.color })))}</div>
      <h3>취약점</h3>
      <div class="tags">${tag(`치명적 ${v.critical}`, v.critical ? "crit" : "")}${tag(`높음 ${v.high}`, v.high ? "warn" : "")}${tag(`보통 ${v.medium}`)}${tag(`낮음 ${v.low}`)}</div>
      <h3>최근 파이프라인</h3>
      ${runs.length ? `<ul class="list">${runs.map((r) => `<li class="is-link" data-open="pipeline:${r.id}" tabindex="0">${pipeState(r, s.now)}<div class="list-body"><div class="list-main clip">${esc(r.title)}</div><div class="list-sub"><span class="num">#${r.id}</span>, ${esc(r.author)}, ${agoTs(r.start, s.now)}</div></div></li>`).join("")}</ul>` : `<p class="prose">지난 24시간 동안 실행된 파이프라인이 없습니다.</p>`}`,
    actions: "",
  };
}

function vuln(s, id) {
  const v = s.vulns.find((x) => x.id === id);
  if (!v) return null;
  const vs = VULN_STATUS[v.status];
  let actions = "";
  if (v.status === "open") actions = btn("검토 시작", "vuln-review", v.id, "primary") + btn("조치 완료로 표시", "vuln-resolve", v.id);
  else if (v.status === "in-review") actions = btn("조치 완료로 표시", "vuln-resolve", v.id, "primary");
  return {
    kicker: `${sevTag(v.severity)}${st(vs.tone, vs.label)}<span class="mono">${esc(v.cve)}</span>`,
    title: esc(v.title),
    body: `
      <dl class="facts">
        ${fact("프로젝트", `${bullet(v.project, true)} ${esc(v.project)}`)}
        ${fact("위치", mono(v.pkg))}
        ${fact("스캐너", esc(v.scanner))}
        ${fact("발견", ago(v.days * 1440))}
      </dl>
      <p class="prose">${
        v.status === "resolved"
          ? "조치가 끝난 항목입니다. 다음 스캔에서 다시 탐지되면 미조치로 돌아옵니다."
          : v.severity === "critical"
            ? "치명적 등급은 정책 게이트가 배포를 막습니다. 패치 버전으로 올린 뒤 파이프라인을 다시 돌려 주세요."
            : "담당 메인테이너에게 검토를 맡기고, 패치 또는 예외 승인 중 하나로 정리해 주세요."
      }</p>`,
    actions,
  };
}

function access(s, id) {
  const a = s.access.find((x) => x.id === id);
  if (!a) return null;
  const need = a.twoPerson ? 2 : 1;
  const word = a.status === "approved" ? "승인됨" : a.status === "rejected" ? "반려됨" : a.status === "waiting" ? "두 번째 승인 대기" : "결재 대기";
  const actions = a.status === "pending" ? btn("승인", "access-approve", a.id, "primary", "check") + btn("반려", "access-reject", a.id) : "";
  return {
    kicker: `${st(a.status === "pending" ? "warn" : "", word)}<span class="num">${esc(a.id)}</span>`,
    title: `${esc(a.requester)} 님이 ${esc(a.to)} 권한을 요청했습니다`,
    body: `
      <p class="prose">${esc(a.reason)}</p>
      <dl class="facts">
        ${fact("대상", `${bullet(a.target, true)} ${esc(a.target)}`)}
        ${fact("권한", `${esc(a.from)} → <b>${esc(a.to)}</b>`)}
        ${fact("요청", agoTs(a.ts, s.now))}
        ${fact("기간", a.expiresDays ? `${a.expiresDays}일 동안` : "기한 없음")}
        ${fact("승인", approvals(Math.min(a.approvals, need), need))}
      </dl>
      ${a.twoPerson ? `<p class="prose">Maintainer 이상은 Owner 두 사람이 승인해야 부여됩니다.${a.approvals === 1 && a.status === "pending" ? " 이미 한 사람이 승인했으니, 지금 승인하면 바로 부여됩니다." : ""}</p>` : ""}`,
    actions,
  };
}

function runner(s, id) {
  const r = s.runners.find((x) => x.id === id);
  if (!r) return null;
  const rs = RUNNER_STATUS[r.status];
  const hours = Math.round(r.contactSec / 3600);
  const actions = r.status === "offline" ? btn("재시작", "runner-restart", r.id, "primary", "retry") : btn(r.status === "online" ? "일시 중지" : "다시 켜기", "runner-toggle", r.id);
  return {
    kicker: `${st(rs.tone, rs.label)}<span>${esc(EXECUTOR_LABEL[r.executor])}</span>`,
    title: `<span class="mono">${esc(r.name)}</span>`,
    body: `
      ${r.status === "offline" ? `<p class="prose">마지막 응답이 ${hours}시간 전입니다. 이 러너의 태그(${esc(r.tags.join(", "))})를 요구하는 잡은 다른 러너가 없으면 대기 상태로 남습니다.</p>` : ""}
      <dl class="facts">
        ${fact("위치", esc(r.region))}
        ${fact("버전", `${mono(r.version)} ${r.current ? "" : tag("구버전", "warn")}`)}
        ${fact("슬롯", `<span class="num">${r.active}/${r.max}</span>`)}
        ${fact("최근 7일 잡", `<span class="num">${num(r.jobs7d.reduce((a, b) => a + b, 0))}건</span>`)}
      </dl>
      ${r.status !== "offline" ? `<dl class="facts">${fact("CPU", gauge(r.cpu, { label: "CPU" }))}${fact("메모리", gauge(r.mem, { label: "메모리" }))}</dl>` : ""}`,
    actions,
  };
}

function user(s, name) {
  const u = s.users.find((x) => x.name === name);
  if (!u) return null;
  const us = USER_STATUS[u.status];
  return {
    kicker: `${st(us.tone, us.label)}<span>${esc(u.role)}</span>`,
    title: `${esc(u.name)} 님의 계정`,
    body: `
      <p class="prose">2단계 인증이 꺼져 있습니다. 비밀번호만으로 로그인할 수 있는 상태라, 안내를 보내고 7일 안에 켜지 않으면 계정을 잠그는 것이 정책입니다.</p>
      <dl class="facts">
        ${fact("소속", esc(u.dept || PEOPLE[u.name]?.dept || ""))}
        ${fact("가입", esc(u.joined))}
        ${fact("최근 접속", u.lastActiveDays === 0 ? "오늘" : `${u.lastActiveDays}일 전`)}
        ${fact("참여 프로젝트", `<span class="num">${u.projects}개</span>`)}
      </dl>`,
    actions: btn(u.reminded ? "안내 보냄" : "2단계 인증 안내 보내기", "user-2fa", u.name, "primary", "", u.reminded),
  };
}

const TYPES = { pipeline, mr, incident, project, vuln, access, runner, user };

export function detail(s, type, id) {
  const fn = TYPES[type];
  return fn ? fn(s, id) : null;
}

export function renderDrawer(s, d) {
  const m = detail(s, d.type, d.id);
  if (!m) return null;
  return {
    body: `<div class="kicker">${m.kicker}</div><h2 class="drawer-title" id="drawer-title">${m.title}</h2>${m.body}`,
    foot: m.actions,
  };
}

export { DAY };
