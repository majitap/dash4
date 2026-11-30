// 여러 화면이 함께 쓰는 조각

import { esc, dur, icon, tag } from "./ui.js";
import { stagesAt, statusAt } from "./world.js";

export const TRIGGER = { push: "푸시", merge_request: "MR", schedule: "예약", manual: "수동" };

export const STATUS_WORD = { success: "성공", failed: "실패", running: "실행 중", waiting: "대기", pending: "대기", canceled: "취소", skipped: "건너뜀" };

export const MR_STATUS = {
  open: { label: "리뷰 대기", tone: "" },
  approved: { label: "머지 가능", tone: "live" },
  merged: { label: "머지됨", tone: "" },
  draft: { label: "초안", tone: "" },
};

export const INC_STATUS = {
  investigating: { label: "조사 중", tone: "crit" },
  mitigated: { label: "완화", tone: "warn" },
  resolved: { label: "복구 완료", tone: "" },
};

export const SEVERITY = {
  critical: { label: "치명적", tone: "crit", rank: 0 },
  high: { label: "높음", tone: "warn", rank: 1 },
  medium: { label: "보통", tone: "", rank: 2 },
  low: { label: "낮음", tone: "", rank: 3 },
};

export const VULN_STATUS = {
  open: { label: "미조치", tone: "crit" },
  "in-review": { label: "검토 중", tone: "live" },
  resolved: { label: "조치 완료", tone: "" },
};

export const USER_STATUS = {
  active: { label: "활성", tone: "" },
  new: { label: "신규", tone: "" },
  leaving: { label: "퇴사 예정", tone: "warn" },
  blocked: { label: "차단", tone: "crit" },
  pending: { label: "승인 대기", tone: "warn" },
};

export const RUNNER_STATUS = {
  online: { label: "온라인", tone: "" },
  paused: { label: "일시 중지", tone: "warn" },
  offline: { label: "응답 없음", tone: "crit" },
};

export const NODE_STATUS = {
  healthy: { label: "정상", tone: "" },
  degraded: { label: "주의", tone: "warn" },
  critical: { label: "과부하", tone: "crit" },
};

// 상태 한 마디. 정상은 색 없이 글자만, 문제와 "지금 진행 중"만 표식을 단다.
export function state(tone, label) {
  const ico = tone === "crit" ? icon("x", 10, 3.400) : tone === "warn" ? icon("bang", 10, 3.400) : "";
  return `<span class="state"${tone ? ` data-tone="${tone}"` : ""}>${tone ? `<i>${ico}</i>` : ""}${esc(label)}</span>`;
}

export function pipeState(p, t) {
  const s = statusAt(p, t);
  return state(s === "failed" ? "crit" : s === "running" ? "live" : "", STATUS_WORD[s]);
}

// 단계 다섯 개를 이어 그린 작은 진행 막대
export function stageBar(p, t) {
  const st = stagesAt(p, t);
  const label = st.map((s) => `${s.label} ${STATUS_WORD[s.status]}`).join(", ");
  return `<span class="stagebar" role="img" aria-label="${esc(label)}">${st
    .map((s) => `<i data-s="${s.status}"${s.status === "running" ? ` style="--p:${Math.round((s.spent / s.full) * 100)}%"` : ""} data-tip="${esc(s.label)}\n${s.status === "pending" ? "아직 시작 전" : s.status === "skipped" ? "건너뜀" : dur(s.spent / 1000)}"></i>`)
    .join("")}</span>`;
}

// 단계와 잡을 풀어 쓴 목록 (서랍과 할 일 상세에서 쓴다)
export function stageList(p, t) {
  const st = stagesAt(p, t);
  return `<ol class="stagelist">${st
    .map(
      (s) => `<li data-s="${s.status}">
        <div class="stagelist-head"><span class="stagelist-dot"></span><b>${esc(s.label)}</b><span class="num">${s.status === "pending" ? "대기" : s.status === "skipped" ? "건너뜀" : dur(s.spent / 1000)}</span></div>
        <ul>${s.jobs.map((j) => `<li data-s="${j.status}"><span class="mono">${esc(j.name)}</span><span>${STATUS_WORD[j.status]}</span></li>`).join("")}</ul>
      </li>`
    )
    .join("")}</ol>`;
}

export function head(title, note, tools) {
  return `<div class="sec-head"><div><h2 class="sec-title">${esc(title)}</h2>${note ? `<p class="sec-note">${note}</p>` : ""}</div>${tools ? `<div class="sec-tools">${tools}</div>` : ""}</div>`;
}

export function seg(key, value, options, label) {
  return `<div class="seg" role="group"${label ? ` aria-label="${esc(label)}"` : ""}>${options.map((o) => `<button type="button" data-ui="${key}" data-value="${esc(o.value)}" aria-pressed="${String(o.value) === String(value)}">${esc(o.label)}${o.count != null ? `<span class="num"> ${o.count}</span>` : ""}</button>`).join("")}</div>`;
}

export const tableToggle = (key, on) =>
  `<button type="button" class="btn btn-quiet btn-sm" data-table="${key}" aria-pressed="${!!on}">${icon(on ? "bars" : "list", 14)}${on ? "차트로 보기" : "표로 보기"}</button>`;

export const approvals = (have, need) =>
  `<span class="pips" role="img" aria-label="승인 ${have}/${need}">${Array.from({ length: need }, (_, i) => `<i${i < have ? ' class="on"' : ""}></i>`).join("")}<span class="num">${have}/${need}</span></span>`;

export const diffStat = (added, removed) => `<span class="diff num"><b>+${added.toLocaleString("ko-KR")}</b> <span>−${removed.toLocaleString("ko-KR")}</span></span>`;

export const sevTag = (sev) => tag(SEVERITY[sev].label, SEVERITY[sev].tone);

// 0~100 막대. 임계를 넘으면 색이 붙는다.
export function gauge(pct, opts = {}) {
  const warn = opts.warn ?? 75;
  const crit = opts.crit ?? 88;
  const tone = pct >= crit ? "crit" : pct >= warn ? "warn" : "";
  return `<span class="gauge"${tone ? ` data-tone="${tone}"` : ""} role="img" aria-label="${esc(opts.label || "")} ${Math.round(pct)}%${tone === "crit" ? ", 위험" : tone === "warn" ? ", 주의" : ""}"><span class="gauge-track"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span><span class="gauge-val num">${Math.round(pct)}%</span></span>`;
}

export { tag };
