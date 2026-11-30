// 저장소: 열두 저장소를 같은 잣대로 나란히 놓는다. 숫자는 모두 보이되, 문제인 칸만 눈에 띈다.

import { esc, tag, num, ago, bullet, size, icon } from "../ui.js";
import { spark } from "../charts.js";
import { BUS } from "../data.js";

const total = (p) => Object.values(p.storage).reduce((a, b) => a + b, 0);

// 한 사람에게 커밋이 몰린 정도(%)
function share(p) {
  const b = BUS.find((x) => x.project === p.path);
  if (b) return b.share;
  return p.maintainers.length === 1 ? 58 + (p.id % 7) : 34 + (p.id % 11);
}

// 손이 필요한 정도. 이유를 함께 돌려준다.
export function need(p) {
  const reasons = [];
  let score = 0;
  if (p.vulns.critical) {
    score += 50;
    reasons.push(`치명적 취약점 ${p.vulns.critical}건`);
  }
  if (p.success30d < 92) {
    score += 30;
    reasons.push(`성공률 ${p.success30d}%`);
  } else if (p.success30d < 94.5) {
    score += 16;
    reasons.push(`성공률 ${p.success30d}%`);
  }
  const sh = share(p);
  if (sh >= 80) {
    score += 22;
    reasons.push(`커밋의 ${sh}%가 한 사람`);
  } else if (sh >= 65) {
    score += 9;
    reasons.push(`커밋의 ${sh}%가 한 사람`);
  }
  if (p.avgMin >= 11) {
    score += 10;
    reasons.push(`파이프라인 평균 ${p.avgMin}분`);
  }
  if (p.vulns.high >= 2) {
    score += 8;
    reasons.push(`높음 등급 취약점 ${p.vulns.high}건`);
  }
  score += p.vulns.high * 2 + (100 - p.success30d) * 0.6;
  return { score, reasons };
}

const COLS = [
  { key: "name", label: "저장소", dir: "asc", get: (p) => p.path },
  { key: "weekly", label: "8주 커밋", plain: true },
  { key: "commits30d", label: "30일 커밋", r: true, get: (p) => p.commits30d },
  { key: "success30d", label: "성공률", r: true, dir: "asc", get: (p) => p.success30d },
  { key: "avgMin", label: "평균 소요", r: true, get: (p) => p.avgMin },
  { key: "openMRs", label: "열린 MR", r: true, get: (p) => p.openMRs },
  { key: "vulns", label: "취약점", get: (p) => p.vulns.critical * 1000 + p.vulns.high * 10 + p.vulns.medium },
  { key: "storage", label: "스토리지", r: true, get: (p) => total(p) },
  { key: "share", label: "한 사람 비중", r: true, get: (p) => share(p) },
  { key: "activeMin", label: "최근 활동", r: true, dir: "asc", get: (p) => p.activeMin },
  { key: "need", label: "", hidden: true, get: (p) => need(p).score },
];

// 숫자와, 그 숫자가 전체에서 어디쯤인지 보여 주는 가는 막대
function cell(value, text, lo, hi, tone) {
  const pct = Math.max(4, Math.min(100, ((value - lo) / (hi - lo)) * 100));
  return `<span class="mx"${tone ? ` data-tone="${tone}"` : ""}><span class="num">${text}</span><span class="mx-bar"><i style="width:${pct}%"></i></span></span>`;
}

