// 세계: 지난 24시간의 기록, 지금 흐르는 시간, 그리고 사용자 동작.
// 파이프라인의 상태는 "시각 t의 함수"로 계산한다. 그래서 시간을 되감아도 그 순간의 모습을 그대로 다시 그릴 수 있다.

import * as D from "./data.js";
import { toast, hhmmss, dur } from "./ui.js";

export const SEC = 1000;
export const MIN = 60000;
export const HOUR = 3600000;
export const DAY = 86400000;
export const SAMPLE = 30000; // 지표 한 점의 간격
export const SLOTS = 98;

const clone = (v) => JSON.parse(JSON.stringify(v));
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const listeners = new Set();
let queued = false;
export function subscribe(fn) {
  listeners.add(fn);
}
export function emit() {
  if (queued) return;
  queued = true;
  const run = () => {
    if (!queued) return;
    queued = false;
    listeners.forEach((fn) => fn(state));
  };
  requestAnimationFrame(run);
  setTimeout(run, 80);
}

const now0 = Date.now();
export const T0 = now0 - DAY;

// 시간대별 파이프라인 시작 빈도(시간당)
function rate(ts) {
  const d = new Date(ts);
  const h = d.getHours() + d.getMinutes() / 60;
  const dow = d.getDay();
  const base = h < 7 ? 12 : h < 9 ? 24 : h < 12 ? 48 : h < 13 ? 34 : h < 18 ? 54 : h < 20 ? 38 : 28;
  return dow === 0 || dow === 6 ? base * 0.35 : base;
}

// ---------- 인시던트 ----------

const INCIDENTS = [
  {
    id: "INC-2026-114", title: "Gitaly-02 스토리지 노드 읽기 지연 급증", severity: "S1", status: "investigating",
    service: "Gitaly Cluster", owner: "강태훈", ownerRole: "SRE 온콜", agoMin: 27, group: "backend",
    impact: "backend 그룹의 git clone과 CI fetch가 느려졌습니다. 요청의 약 18%가 영향을 받습니다.",
    summary: "대규모 리팩토링 브랜치의 동시 CI 체크아웃과 야간 GC 작업이 겹치며 Gitaly-02의 NVMe IOPS가 포화됐습니다. 트래픽을 Gitaly-01/03으로 일부 우회하고 git-pack 동시성 상한을 조정하고 있습니다.",
    timeline: [
      [27, "Prometheus Alert", "Gitaly-02 p99 RPC 지연 1,840ms, 임계치 초과 경보 발송"],
      [24, "강태훈", "온콜 인지, 장애 대응 채널 #inc-114 개설"],
      [15, "이준호", "야간 git-repack cron 일시 중지, 읽기 트래픽 40% 분산 적용"],
      [6, "강태훈", "p99 지연 1.8초에서 640ms로 하강 추세 확인, 안정화 지켜보는 중"],
    ],
  },
  {
    id: "INC-2026-113", title: "Container Registry 태그 삭제 가비지 컬렉션 지연", severity: "S2", status: "resolved",
    service: "Container Registry", owner: "김지원", ownerRole: "인프라 리드", agoMin: 465, durMin: 58, group: "data",
    impact: "이미지 푸시는 정상이었지만 만료 태그 자동 정리가 밀렸습니다.",
    summary: "메타데이터 DB 커넥션 풀이 상한에 닿아 온라인 GC 워커가 재시도 루프에 들어갔습니다. 풀을 64에서 128로 늘린 뒤 처리 속도가 돌아왔습니다.",
    timeline: [
      [465, "Registry Monitor", "Online GC 백로그 12,000건 초과 감지"],
      [447, "김지원", "PostgreSQL 레지스트리 커넥션 풀 증설 배포"],
      [407, "김지원", "백로그 정상 소진 확인, 복구 완료"],
    ],
  },
  {
    id: "INC-2026-112", title: "macOS M3 러너 Xcode 시뮬레이터 디스크 부족", severity: "S3", status: "resolved",
    service: "CI Runner Fleet", owner: "한지윤", ownerRole: "모바일팀", agoMin: 860, durMin: 31, group: "mobile",
    impact: "ios-app UI 테스트 잡 3건이 실패했습니다.",
    summary: "DerivedData 캐시 정리 스크립트를 실행하고 7일 자동 TTL 정책을 적용해 해결했습니다.",
    timeline: [
      [860, "CI Bot", "macos-m3-arm64-01 디스크 사용률 96% 경고"],
      [829, "한지윤", "DerivedData 148GB 정리, 자동 크론 등록 완료"],
    ],
  },
].map((i) => ({
  ...i,
  start: now0 - i.agoMin * MIN,
  end: i.durMin ? now0 - i.agoMin * MIN + i.durMin * MIN : null,
  timeline: i.timeline.map(([ago, actor, message]) => ({ ts: now0 - ago * MIN, actor, message })),
}));

const incidentAt = (ts, group, list = INCIDENTS) => list.find((i) => ts >= i.start && ts <= (i.end ?? Infinity) && (!group || i.group === group));

// ---------- 상태 ----------

