// 하루 기록표: 서로 다른 것들을 같은 시간축 위에 겹쳐 놓는다.
// 오른쪽 끝이 지금이고, 왼쪽으로 갈수록 과거다. 줄마다 다른 것을 적지만 세로로 읽으면 같은 순간이다.

import * as D from "./data.js";
import { esc, hhmm, dur, showTip, hideTip } from "./ui.js";
import { state, actions, T0, HOUR, MIN, SAMPLE, statusAt, currentStage, runningAt, incidentsAt, summary, viewTime, isLive, sampleIndex, emit } from "./world.js";

export const TRACKS = [
  { key: "incidents", label: "인시던트", sub: "장애와 성능 저하", h: 46 },
  { key: "pipelines", label: "파이프라인", sub: "막대 하나가 실행 한 번", sub24: "10분마다 시작한 수", h: 104 },
  { key: "deploys", label: "배포", sub: "main에서 운영으로", h: 36 },
  { key: "merges", label: "머지", sub: "머지된 MR", h: 36 },
  { key: "commits", label: "커밋", sub: "선 하나가 커밋 하나", h: 36 },
  { key: "util", label: "러너 사용률", sub: "슬롯 98개 기준", h: 66, metric: true, unit: "%", thr: 85, floor: 100, fmt: (v) => Math.round(v) },
  { key: "wait", label: "잡 대기", sub: "러너를 기다린 시간", h: 58, metric: true, unit: "초", thr: 12, floor: 16, fmt: (v) => v.toFixed(1) },
  { key: "p99", label: "Gitaly 지연", sub: "읽기 요청 p99", h: 66, metric: true, unit: "ms", thr: 800, floor: 1000, fmt: (v) => Math.round(v).toLocaleString("ko-KR") },
  { key: "err", label: "오류율", sub: "5xx 응답 비율", h: 58, metric: true, unit: "%", thr: 1, floor: 1.600, fmt: (v) => v.toFixed(2) },
];

const LANES = 8;
const BIN = 10 * MIN;

export function scoreHtml() {
  return `
  <section class="score" id="score" aria-label="하루 기록표">
    <div class="score-body">
      <canvas class="score-canvas" aria-hidden="true"></canvas>
      ${TRACKS.map(
        (t) => `
        <div class="trk" data-trk="${t.key}" style="min-height:${t.h}px">
          <div class="trk-label"><b>${esc(t.label)}</b><span data-sub="${t.key}">${esc(t.sub)}</span></div>
          <div class="trk-plot"></div>
          <div class="trk-read"><b data-read="${t.key}"></b><span data-unit="${t.key}"></span></div>
        </div>`
      ).join("")}
      <div class="score-flag score-flag-now" data-flag="now"><i></i><span>지금</span></div>
      <div class="score-flag score-flag-cursor" data-flag="cursor" hidden><i></i><span></span></div>
      <div class="score-hit" tabindex="0" role="slider" aria-label="되돌아볼 시각" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" aria-valuetext="지금"></div>
    </div>
    <div class="score-axis" aria-hidden="true"><div class="score-axis-plot" data-axis></div></div>
  </section>`;
}

let el = null;
let canvas = null;
let ctx = null;
let hit = null;
let geom = null;
let hover = null; // { x, y }
let drag = false;
let onCursorChange = () => {};
let patchTimer = 0;
let replayRaf = 0;
let ro = null;