function table(s) {
  const { key, dir } = s.ui.repoSort;
  const col = COLS.find((c) => c.key === key) || COLS[COLS.length - 1];
  const q = s.ui.repoQuery.trim().toLowerCase();
  const rows = s.projects
    .filter((p) => !q || `${p.path} ${p.desc} ${p.lang} ${p.maintainers.join(" ")}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const x = col.get(a);
      const y = col.get(b);
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir;
    });
  if (!rows.length) return `<div class="empty"><strong>찾는 저장소가 없습니다</strong>경로, 언어, 메인테이너 이름으로 다시 찾아보세요.</div>`;
  const maxStorage = Math.max(...s.projects.map(total));
  const maxCommits = Math.max(...s.projects.map((p) => p.commits30d));
  const maxMin = Math.max(...s.projects.map((p) => p.avgMin));
  const th = COLS.filter((c) => !c.hidden)
    .map((c) => {
      if (c.plain) return `<th>${c.label}</th>`;
      const on = c.key === key;
      return `<th class="${c.r ? "r" : ""}"${on ? ` aria-sort="${dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-sort="${c.key}" data-dir="${c.dir || "desc"}">${c.label}${on ? icon(dir > 0 ? "up" : "down", 12, 2.600) : ""}</button></th>`;
    })
    .join("");
  return `<div class="scroll-x"><table class="matrix">
    <thead><tr>${th}</tr></thead>
    <tbody>${rows
      .map((p) => {
        const t = total(p);
        const sh = share(p);
        const v = p.vulns;
        return `<tr class="is-link" data-open="project:${p.id}" tabindex="0">
          <td class="mx-name"><div class="who">${bullet(p.path)}<div><div class="list-main">${esc(p.name)}</div><div class="list-sub clip">${esc(p.lang)}, ${esc(p.desc)}</div></div></div></td>
          <td>${spark(p.weekly, { w: 84, h: 26, label: "최근 8주 커밋 추이" })}</td>
          <td class="r">${cell(p.commits30d, num(p.commits30d), 0, maxCommits)}</td>
          <td class="r">${cell(p.success30d, `${p.success30d.toFixed(1)}%`, 88, 100, p.success30d < 92 ? "crit" : p.success30d < 94.5 ? "warn" : "")}</td>
          <td class="r">${cell(p.avgMin, `${p.avgMin.toFixed(1)}분`, 0, maxMin, p.avgMin >= 11 ? "warn" : "")}</td>
          <td class="r num">${p.openMRs}</td>
          <td class="nowrap">${v.critical ? tag(`치명적 ${v.critical}`, "crit") : ""}${v.high ? tag(`높음 ${v.high}`, "warn") : ""}${!v.critical && !v.high ? `<span class="dim num">보통 ${v.medium}</span>` : ""}</td>
          <td class="r">${cell(t, size(t), 0, maxStorage)}</td>
          <td class="r">${cell(sh, `${sh}%`, 0, 100, sh >= 80 ? "crit" : sh >= 65 ? "warn" : "")}</td>
          <td class="r num dim">${ago(p.activeMin)}</td>
        </tr>`;
      })
      .join("")}</tbody></table></div>`;
}

function firstLook(s) {
  const top = s.projects.map((p) => ({ p, n: need(p) })).filter((x) => x.n.reasons.length).sort((a, b) => b.n.score - a.n.score).slice(0, 3);
  return `<ol class="first">${top
    .map(
      ({ p, n }, i) => `<li>
        <button type="button" class="first-item" data-open="project:${p.id}">
          <span class="first-rank num">${i + 1}</span>
          <span class="first-body"><b>${esc(p.path)}</b><span>${n.reasons.map(esc).join(", ")}</span></span>
        </button>
      </li>`
    )
    .join("")}</ol>`;
}

export function render(s) {
  const commits = s.projects.reduce((a, p) => a + p.commits30d, 0);
  const storage = s.projects.reduce((a, p) => a + total(p), 0);
  return `
  <div class="page-head">
    <div>
      <h1 class="page-title">저장소</h1>
      <p class="page-sub">저장소 <span class="num">${s.projects.length}</span>개. 한 달 동안 커밋 <span class="num">${num(commits)}</span>건이 쌓였고 스토리지는 <span class="num">${size(storage)}</span>를 씁니다.</p>
    </div>
    <input class="field" type="search" data-ui="repoQuery" value="${esc(s.ui.repoQuery)}" placeholder="경로, 언어, 메인테이너" aria-label="저장소 검색" />
  </div>

  <section>
    <div class="sec-head"><div><h2 class="sec-title">먼저 살펴볼 곳</h2><p class="sec-note">취약점, 성공률, 한 사람에게 몰린 정도를 함께 본 순서</p></div></div>
    ${firstLook(s)}
  </section>

  <section style="margin-top:48px">
    <div class="sec-head"><div><h2 class="sec-title">모든 저장소</h2><p class="sec-note">머리글을 누르면 그 기준으로 줄을 세웁니다. 숫자 아래 막대는 열두 저장소 안에서의 위치입니다.</p></div></div>
    <div data-live="rp-table">${table(s)}</div>
  </section>`;
}