export const state = {
  now: now0,
  live: true,
  route: "today",
  drawer: null,
  ui: {
    range: 6, // 시간
    cursor: null, // null이면 지금
    replay: false,
    inboxSel: null,
    tables: {},
    repoSort: { key: "need", dir: -1 },
    repoQuery: "",
    auditCat: "all",
    upgradeOpen: "18.2.8",
    flowRange: 30,
  },
  pipelines: [],
  deploys: [],
  merges: [],
  commits: [],
  incidents: INCIDENTS,
  metrics: { util: [], wait: [], p99: [], err: [], running: [] },
  runners: clone(D.RUNNERS),
  mrs: clone(D.MRS),
  projects: clone(D.PROJECTS),
  users: clone(D.USERS),
  access: clone(D.ACCESS).map((a) => ({ ...a, ts: now0 - a.minutesAgo * MIN })),
  vulns: clone(D.VULNS),
  audit: clone(D.AUDIT).map((a) => ({ ...a, ts: now0 - a.minutesAgo * MIN })),
  cleanup: clone(D.CLEANUP),
  upgrade: clone(D.UPGRADE),
  cluster: clone(D.CLUSTER),
  handled: [],
  nextId: 0,
  nextAudit: 8813,
};

// ---------- 파이프라인 ----------