function css(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function measure() {
  if (!el) return null;
  const body = el.querySelector(".score-body");
  const plot0 = el.querySelector(".trk-plot");
  if (!plot0) return null;
  const bodyRect = body.getBoundingClientRect();
  const pr = plot0.getBoundingClientRect();
  const left = pr.left - bodyRect.left;
  const W = Math.max(40, pr.width);
  const H = bodyRect.height;
  const tracks = {};
  el.querySelectorAll(".trk").forEach((t) => {
    const r = t.getBoundingClientRect();
    tracks[t.dataset.trk] = { y: r.top - bodyRect.top, h: r.height };
  });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  canvas.style.left = `${left}px`;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  hit.style.left = `${left}px`;
  hit.style.width = `${W}px`;
  geom = { left, W, H, tracks, dpr };
  return geom;
}

const windowOf = () => {
  const end = state.now;
  return { start: end - state.ui.range * HOUR, end };
};

// 파이프라인을 줄에 나눠 담는다. 한 번 정한 줄은 바뀌지 않는다.
function assignLanes() {
  const ends = new Array(LANES).fill(0);
  for (const p of state.pipelines) {
    if (p._lane != null) {
      ends[p._lane] = Math.max(ends[p._lane], p.end);
      continue;
    }
    let lane = ends.findIndex((e) => e + 25000 <= p.start);
    if (lane < 0) lane = ends.indexOf(Math.min(...ends));
    p._lane = lane;
    ends[lane] = Math.max(ends[lane], p.end);
  }
}

function roundRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScore() {
  if (!el || !el.isConnected) return;
  const g = measure();
  if (!g) return;
  const { W, H, dpr, tracks } = g;
  const win = windowOf();
  const span = win.end - win.start;
  const X = (t) => ((t - win.start) / span) * W;
  const vt = viewTime();
  const live = isLive();
  const c = {
    bg: css("--bg"), ink: css("--ink"), ink2: css("--ink-2"), ink3: css("--ink-3"), ink4: css("--ink-4"),
    mark: css("--mark"), markStrong: css("--mark-strong"), trace: css("--trace"), grid: css("--grid"), grid2: css("--grid-2"),
    live: css("--live"), crit: css("--crit"), warn: css("--warn"), onStatus: css("--on-status"), rule: css("--rule"),
  };
  const font = css("--font");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // 시간 눈금
  const range = state.ui.range;
  const minor = range <= 1 ? 5 * MIN : range <= 6 ? 30 * MIN : HOUR;
  const major = range <= 1 ? 10 * MIN : range <= 6 ? HOUR : 3 * HOUR;
  const first = new Date(win.start);
  first.setMinutes(0, 0, 0);
  ctx.lineWidth = 1;
  for (let t = first.getTime(); t <= win.end; t += minor) {
    if (t < win.start) continue;
    const x = Math.round(X(t)) + 0.5;
    const d = new Date(t);
    const isMajor = (t - first.getTime()) % major === 0 && (range > 1 || d.getMinutes() % 10 === 0);
    const midnight = d.getHours() === 0 && d.getMinutes() === 0;
    ctx.strokeStyle = midnight ? c.ink4 : isMajor ? c.grid2 : c.grid;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // 인시던트가 있던 시간은 기록표 전체에 옅게 깔린다. 세로로 읽으면 무슨 일이 겹쳤는지 보인다.
  for (const i of state.incidents) {
    const a = Math.max(win.start, i.start);
    const b = Math.min(win.end, i.end ?? win.end);
    if (b <= a) continue;
    ctx.globalAlpha = i.severity === "S1" ? 0.07 : 0.05;
    ctx.fillStyle = i.severity === "S1" ? c.crit : c.warn;
    ctx.fillRect(X(a), 0, X(b) - X(a), H);
    ctx.globalAlpha = 1;
  }

  // 인시던트 띠
  {
    const tr = tracks.incidents;
    for (const i of state.incidents) {
      const a = Math.max(win.start, i.start);
      const b = Math.min(win.end, i.end ?? win.end);
      if (b <= a) continue;
      const x = X(a);
      const w = Math.max(4, X(b) - x);
      const y = tr.y + (tr.h - 24) / 2;
      ctx.fillStyle = i.severity === "S1" ? c.crit : i.severity === "S2" ? c.warn : c.ink3;
      roundRect(x, y, w, 24, 6);
      ctx.fill();
      if (w > 64) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w - 8, 24);
        ctx.clip();
        ctx.fillStyle = i.severity === "S3" ? c.bg : c.onStatus;
        ctx.font = `700 12px ${font}`;
        ctx.textBaseline = "middle";
        ctx.fillText(`${i.severity}  ${i.title}`, x + 9, y + 12.5);
        ctx.restore();
      }
    }
  }

  // 파이프라인
  {
    const tr = tracks.pipelines;
    const top = tr.y + 9;
    const usable = tr.h - 18;
    if (range <= 6) {
      assignLanes();
      const pitch = usable / LANES;
      const bh = Math.max(3, Math.min(9, pitch - 3));
      for (const p of state.pipelines) {
        if (p.end < win.start || p.start > win.end) continue;
        const x0 = X(Math.max(p.start, win.start));
        const x1 = X(Math.min(p.end, win.end));
        const w = Math.max(2, x1 - x0);
        const y = top + (LANES - 1 - p._lane) * pitch + (pitch - bh) / 2;
        const st = statusAt(p, state.now);
        if (st === "canceled") {
          ctx.strokeStyle = c.ink4;
          ctx.lineWidth = 1;
          roundRect(x0 + 0.5, y + 0.5, Math.max(2, w - 1), bh - 1, 2);
          ctx.stroke();
          continue;
        }
        ctx.fillStyle = st === "running" ? c.live : st === "failed" ? c.crit : c.mark;
        roundRect(x0, y, w, bh, 2);
        ctx.fill();
      }
    } else {
      const bins = new Map();
      let max = 1;
      for (const p of state.pipelines) {
        if (p.start < win.start || p.start > win.end) continue;
        const k = Math.floor(p.start / BIN);
        const b = bins.get(k) || { ok: 0, bad: 0 };
        if (p.final === "failed" && p.end <= state.now) b.bad++;
        else b.ok++;
        bins.set(k, b);
        max = Math.max(max, b.ok + b.bad);
      }
      const bw = Math.max(1.500, X(win.start + BIN) - X(win.start) - 1.500);
      for (const [k, b] of bins) {
        const x = X(k * BIN) + 0.75;
        const hOk = (b.ok / max) * usable;
        const hBad = (b.bad / max) * usable;
        ctx.fillStyle = c.mark;
        ctx.fillRect(x, top + usable - hOk, bw, hOk);
        if (b.bad) {
          ctx.fillStyle = c.crit;
          ctx.fillRect(x, top + usable - hOk - hBad - (hOk ? 1 : 0), bw, hBad);
        }
      }
    }
  }

  // 배포: 채운 마름모
  {
    const tr = tracks.deploys;
    const y = tr.y + tr.h / 2;
    ctx.fillStyle = c.ink;
    for (const d of state.deploys) {
      if (d.ts < win.start || d.ts > win.end) continue;
      const x = X(d.ts);
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 4.500, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 4.500, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 머지: 빈 동그라미
  {
    const tr = tracks.merges;
    const y = tr.y + tr.h / 2;
    ctx.strokeStyle = c.ink2;
    ctx.lineWidth = 1.500;
    for (const m of state.merges) {
      if (m.ts < win.start || m.ts > win.end) continue;
      ctx.beginPath();
      ctx.arc(X(m.ts), y, 3.500, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 커밋: 가는 세로선. 겹치면 진해진다.
  {
    const tr = tracks.commits;
    ctx.fillStyle = c.mark;
    for (const t of state.commits) {
      if (t < win.start || t > win.end) continue;
      ctx.fillRect(Math.round(X(t)), tr.y + 10, 1, tr.h - 20);
    }
  }

  // 지표: 잉크 선. 임계선을 넘은 부분만 빨갛게 덧그린다.
  const m = state.metrics;
  const i0 = sampleIndex(win.start);
  const i1 = m.util.length - 1;
  const stride = Math.max(1, Math.floor((i1 - i0) / (W * 1.2)));
  for (const t of TRACKS) {
    if (!t.metric) continue;
    const tr = tracks[t.key];
    const arr = m[t.key];
    let hi = t.floor;
    const pts = [];
    for (let i = i0; i <= i1; i += stride) {
      let v = arr[i];
      for (let k = 1; k < stride && i + k <= i1; k++) v = Math.max(v, arr[i + k]);
      pts.push([T0 + i * SAMPLE, v]);
      if (v > hi) hi = v;
    }
    pts.push([win.end, arr[i1]]);
    hi *= t.key === "util" ? 1 : 1.08;
    const padT = 9;
    const padB = 8;
    const Y = (v) => tr.y + padT + (1 - Math.min(1, v / hi)) * (tr.h - padT - padB);
    const yThr = Y(t.thr);
    // 임계선
    ctx.strokeStyle = c.ink4;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(yThr) + 0.5);
    ctx.lineTo(W, Math.round(yThr) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    const path = () => {
      ctx.beginPath();
      pts.forEach(([ts, v], k) => {
        const x = Math.max(0, X(ts));
        if (k) ctx.lineTo(x, Y(v));
        else ctx.moveTo(x, Y(v));
      });
    };
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = 1.600;
    ctx.strokeStyle = c.trace;
    path();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, tr.y, W, yThr - tr.y);
    ctx.clip();
    ctx.strokeStyle = c.crit;
    ctx.lineWidth = 2;
    path();
    ctx.stroke();
    ctx.restore();
    t._Y = Y;
    t._thrY = yThr;
  }

  // 되돌아본 시각의 오른쪽은 "그때는 아직 오지 않은 시간"이다. 다시 보기 중에는 완전히 가린다.
  const cx = X(vt);
  if (!live) {
    ctx.globalAlpha = state.ui.replay ? 1 : 0.68;
    ctx.fillStyle = c.bg;
    ctx.fillRect(cx, 0, W - cx, H);
    ctx.globalAlpha = 1;
  }

  // 지표 줄의 현재 위치 점
  for (const t of TRACKS) {
    if (!t.metric) continue;
    const v = m[t.key][sampleIndex(vt)];
    const over = v >= t.thr;
    ctx.fillStyle = over ? c.crit : live ? c.live : c.ink;
    ctx.strokeStyle = c.bg;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(Math.min(W - 4, cx), t._Y(v), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 지금 선과 되돌아본 시각 선
  ctx.lineWidth = 1.500;
  if (!state.ui.replay) {
    ctx.strokeStyle = c.live;
    ctx.beginPath();
    ctx.moveTo(W - 0.75, 0);
    ctx.lineTo(W - 0.75, H);
    ctx.stroke();
  }
  if (!live) {
    ctx.strokeStyle = c.ink;
    ctx.beginPath();
    ctx.moveTo(Math.round(cx) + 0.5, 0);
    ctx.lineTo(Math.round(cx) + 0.5, H);
    ctx.stroke();
  }
  if (hover && !drag && !state.ui.replay) {
    ctx.strokeStyle = c.ink4;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(hover.x) + 0.5, 0);
    ctx.lineTo(Math.round(hover.x) + 0.5, H);
    ctx.stroke();
  }

  drawDom(win, vt, live, cx);
}

let axisKey = "";
function drawDom(win, vt, live, cx) {
  const g = geom;
  // 읽은 값
  const sum = summary(win.start, vt);
  const run = runningAt(vt).length;
  const inc = incidentsAt(vt);
  const set = (key, value, unit, tone) => {
    const b = el.querySelector(`[data-read="${key}"]`);
    const u = el.querySelector(`[data-unit="${key}"]`);
    if (b.textContent !== String(value)) b.textContent = value;
    if (u.textContent !== unit) u.textContent = unit;
    const wrap = b.parentElement;
    if ((wrap.dataset.tone || "") !== (tone || "")) wrap.dataset.tone = tone || "";
  };
  set("incidents", inc.length ? inc.length : "없음", inc.length ? "건 진행 중" : "", inc.some((i) => i.severity === "S1") ? "crit" : inc.length ? "warn" : "");
  set("pipelines", run, "개 실행 중", "live");
  set("deploys", sum.deploys, "회", "");
  set("merges", sum.merges, "건", "");
  set("commits", sum.commits.toLocaleString("ko-KR"), "건", "");
  for (const t of TRACKS) {
    if (!t.metric) continue;
    const v = state.metrics[t.key][sampleIndex(vt)];
    set(t.key, t.fmt(v), t.unit, v >= t.thr ? "crit" : "");
  }
  const sub = el.querySelector('[data-sub="pipelines"]');
  const subText = state.ui.range > 6 ? TRACKS[1].sub24 : TRACKS[1].sub;
  if (sub.textContent !== subText) sub.textContent = subText;

  // 깃발
  const nowFlag = el.querySelector('[data-flag="now"]');
  nowFlag.style.left = `${g.left + g.W}px`;
  nowFlag.hidden = !!state.ui.replay;
  const curFlag = el.querySelector('[data-flag="cursor"]');
  curFlag.hidden = live;
  if (!live) {
    curFlag.style.left = `${g.left + cx}px`;
    const label = hhmm(vt);
    const sp = curFlag.querySelector("span");
    if (sp.textContent !== label) sp.textContent = label;
    curFlag.dataset.edge = cx > g.W - 96 ? "right" : "";
  }
  hit.setAttribute("aria-valuenow", String(Math.round(((vt - win.start) / (win.end - win.start)) * 100)));
  hit.setAttribute("aria-valuetext", live ? "지금" : `${hhmm(vt)}, 지금보다 ${dur((state.now - vt) / 1000)} 전`);

  // 시간축 글자
  const range = state.ui.range;
  const stepMs = range <= 1 ? 10 * MIN : range <= 6 ? HOUR : 3 * HOUR;
  const key = `${range}:${Math.floor(win.end / MIN)}:${Math.round(g.W)}`;
  if (key !== axisKey) {
    axisKey = key;
    const axis = el.querySelector("[data-axis]");
    axis.style.marginLeft = `${g.left}px`;
    axis.style.width = `${g.W}px`;
    const first = new Date(win.start);
    first.setMinutes(0, 0, 0);
    let html = "";
    for (let t = first.getTime(); t <= win.end; t += stepMs) {
      if (t < win.start) continue;
      const x = ((t - win.start) / (win.end - win.start)) * g.W;
      if (x > g.W - 30) continue;
      const d = new Date(t);
      const midnight = d.getHours() === 0 && d.getMinutes() === 0;
      const text = midnight ? `${d.getMonth() + 1}월 ${d.getDate()}일` : range <= 1 ? hhmm(t) : `${d.getHours()}시`;
      html += `<span style="left:${x.toFixed(1)}px"${midnight ? ' class="is-day"' : ""}>${text}</span>`;
    }
    axis.innerHTML = html;
  }
}

// ---------- 가리키기, 끌기, 누르기 ----------

function timeAtX(x) {
  const win = windowOf();
  return win.start + (x / geom.W) * (win.end - win.start);
}

function trackAtY(y) {
  for (const t of TRACKS) {
    const tr = geom.tracks[t.key];
    if (y >= tr.y && y < tr.y + tr.h) return t;
  }
  return null;
}

// 마우스 아래에 있는 것
function pick(x, y) {
  const t = trackAtY(y);
  if (!t) return null;
  const ts = timeAtX(x);
  const win = windowOf();
  const pxMs = (win.end - win.start) / geom.W;
  const tol = 6 * pxMs;
  const tr = geom.tracks[t.key];
  if (t.key === "incidents") {
    const i = state.incidents.find((q) => ts >= q.start - tol && ts <= (q.end ?? state.now) + tol);
    return i ? { track: t, type: "incident", item: i, ts } : { track: t, ts };
  }
  if (t.key === "pipelines") {
    if (state.ui.range > 6) {
      const k = Math.floor(ts / BIN);
      let ok = 0, bad = 0;
      for (const p of state.pipelines) {
        if (Math.floor(p.start / BIN) !== k) continue;
        if (p.final === "failed" && p.end <= state.now) bad++;
        else ok++;
      }
      return { track: t, type: "bin", item: { from: k * BIN, ok, bad }, ts };
    }
    const usable = tr.h - 18;
    const lane = LANES - 1 - Math.floor(((y - tr.y - 9) / usable) * LANES);
    let best = null;
    for (const p of state.pipelines) {
      if (p._lane !== lane || ts < p.start - tol || ts > Math.min(p.end, state.now) + tol) continue;
      if (!best || Math.abs(ts - (p.start + p.end) / 2) < Math.abs(ts - (best.start + best.end) / 2)) best = p;
    }
    return best ? { track: t, type: "pipeline", item: best, ts } : { track: t, ts };
  }
  if (t.key === "deploys" || t.key === "merges") {
    const arr = t.key === "deploys" ? state.deploys : state.merges;
    let best = null;
    for (const d of arr) if (Math.abs(d.ts - ts) <= tol && (!best || Math.abs(d.ts - ts) < Math.abs(best.ts - ts))) best = d;
    return best ? { track: t, type: t.key === "deploys" ? "deploy" : "merge", item: best, ts } : { track: t, ts };
  }
  if (t.key === "commits") {
    const half = Math.max(tol, 2 * MIN);
    let n = 0;
    for (const c of state.commits) if (Math.abs(c - ts) <= half) n++;
    return { track: t, type: "commits", item: { n, span: half * 2 }, ts };
  }
  return { track: t, type: "metric", item: { v: state.metrics[t.key][sampleIndex(Math.min(ts, state.now))] }, ts };
}

function tipFor(p) {
  const head = `<b>${hhmm(p.ts)}</b>`;
  const dim = (s) => `<div class="tip-dim">${esc(s)}</div>`;
  if (!p.type) return `${head}${dim(`${p.track.label}, 이 시각에는 기록이 없습니다`)}`;
  if (p.type === "incident") return `<b>${esc(p.item.severity)} ${esc(p.item.title)}</b>${dim(`${hhmm(p.item.start)} 시작, ${p.item.end ? `${dur((p.item.end - p.item.start) / 1000)} 걸림` : "진행 중"}`)}${dim("누르면 대응 기록이 열립니다")}`;
  if (p.type === "pipeline") {
    const q = p.item;
    const st = statusAt(q, state.now);
    const word = st === "running" ? `실행 중, ${currentStage(q, state.now).label}` : st === "failed" ? `${D.STAGES[q.failStage].label}에서 실패` : st === "canceled" ? "취소됨" : "성공";
    return `<b>#${q.id} ${esc(q.project.split("/")[1])}</b>${dim(word)}${dim(`${hhmm(q.start)} 시작, ${dur((Math.min(q.end, state.now) - q.start) / 1000)}, ${q.author}`)}`;
  }
  if (p.type === "bin") return `${head}${dim(`이때부터 10분 동안 ${p.item.ok + p.item.bad}건 시작`)}${p.item.bad ? dim(`그중 ${p.item.bad}건 실패`) : ""}`;
  if (p.type === "deploy") return `<b>배포, ${esc(p.item.project)}</b>${dim(`${hhmm(p.item.ts)}, #${p.item.id}, ${p.item.author}`)}`;
  if (p.type === "merge") return `<b>!${p.item.iid} ${esc(p.item.title)}</b>${dim(`${hhmm(p.item.ts)} 머지, ${p.item.project}, ${p.item.author}`)}`;
  if (p.type === "commits") return `${head}${dim(`앞뒤 ${Math.round(p.item.span / MIN / 2)}분 사이 커밋 ${p.item.n}건`)}`;
  const t = p.track;
  return `${head}${dim(`${t.label} ${t.fmt(p.item.v)}${t.unit}${p.item.v >= t.thr ? `, 임계 ${t.thr}${t.unit} 초과` : ""}`)}`;
}

function schedulePatch() {
  if (patchTimer) return;
  patchTimer = setTimeout(() => {
    patchTimer = 0;
    onCursorChange();
  }, 110);
}

function setCursor(ts) {
  state.ui.cursor = ts == null || ts >= state.now - 1200 ? null : Math.max(state.now - state.ui.range * HOUR, ts);
  drawScore();
  schedulePatch();
}

function local(e) {
  const r = hit.getBoundingClientRect();
  return { x: Math.min(r.width, Math.max(0, e.clientX - r.left)), y: e.clientY - r.top };
}

export function stopReplay() {
  if (!state.ui.replay) return;
  cancelAnimationFrame(replayRaf);
  state.ui.replay = false;
  state.ui.cursor = null;
  drawScore();
  emit();
}

// 구간의 처음부터 지금까지를 14초에 다시 그린다.
export function startReplay() {
  if (state.ui.replay) return stopReplay();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.ui.replay = true;
  const t0 = performance.now();
  const total = reduce ? 1 : 14000;
  const from = state.now - state.ui.range * HOUR;
  const frame = (t) => {
    if (!state.ui.replay) return;
    const k = Math.min(1, (t - t0) / total);
    state.ui.cursor = from + (state.now - from) * k;
    drawScore();
    schedulePatch();
    if (k < 1) replayRaf = requestAnimationFrame(frame);
    else stopReplay();
  };
  emit();
  replayRaf = requestAnimationFrame(frame);
}

export function mountScore(root, hooks = {}) {
  el = root.querySelector("#score");
  if (!el) return;
  canvas = el.querySelector(".score-canvas");
  ctx = canvas.getContext("2d");
  hit = el.querySelector(".score-hit");
  onCursorChange = hooks.onCursor || (() => {});
  axisKey = "";
  hover = null;

  hit.addEventListener("pointermove", (e) => {
    if (state.ui.replay) return;
    const p = local(e);
    hover = p;
    if (drag) {
      setCursor(timeAtX(p.x));
      showTip(`<b>${hhmm(viewTime())}</b><div class="tip-dim">놓으면 이 시각에 고정됩니다</div>`, e.clientX, e.clientY);
      return;
    }
    const found = pick(p.x, p.y);
    hit.style.cursor = found && (found.type === "pipeline" || found.type === "incident" || found.type === "deploy") ? "pointer" : "col-resize";
    if (found) showTip(tipFor(found), e.clientX, e.clientY);
    drawScore();
  });
  hit.addEventListener("pointerleave", () => {
    hover = null;
    hideTip();
    drawScore();
  });
  hit.addEventListener("pointerdown", (e) => {
    if (state.ui.replay) return stopReplay();
    const p = local(e);
    const found = pick(p.x, p.y);
    if (found && (found.type === "pipeline" || found.type === "incident" || found.type === "deploy")) {
      hideTip();
      return actions.open(found.type === "incident" ? `incident:${found.item.id}` : `pipeline:${found.item.id}`);
    }
    drag = true;
    hit.setPointerCapture(e.pointerId);
    setCursor(timeAtX(p.x));
  });
  const end = (e) => {
    if (!drag) return;
    drag = false;
    try {
      hit.releasePointerCapture(e.pointerId);
    } catch (err) {}
    hideTip();
    emit();
  };
  hit.addEventListener("pointerup", end);
  hit.addEventListener("pointercancel", end);
  hit.addEventListener("keydown", (e) => {
    const stepMs = (state.ui.range * HOUR) / 72;
    const cur = viewTime();
    if (e.key === "ArrowLeft") setCursor(cur - stepMs * (e.shiftKey ? 6 : 1));
    else if (e.key === "ArrowRight") setCursor(cur + stepMs * (e.shiftKey ? 6 : 1));
    else if (e.key === "Home") setCursor(state.now - state.ui.range * HOUR);
    else if (e.key === "End" || e.key === "Escape") setCursor(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  ro?.disconnect();
  ro = new ResizeObserver(() => drawScore());
  ro.observe(el.querySelector(".score-body"));
  drawScore();
  document.fonts?.ready.then(() => drawScore());
}