const FAIL_WEIGHT = [0.14, 0.5, 0.24, 0.04, 0.08];
const sha = (r) => Array.from({ length: 7 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");
const defOf = (path) => D.PROJECT_DEFS.find((d) => d.path === path);

function pickDef(r) {
  const totalW = D.GROUPS.reduce((a, g) => a + g.weight, 0);
  let roll = r() * totalW;
  let group = D.GROUPS[0];
  for (const g of D.GROUPS) {
    roll -= g.weight;
    if (roll <= 0) {
      group = g;
      break;
    }
  }
  return pick(D.PROJECT_DEFS.filter((d) => d.path.startsWith(group.key + "/")), r);
}

function makePipeline(def, r, start, over = {}) {
  const group = def.path.split("/")[0];
  const inc = incidentAt(start, group, state.incidents.filter((i) => i.status !== "resolved" || i.end));
  const slow = inc ? (inc.severity === "S1" ? 1.7 : 1.25) : 1;
  const durs = def.est.map((e) => Math.round(e * (0.85 + r() * 0.4) * slow) * SEC);
  const title = over.title || pick(def.titles, r);
  const author = over.author || pick(def.people, r);
  const onMain = over.ref ? over.ref === "main" : r() < 0.45;
  const slug = title.split(":")[0];
  let final = "success";
  let failStage = -1;
  let failFrac = 0;
  const pFail = over.fail != null ? (over.fail ? 1 : 0) : 0.04 + (inc ? (inc.severity === "S1" ? 0.24 : 0.12) : 0);
  const roll = r();
  if (roll < pFail) {
    final = "failed";
    if (over.failStage != null) failStage = over.failStage;
    else {
      let x = r();
      failStage = FAIL_WEIGHT.findIndex((w) => (x -= w) <= 0);
      if (failStage < 0) failStage = 1;
    }
    failFrac = 0.35 + r() * 0.55;
  } else if (over.fail == null && roll < pFail + 0.03) {
    final = "canceled";
    failStage = r() < 0.6 ? 0 : 1;
    failFrac = 0.2 + r() * 0.6;
  }
  let total = 0;
  for (let i = 0; i < durs.length; i++) {
    if (failStage === i) {
      total += durs[i] * failFrac;
      break;
    }
    total += durs[i];
  }
  return {
    id: 0,
    project: def.path,
    group,
    title,
    author,
    dept: D.PEOPLE[author]?.dept || "",
    ref: over.ref || (onMain ? "main" : `${slug}/${def.path.split("/")[1].split("-")[0]}-${Math.floor(100 + r() * 900)}`),
    sha: over.sha || sha(r),
    trigger: over.trigger || (onMain ? "push" : pick(["merge_request", "merge_request", "push", "schedule"], r)),
    runner: def.runner,
    start,
    end: start + Math.round(total),
    final,
    durs,
    failStage,
    failFrac,
    retried: false,
    retryOf: over.retryOf || null,
    deploy: onMain && r() < 0.085,
    queued: start - Math.round((2 + r() * 9) * SEC),
  };
}

export const statusAt = (p, t) => (t < p.start ? "waiting" : t < p.end ? "running" : p.final);
export const getPipeline = (id) => state.pipelines.find((p) => p.id === Number(id));

// 시각 t에서 본 단계별 상태와 걸린 시간
export function stagesAt(p, t) {
  const def = defOf(p.project);
  let acc = p.start;
  let stopped = false;
  return D.STAGES.map((s, i) => {
    const full = p.durs[i];
    const cut = p.failStage === i ? full * p.failFrac : full;
    const from = acc;
    const to = acc + cut;
    let status;
    let spent = 0;
    if (stopped) status = t >= p.end ? "skipped" : "pending";
    else if (t < from) status = "pending";
    else if (t < to) {
      status = "running";
      spent = t - from;
    } else {
      spent = cut;
      if (p.failStage === i) {
        status = p.final === "failed" ? "failed" : "skipped";
        stopped = true;
      } else status = "success";
    }
    if (p.failStage === i) stopped = true;
    acc = to;
    const frac = full ? spent / full : 0;
    const jobs = def.jobs[i].map((name, j, all) => {
      const jf = all.length === 1 ? 1 : (j + 1) / all.length - (j < all.length - 1 ? 0.12 : 0);
      const last = j === all.length - 1;
      let js = status;
      if (status === "running") js = frac >= jf && !last ? "success" : "running";
      else if (status === "failed") js = last ? "failed" : "success";
      return { name, status: js };
    });
    return { key: s.key, label: s.label, status, spent, full, jobs };
  });
}

export function currentStage(p, t) {
  const st = stagesAt(p, t);
  const i = st.findIndex((s) => s.status === "running" || s.status === "failed");
  if (i >= 0) return { index: i, ...st[i], progress: st[i].full ? st[i].spent / st[i].full : 0 };
  if (p.failStage >= 0) return { index: p.failStage, ...st[p.failStage], progress: p.failFrac };
  return { index: st.length - 1, ...st[st.length - 1], progress: 1 };
}

export function failedJob(p) {
  const def = defOf(p.project);
  if (p.failStage < 0) return "";
  return def.fail.stage === p.failStage ? def.fail.job : def.jobs[p.failStage][def.jobs[p.failStage].length - 1];
}

export const progressAt = (p, t) => clamp((t - p.start) / (p.end - p.start), 0, 1);

export function pipelineLog(p, t) {
  const def = defOf(p.project);
  const lines = [];
  if (t < p.start) return [{ t: `[${hhmmss(p.queued)}]`, text: `러너 ${p.runner} 슬롯을 기다리는 중` }];
  lines.push({ t: `[${hhmmss(p.start)}]`, text: `Running with gitlab-runner 17.8.2 on ${p.runner}` });
  lines.push({ t: `[${hhmmss(p.start + 2000)}]`, text: `Fetching ${p.project} @ ${p.sha} (${p.ref})` });
  let acc = p.start;
  stagesAt(p, t).forEach((s, i) => {
    if (s.status === "pending" || s.status === "skipped") return;
    s.jobs.forEach((j, ji) => {
      const at = acc + s.spent * ((ji + 1) / s.jobs.length);
      if (j.status === "success") lines.push({ t: `[${hhmmss(at)}]`, text: `✓ ${j.name} (${dur((s.full / s.jobs.length) / 1000)})`, cls: "ok" });
      else if (j.status === "running") lines.push({ t: `[${hhmmss(t)}]`, text: `▸ ${j.name} 실행 중…` });
      else if (j.status === "failed") {
        const tpl = def.fail.stage === i ? def.fail : { job: j.name, lines: [`${j.name}: exit status 1`] };
        tpl.lines.forEach((l) => lines.push({ t: `[${hhmmss(at)}]`, text: l, cls: "err" }));
        lines.push({ t: `[${hhmmss(at + 1000)}]`, text: `ERROR: Job failed: ${tpl.job} exited with code 1`, cls: "err" });
      }
    });
    acc += s.spent;
  });
  if (t >= p.end && p.final === "success") lines.push({ t: `[${hhmmss(p.end)}]`, text: "Pipeline succeeded.", cls: "ok" });
  if (t >= p.end && p.final === "canceled") lines.push({ t: `[${hhmmss(p.end)}]`, text: "Pipeline canceled: superseded by newer commit." });
  return lines;
}

// ---------- 지난 24시간 만들기 ----------

const MERGE_TITLES = [
  "feat: 결제 수단 간편 등록 화면", "fix: 세션 만료 직전 토큰 갱신 경합", "chore: OpenTelemetry SDK 1.32 반영", "refactor: 주문 상태 머신 전이 규칙 분리",
  "perf: 역색인 세그먼트 병합 병렬화", "feat: 테넌트별 속도 제한 정책", "fix: 다크 테마 포커스 링 대비 보정", "feat: 주문 원장 증분 적재 DAG",
  "fix: 피처 TTL 만료 시 기본값 누락", "chore: targetSdk 36 대응", "feat: 모노레포 변경 감지 규칙 템플릿", "infra: Gitaly 전용 NVMe 스토리지 클래스 추가",
];

function addDeploy(p) {
  if (p.final === "success" && p.deploy) state.deploys.push({ ts: p.end, id: p.id, project: p.project, author: p.author });
}

function buildHistory() {
  const r = D.rng(20261204);
  const list = [];
  let t = T0;
  while (true) {
    t += (-Math.log(1 - r()) / rate(t)) * HOUR;
    if (t >= now0) break;
    list.push(makePipeline(pickDef(r), r, t));
  }
  // 지금 손을 기다리는 실패 세 건은 늘 있도록 심어 둔다.
  const pay = defOf("backend/payment-service");
  const idx = defOf("backend/search-indexer");
  const fs = defOf("data/feature-store");
  list.push(makePipeline(pay, r, now0 - 14 * MIN, { fail: true, failStage: 1, title: pay.titles[0], author: "김도현", ref: "main", sha: "8f3c91a", trigger: "push" }));
  list.push(makePipeline(idx, r, now0 - 21 * MIN, { fail: true, failStage: 0, title: idx.titles[1], author: "윤재혁", ref: "refactor/nom-v8", sha: "7a41cc2", trigger: "merge_request" }));
  list.push(makePipeline(fs, r, now0 - 58 * MIN, { fail: true, failStage: 2, title: fs.titles[0], author: "정우성", ref: "feat/vector-ranker", sha: "5e7b2a9", trigger: "merge_request" }));
  list.sort((a, b) => a.start - b.start);
  list.forEach((p, i) => (p.id = 48200 + i));
  state.nextId = 48200 + list.length;
  state.pipelines = list;
  list.forEach((p) => {
    if (p.end <= now0) addDeploy(p);
  });

  // 머지와 커밋
  t = T0;
  let iid = 1210;
  while (true) {
    t += (-Math.log(1 - r()) / (rate(t) * 0.032)) * HOUR;
    if (t >= now0) break;
    const def = pickDef(r);
    state.merges.push({ ts: t, iid: iid++, project: def.path, author: pick(def.people, r), title: pick(MERGE_TITLES, r) });
  }
  t = T0;
  while (true) {
    t += (-Math.log(1 - r()) / (rate(t) * 0.26)) * HOUR;
    if (t >= now0) break;
    state.commits.push(t);
  }

  // 지표: 실행 중 개수를 먼저 세고, 나머지는 거기서 끌어낸다.
  const n = Math.floor(DAY / SAMPLE);
  const diff = new Array(n + 2).fill(0);
  for (const p of list) {
    const a = clamp(Math.floor((p.start - T0) / SAMPLE), 0, n);
    const b = clamp(Math.floor((p.end - T0) / SAMPLE), 0, n);
    diff[a]++;
    diff[b + 1]--;
  }
  let run = 0;
  const noise = D.rng(991);
  for (let i = 0; i < n; i++) {
    run += diff[i];
    pushSample(T0 + i * SAMPLE, run, noise);
  }
}

function incidentEffect(ts) {
  let p99 = 0;
  let err = 0;
  for (const i of state.incidents) {
    if (ts < i.start) continue;
    const m = (ts - i.start) / MIN;
    if (i.severity === "S1") {
      const calm = i.calmAt ? (ts - i.calmAt) / MIN : -1;
      let level = m < 3 ? (m / 3) * 1680 : m < 13 ? 1680 - Math.sin(m) * 60 : Math.max(470, 1680 - (m - 13) * 95);
      let e = m < 14 ? 1.7 : 0.55;
      if (calm >= 0) {
        const k = Math.max(0, 1 - calm / 3);
        level *= k;
        e *= k;
      }
      p99 += level;
      err += e;
    } else if (i.end && ts <= i.end) {
      p99 += i.severity === "S2" ? 190 : 60;
      err += i.severity === "S2" ? 0.42 : 0.12;
    }
  }
  return { p99, err };
}

function pushSample(ts, running, r = Math.random) {
  const m = state.metrics;
  const i = m.util.length;
  const util = clamp(((running * 7.5 + 7 + (r() - 0.5) * 9) / SLOTS) * 100, 3, 99);
  const eff = incidentEffect(ts);
  m.running.push(running);
  m.util.push(util);
  m.wait.push(Math.max(0.8, 2.6 + Math.max(0, util - 68) * 0.52 + (r() - 0.5) * 1.6));
  m.p99.push(Math.max(90, 172 + Math.sin(i / 70) * 34 + (r() - 0.5) * 46 + eff.p99));
  m.err.push(Math.max(0.02, 0.17 + (r() - 0.5) * 0.12 + eff.err));
}

buildHistory();

// ---------- 읽기 ----------

export const viewTime = (s = state) => s.ui.cursor ?? s.now;
export const isLive = (s = state) => s.ui.cursor == null;
export const sampleIndex = (t) => clamp(Math.floor((t - T0) / SAMPLE), 0, state.metrics.util.length - 1);
export const metricAt = (key, t) => state.metrics[key][sampleIndex(t)];

export function runningAt(t) {
  const out = [];
  for (const p of state.pipelines) if (t >= p.start && t < p.end) out.push(p);
  return out;
}

export const incidentsAt = (t) => state.incidents.filter((i) => t >= i.start && t <= (i.end ?? Infinity));
export const activeIncident = (s = state) => s.incidents.find((i) => i.status === "investigating") || null;

function countBetween(arr, a, b, get = (x) => x) {
  let n = 0;
  for (const x of arr) {
    const t = get(x);
    if (t >= a && t <= b) n++;
  }
  return n;
}

// 구간 [a, b]의 요약
export function summary(a, b) {
  let done = 0, ok = 0, failed = 0;
  for (const p of state.pipelines) {
    if (p.end >= a && p.end <= b) {
      done++;
      if (p.final === "success") ok++;
      else if (p.final === "failed") failed++;
    }
  }
  return {
    done, ok, failed,
    rate: done ? (ok / done) * 100 : 100,
    deploys: countBetween(state.deploys, a, b, (d) => d.ts),
    merges: countBetween(state.merges, a, b, (m) => m.ts),
    commits: countBetween(state.commits, a, b),
  };
}

// 아직 아무도 손대지 않은 실패
export const openFailures = (s = state) => s.pipelines.filter((p) => p.final === "failed" && p.end <= s.now && !p.retried && !p.dismissed && s.now - p.end < 45 * MIN).sort((a, b) => b.end - a.end);

export function runnerTotals(s = state) {
  let active = 0, max = 0, online = 0, paused = 0, offline = 0, stale = 0, queue = 0, qn = 0;
  for (const r of s.runners) {
    if (r.status === "online") {
      online++;
      active += r.active;
      max += r.max;
      queue += r.queueSec;
      qn++;
    } else if (r.status === "paused") paused++;
    else offline++;
    if (!r.current) stale++;
  }
  return { active, max, online, paused, offline, stale, util: max ? (active / max) * 100 : 0, queue: qn ? queue / qn : 0 };
}

// 주목할 구간: 기록에서 이야기가 되는 순간을 골라낸다.
export function moments(s = state) {
  const out = [];
  for (const i of s.incidents) {
    const end = i.end ?? s.now;
    const fails = s.pipelines.filter((p) => p.final === "failed" && p.group === i.group && p.end >= i.start && p.end <= end + 10 * MIN).length;
    const peak = Math.max(...s.metrics.p99.slice(sampleIndex(i.start), sampleIndex(end) + 1));
    out.push({
      key: i.id, ts: i.start, end, tone: i.severity === "S1" ? "crit" : "warn", open: `incident:${i.id}`,
      title: i.title,
      note: i.severity === "S1"
        ? `그동안 ${D.GROUPS.find((g) => g.key === i.group).label} 파이프라인 ${fails}건이 실패했고, Gitaly 지연은 최고 ${Math.round(peak).toLocaleString("ko-KR")}ms까지 올랐습니다.`
        : `${i.impact}${fails ? ` 같은 시간대에 실패 ${fails}건.` : ""}`,
    });
  }
  const m = s.metrics;
  let hi = 0;
  for (let k = 1; k < m.util.length; k++) if (m.util[k] > m.util[hi]) hi = k;
  out.push({ key: "peak", ts: T0 + hi * SAMPLE, tone: m.util[hi] >= 85 ? "warn" : "", title: `러너 사용률이 가장 높았던 때, ${Math.round(m.util[hi])}%`, note: `파이프라인 ${m.running[hi]}개가 동시에 돌았고 잡은 평균 ${m.wait[hi].toFixed(1)}초를 기다렸습니다.` });
  // 10분 안에 배포가 가장 많이 몰린 때
  let best = { n: 0, ts: 0 };
  for (let k = 0; k < s.deploys.length; k++) {
    let n = 1;
    for (let j = k + 1; j < s.deploys.length && s.deploys[j].ts - s.deploys[k].ts <= 10 * MIN; j++) n++;
    if (n > best.n) best = { n, ts: s.deploys[k].ts };
  }
  if (best.n >= 3) out.push({ key: "burst", ts: best.ts, tone: "", title: `10분 사이에 배포 ${best.n}건`, note: "main에 머지가 몰린 직후입니다. 이 시간대의 실패율은 평소와 같았습니다." });
  return out.sort((a, b) => b.ts - a.ts);
}

// ---------- 할 일 ----------

const URGENCY = { now: 0, today: 1, week: 2 };

export function inbox(s = state) {
  const out = [];
  const inc = activeIncident(s);
  if (inc) out.push({ key: `inc:${inc.id}`, kind: "incident", urgency: "now", tone: "crit", ref: inc.id, title: `${inc.severity} ${inc.title}`, where: inc.service, since: inc.start, who: inc.owner });
  openFailures(s).forEach((p) => {
    const st = D.STAGES[p.failStage];
    out.push({ key: `pl:${p.id}`, kind: "pipeline", urgency: s.now - p.end < 30 * MIN ? "now" : "today", tone: "crit", ref: p.id, title: `${st.label}에서 실패한 파이프라인`, where: p.project, since: p.end, who: p.author, sub: p.title });
  });
  s.vulns.filter((v) => v.status === "open" && (v.severity === "critical" || v.severity === "high")).forEach((v) => {
    out.push({ key: `vu:${v.id}`, kind: "vuln", urgency: v.severity === "critical" ? "now" : "today", tone: v.severity === "critical" ? "crit" : "warn", ref: v.id, title: v.title, where: v.project, since: s.now - v.days * DAY, sub: `${v.cve}, ${v.pkg}` });
  });
  s.runners.filter((r) => r.status === "offline").forEach((r) => {
    out.push({ key: `rn:${r.id}`, kind: "runner", urgency: "today", tone: "warn", ref: r.id, title: "응답이 없는 러너", where: r.name, since: s.now - r.contactSec * SEC, sub: r.region });
  });
  s.mrs.filter((m) => m.status === "approved").forEach((m) => {
    out.push({ key: `mr:${m.iid}`, kind: "mr", urgency: "today", tone: "", ref: m.iid, title: "승인이 끝나 머지를 기다리는 MR", where: m.project, since: s.now - m.ageHours * HOUR, who: m.author, sub: m.title });
  });
  s.mrs.filter((m) => (m.status === "open" || m.status === "draft") && m.ageHours >= 48).forEach((m) => {
    out.push({ key: `mr:${m.iid}`, kind: "mr", urgency: m.ageHours >= 72 ? "today" : "week", tone: m.ageHours >= 72 ? "warn" : "", ref: m.iid, title: `리뷰가 ${m.ageHours}시간째 멈춘 MR`, where: m.project, since: s.now - m.ageHours * HOUR, who: m.reviewer, sub: m.title });
  });
  s.access.filter((a) => a.status === "pending").forEach((a) => {
    out.push({ key: `ac:${a.id}`, kind: "access", urgency: "today", tone: "", ref: a.id, title: `${a.requester} 님의 ${a.to} 권한 요청`, where: a.target, since: a.ts, who: a.requester, sub: a.reason });
  });
  s.users.filter((u) => !u.twoFactor && u.status !== "blocked" && !u.reminded).forEach((u) => {
    out.push({ key: `us:${u.name}`, kind: "user", urgency: "week", tone: "", ref: u.name, title: "2단계 인증을 켜지 않은 계정", where: u.name, since: s.now - (u.lastActiveDays + 1) * DAY, sub: `${u.role}, ${u.status === "new" ? "신규" : u.status === "pending" ? "승인 대기" : "활성"}` });
  });
  const first = (i) => (i.kind === "incident" ? 0 : 1);
  return out.sort((a, b) => URGENCY[a.urgency] - URGENCY[b.urgency] || first(a) - first(b) || b.since - a.since);
}

// ---------- 기록 남기기 ----------

function audit(category, action, target) {
  state.audit.unshift({ id: state.nextAudit++, ts: state.now, actor: "나", role: "Owner", category, action, target, ip: "10.24.10.21", ok: true, mine: true });
}

function handled(text) {
  state.handled.unshift({ ts: state.now, text });
  if (state.handled.length > 12) state.handled.length = 12;
}

// ---------- 시간 흐르기 ----------

function spawn(start, over) {
  const def = over?.def || pickDef(Math.random);
  const p = makePipeline(def, Math.random, start, over);
  p.id = state.nextId++;
  state.pipelines.push(p);
  return p;
}

let jitter = 0;
const settled = new Set();

export function step(dt) {
  const prev = state.now;
  state.now = Date.now();
  if (!state.live) return;
  const now = state.now;

  // 방금 끝난 파이프라인의 배포 기록
  for (const p of state.pipelines) {
    if (p.end > prev - 2000 && p.end <= now && !settled.has(p.id)) {
      settled.add(p.id);
      addDeploy(p);
    }
  }

  // 새 일들이 생긴다. 한밤에도 화면이 멈춰 보이지 않도록 최소 빈도를 둔다.
  const perSec = Math.max(rate(now), 26) / 3600;
  if (Math.random() < perSec * dt) spawn(now + 2000 + Math.random() * 6000);
  if (Math.random() < perSec * 0.5 * dt) state.commits.push(now);
  if (Math.random() < perSec * 0.05 * dt) {
    const def = pickDef(Math.random);
    state.merges.push({ ts: now, iid: 1210 + state.merges.length, project: def.path, author: pick(def.people), title: pick(MERGE_TITLES) });
  }

  // 지표 한 점씩 이어 붙이기
  const m = state.metrics;
  while (T0 + m.util.length * SAMPLE <= now) pushSample(T0 + m.util.length * SAMPLE, runningAt(now).length);

  jitter += dt;
  if (jitter >= 2) {
    jitter = 0;
    const j = (v, amp, lo, hi) => clamp(v + (Math.random() - 0.5) * amp, lo, hi);
    for (const r of state.runners) {
      if (r.status === "online") {
        if (Math.random() < 0.6) r.active = Math.round(clamp(r.active + (Math.random() < 0.5 ? -1 : 1), Math.ceil(r.max * 0.25), r.max));
        r.cpu = j(r.cpu, 6, 20, 96);
        r.mem = j(r.mem, 3, 20, 94);
        r.contactSec = 1 + Math.floor(Math.random() * 6);
      } else if (r.status === "paused") {
        r.active = Math.max(0, r.active - 1);
        r.cpu = j(r.cpu, 2, 3, 15);
        r.contactSec = 1 + Math.floor(Math.random() * 14);
      } else r.contactSec += 2;
    }
    const cl = state.cluster;
    const hot = !!activeIncident();
    cl.cpu = j(cl.cpu, 3, 40, 88);
    cl.mem = j(cl.mem, 1.500, 55, 86);
    cl.iops = j(cl.iops, 4, hot ? 76 : 38, hot ? 95 : 62);
    cl.pgPool = j(cl.pgPool, 4, 35, 80);
    cl.redisMem = j(cl.redisMem, 1.500, 40, 62);
    cl.network = j(cl.network, 90, 900, 1900);
    cl.sidekiq = Math.round(j(cl.sidekiq, 3, 0, 14));
    for (const n of cl.nodes) {
      const g2 = n.name === "gitaly-02";
      n.cpu = j(n.cpu, 4, g2 && hot ? 80 : 25, g2 && hot ? 96 : g2 ? 68 : 78);
      n.mem = j(n.mem, 2, 40, g2 && hot ? 92 : 82);
    }
  }
}

// ---------- 사용자 동작 ----------

export const actions = {
  navigate(route) {
    state.route = route;
    state.drawer = null;
    emit();
  },
  open(ref) {
    const [type, id] = String(ref).split(":");
    state.drawer = { type, id };
    emit();
  },
  close() {
    state.drawer = null;
    emit();
  },
  ui(key, value) {
    state.ui[key] = value;
    emit();
  },
  toggleTable(key) {
    state.ui.tables[key] = !state.ui.tables[key];
    emit();
  },
  toggleLive() {
    state.live = !state.live;
    toast({ title: state.live ? "실시간 갱신을 다시 시작했습니다" : "실시간 갱신을 멈췄습니다", desc: state.live ? "" : "화면의 값은 지금 시점에 고정됩니다.", tone: state.live ? "good" : "warn" });
    emit();
  },
  cursor(ts) {
    state.ui.cursor = ts == null || ts >= state.now - 1500 ? null : Math.max(T0, ts);
    emit();
  },
  goto(ts) {
    const t = Number(ts);
    if (state.now - t > state.ui.range * HOUR * 0.96) state.ui.range = state.now - t > 6 * HOUR ? 24 : 6;
    state.ui.cursor = t;
    emit();
  },
  retry(id) {
    const old = getPipeline(id);
    if (!old) return;
    old.retried = true;
    const p = spawn(state.now + 2500, { def: defOf(old.project), title: old.title, author: old.author, ref: old.ref, sha: old.sha, trigger: old.trigger, fail: false, retryOf: old.id });
    audit("pipeline", "실패한 파이프라인 재시도", `#${old.id} → #${p.id} ${old.project}`);
    handled(`#${old.id} 재시도, #${p.id}로 다시 실행`);
    toast({ title: `#${p.id} 재시도를 시작했습니다`, desc: `${old.project}, #${old.id}에서 이어받음`, tone: "run" });
    if (state.drawer?.type === "pipeline" && Number(state.drawer.id) === old.id) state.drawer = { type: "pipeline", id: String(p.id) };
    emit();
  },
  cancel(id) {
    const p = getPipeline(id);
    if (!p || state.now >= p.end) return;
    p.final = "canceled";
    p.end = Math.max(p.start, state.now);
    const st = stagesAt(p, state.now);
    p.failStage = Math.max(0, st.findIndex((s) => s.status === "running"));
    let acc = p.start;
    for (let i = 0; i < p.failStage; i++) acc += p.durs[i];
    p.failFrac = clamp((state.now - acc) / p.durs[p.failStage], 0.01, 1);
    audit("pipeline", "파이프라인 취소", `#${p.id} ${p.project}`);
    toast({ title: `#${p.id}를 취소했습니다`, desc: p.project, tone: "warn" });
    emit();
  },
  run() {
    const p = spawn(state.now + 2000, { trigger: "manual" });
    audit("pipeline", "파이프라인 수동 실행", `#${p.id} ${p.project}`);
    toast({ title: `#${p.id}를 실행했습니다`, desc: `${p.project} (${p.ref})`, tone: "run" });
    emit();
  },
  "runner-toggle"(id) {
    const r = state.runners.find((x) => x.id === id);
    if (!r || r.status === "offline") return;
    r.status = r.status === "online" ? "paused" : "online";
    audit("runner", r.status === "paused" ? "러너 일시 중지" : "러너 재개", r.name);
    toast({ title: r.status === "paused" ? `${r.name}을 일시 중지했습니다` : `${r.name}을 다시 켰습니다`, desc: r.status === "paused" ? "실행 중인 잡이 끝나면 새 잡을 받지 않습니다." : "새 잡을 다시 받습니다.", tone: r.status === "paused" ? "warn" : "good" });
    emit();
  },
  "runner-restart"(id) {
    const r = state.runners.find((x) => x.id === id);
    if (!r) return;
    Object.assign(r, { status: "online", contactSec: 1, active: 1, cpu: 22, mem: 31 });
    audit("runner", "러너 재시작", r.name);
    handled(`${r.name} 러너 재시작`);
    toast({ title: `${r.name}이 다시 응답합니다`, desc: "재시작 후 온라인 상태로 돌아왔습니다." });
    emit();
  },
  "incident-status"(arg) {
    const [id, status] = String(arg).split("|");
    const inc = state.incidents.find((i) => i.id === id);
    if (!inc) return;
    inc.status = status;
    const label = status === "mitigated" ? "완화" : status === "resolved" ? "복구 완료" : "조사 중";
    if (status === "investigating") {
      inc.calmAt = null;
      inc.end = null;
    } else {
      inc.calmAt = inc.calmAt || state.now;
      if (status === "resolved") inc.end = state.now;
    }
    inc.timeline.push({ ts: state.now, actor: "나", message: `상태를 '${label}'(으)로 바꿈` });
    const n = state.cluster.nodes.find((x) => x.name === "gitaly-02");
    if (n && inc.id === "INC-2026-114") {
      n.status = status === "resolved" ? "healthy" : status === "mitigated" ? "degraded" : "critical";
      if (status !== "investigating") Object.assign(n, { cpu: 62, mem: 70 });
    }
    audit("system", `인시던트 상태 변경: ${label}`, `${inc.id} ${inc.service}`);
    handled(`${inc.id} ${label}(으)로 전환`);
    toast({ title: `${inc.id}를 '${label}'(으)로 바꿨습니다`, desc: inc.title, tone: status === "resolved" ? "good" : "warn" });
    emit();
  },
  "mr-approve"(iid) {
    const m = state.mrs.find((x) => x.iid === Number(iid));
    if (!m || m.approvals >= m.required) return;
    m.approvals++;
    if (m.approvals >= m.required && m.status === "open") m.status = "approved";
    audit("permission", "MR 승인", `!${m.iid} ${m.project}`);
    toast({ title: `!${m.iid}를 승인했습니다`, desc: `승인 ${m.approvals}/${m.required}${m.status === "approved" ? ", 이제 머지할 수 있습니다" : ""}` });
    emit();
  },
  "mr-merge"(iid) {
    const m = state.mrs.find((x) => x.iid === Number(iid));
    if (!m || m.status !== "approved") return;
    m.status = "merged";
    state.merges.push({ ts: state.now, iid: m.iid, project: m.project, author: m.author, title: m.title });
    audit("pipeline", "MR 머지", `!${m.iid} ${m.project} → ${m.target}`);
    handled(`!${m.iid} 머지`);
    toast({ title: `!${m.iid}를 머지했습니다`, desc: `${m.source} → ${m.target}` });
    emit();
  },
  "mr-nudge"(iid) {
    const m = state.mrs.find((x) => x.iid === Number(iid));
    if (!m) return;
    m.nudged = true;
    toast({ title: `${m.reviewer} 님에게 리뷰를 요청했습니다`, desc: `!${m.iid} ${m.title}`, tone: "run" });
    emit();
  },
  "access-approve"(id) {
    const a = state.access.find((x) => x.id === id);
    if (!a || a.status !== "pending") return;
    a.approvals++;
    a.myApproval = true;
    if (a.approvals >= (a.twoPerson ? 2 : 1)) {
      a.status = "approved";
      audit("permission", `${a.to} 권한 부여`, `${a.requester}, ${a.target}`);
      handled(`${a.requester} 님 ${a.to} 권한 승인`);
      toast({ title: `${a.requester} 님의 요청을 승인했습니다`, desc: `${a.target}, ${a.to}${a.expiresDays ? ` (${a.expiresDays}일)` : ""}` });
    } else {
      a.status = "waiting";
      audit("permission", "권한 요청 1차 승인", `${a.requester}, ${a.target}`);
      handled(`${a.requester} 님 권한 요청 1차 승인`);
      toast({ title: "1차 승인을 남겼습니다", desc: "다른 Owner 한 명이 더 승인해야 권한이 부여됩니다.", tone: "run" });
    }
    emit();
  },
  "access-reject"(id) {
    const a = state.access.find((x) => x.id === id);
    if (!a || a.status !== "pending") return;
    a.status = "rejected";
    audit("permission", "권한 요청 반려", `${a.requester}, ${a.target}`);
    handled(`${a.requester} 님 권한 요청 반려`);
    toast({ title: `${a.requester} 님의 요청을 반려했습니다`, desc: a.target, tone: "warn" });
    emit();
  },
  "vuln-review"(id) {
    const v = state.vulns.find((x) => x.id === id);
    if (!v) return;
    v.status = "in-review";
    audit("security", "취약점 검토 시작", `${v.cve} ${v.project}`);
    handled(`${v.cve} 검토 시작`);
    toast({ title: `${v.cve} 검토를 시작했습니다`, desc: v.project, tone: "run" });
    emit();
  },
  "vuln-resolve"(id) {
    const v = state.vulns.find((x) => x.id === id);
    if (!v) return;
    v.status = "resolved";
    audit("security", "취약점 조치 완료 처리", `${v.cve} ${v.project}`);
    handled(`${v.cve} 조치 완료`);
    toast({ title: `${v.cve}를 조치 완료로 표시했습니다`, desc: v.project });
    emit();
  },
  dismiss(id) {
    const p = getPipeline(id);
    if (!p) return;
    p.dismissed = true;
    handled(`#${p.id} 실패 확인함`);
    toast({ title: `#${p.id}를 확인함으로 넘겼습니다`, desc: "재시도 없이 목록에서 내립니다.", tone: "warn" });
    emit();
  },
  cleanup(id) {
    const c = state.cleanup.find((x) => x.id === id);
    if (!c || c.cleaned) return;
    c.cleaned = true;
    audit("system", `스토리지 정리: ${c.kind}`, `${c.project} (${Math.round(c.sizeMb / 1024)} GB)`);
    toast({ title: `${Math.round(c.sizeMb / 1024)} GB를 정리했습니다`, desc: `${c.project}, ${c.kind}` });
    emit();
  },
  "cleanup-all"() {
    const left = state.cleanup.filter((c) => !c.cleaned);
    if (!left.length) return;
    const gb = Math.round(left.reduce((a, c) => a + c.sizeMb, 0) / 1024);
    left.forEach((c) => (c.cleaned = true));
    audit("system", "스토리지 일괄 정리", `${left.length}건, ${gb} GB`);
    toast({ title: `${gb} GB를 한 번에 정리했습니다`, desc: `정리 대상 ${left.length}건` });
    emit();
  },
  check(id) {
    for (const s of state.upgrade) {
      const item = s.checklist.find((c) => c.id === id);
      if (item) {
        item.done = !item.done;
        audit("system", item.done ? "업그레이드 점검 항목 완료" : "업그레이드 점검 항목 되돌림", `${s.version}: ${item.label}`);
        break;
      }
    }
    emit();
  },
  "user-2fa"(name) {
    const u = state.users.find((x) => x.name === name);
    if (!u) return;
    u.reminded = true;
    handled(`${u.name} 님에게 2단계 인증 안내`);
    toast({ title: `${u.name} 님에게 2단계 인증 안내를 보냈습니다`, desc: "7일 안에 설정하지 않으면 계정이 잠깁니다.", tone: "run" });
    emit();
  },
};
