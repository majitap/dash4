// 시연용 데이터. 실제 GitLab 인스턴스에 연결하지 않으며, 모든 값은 여기서 만들어진다.

export function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const INSTANCE = {
  host: "gitlab.corp.internal",
  edition: "GitLab Enterprise Edition",
  version: "17.8.7",
  targetVersion: "18.5.2",
  postgres: "16.4",
  redis: "7.2.5",
  maintenance: "12월 6일 02:00 ~ 05:30",
  storageQuotaGb: 4096,
};

export const GROUPS = [
  { key: "backend", code: "B", label: "백엔드", weight: 30 },
  { key: "frontend", code: "F", label: "프론트엔드", weight: 22 },
  { key: "platform", code: "P", label: "플랫폼", weight: 18 },
  { key: "data", code: "D", label: "데이터", weight: 12 },
  { key: "mobile", code: "M", label: "모바일", weight: 10 },
  { key: "infra", code: "I", label: "인프라", weight: 8 },
];

export const groupOf = (path) => GROUPS.find((g) => g.key === String(path).split("/")[0]) || GROUPS[0];

export const STAGES = [
  { key: "build", label: "빌드" },
  { key: "test", label: "테스트" },
  { key: "scan", label: "보안 스캔" },
  { key: "package", label: "패키지" },
  { key: "deploy", label: "배포" },
];

// est: 단계별 예상 소요(초). jobs: 단계별 잡 이름.
export const PROJECT_DEFS = [
  {
    path: "backend/payment-service", lang: "Kotlin", runner: "k8s-prod-apne2", people: ["김도현", "최민지"],
    est: [118, 250, 96, 52, 84],
    jobs: [["gradle:assemble", "docker:build"], ["unit-test", "integration-pg-test"], ["semgrep-sast", "trivy-container"], ["helm:package"], ["helm:upgrade-prod"]],
    titles: ["feat: 토스페이먼츠 멱등성 키 검증 및 재시도 백오프 적용", "fix: 부분 환불 시 정산 금액 반올림 오차 수정", "feat: 정산 배치 PG사별 파티셔닝", "chore: Redis 분산 락 타임아웃 상향"],
    fail: { stage: 1, job: "integration-pg-test", lines: ["IdempotencyRetrySpec > 동시 승인 요청 시 중복 차감 방지 FAILED", "  java.util.concurrent.TimeoutException: Redis lock wait exceeded 5000ms"] },
  },
  {
    path: "backend/order-service", lang: "Java", runner: "k8s-prod-apne2", people: ["최민지", "임현석"],
    est: [122, 156, 64, 48, 70],
    jobs: [["maven:package"], ["junit-suite", "contract-test"], ["dependency-check"], ["jib:push"], ["helm:staging"]],
    titles: ["chore: 주문 취소 이벤트 Kafka 컨슈머 파티션 리밸런싱", "feat: 재고 선점 만료 스케줄러 추가", "fix: 쿠폰 중복 적용 방지 검증 누락", "refactor: 주문 상태 머신 전이 규칙 분리"],
    fail: { stage: 1, job: "contract-test", lines: ["OrderCancelContractTest > 재고 복원 이벤트 스키마 FAILED", "  expected field 'restockReason' but was missing"] },
  },
  {
    path: "backend/search-indexer", lang: "Rust", runner: "k8s-prod-apne2", people: ["윤재혁", "장민호"],
    est: [188, 142, 58, 44, 66],
    jobs: [["cargo:build-release"], ["cargo:test"], ["cargo-audit"], ["docker:push"], ["helm:deploy"]],
    titles: ["fix: 대용량 인덱싱 배치 청크 크기 제한으로 OOM 해결", "refactor: 쿼리 파서 nom v8 마이그레이션", "perf: 역색인 세그먼트 병합 병렬화"],
    fail: { stage: 0, job: "cargo:build-release", lines: ["error[E0277]: the trait bound `Token<'_>: Clone` is not satisfied", "  --> src/parser/morph.rs:214:31"] },
  },
  {
    path: "frontend/web-console", lang: "TypeScript", runner: "k8s-web-spot", people: ["박서연", "신예린"],
    est: [78, 92, 54, 36, 48],
    jobs: [["pnpm:install-build", "typecheck"], ["vitest-unit", "playwright-smoke"], ["dependency-audit", "container-scan"], ["docker:push"], ["cdn:deploy"]],
    titles: ["perf: 대시보드 번들 코드 스플리팅 및 차트 지연 로딩", "feat: 권한 요청 결재 화면 추가", "fix: 표 정렬 상태가 새로고침 후 사라지는 문제", "chore: React 19 마이그레이션 잔여 경고 제거"],
    fail: { stage: 1, job: "playwright-smoke", lines: ["[chromium] › console/login.spec.ts:42 › SSO 리다이렉트 후 대시보드 진입", "  Error: Timed out 15000ms waiting for expect(locator).toBeVisible()"] },
  },
  {
    path: "frontend/design-system", lang: "TypeScript", runner: "k8s-web-spot", people: ["송하은", "박서연"],
    est: [64, 88, 32, 40, 44],
    jobs: [["pnpm:build"], ["vitest", "storybook-a11y"], ["dependency-audit"], ["npm:publish"], ["storybook:deploy"]],
    titles: ["perf: 데이터 테이블 가상 스크롤 적용", "feat: 날짜 범위 선택 컴포넌트", "fix: 다크 테마 포커스 링 대비 보정"],
    fail: { stage: 1, job: "storybook-a11y", lines: ["axe: color-contrast violation in Button/Ghost (ratio 3.9, expected 4.5)", "  1 story failed accessibility checks"] },
  },
  {
    path: "platform/gateway-api", lang: "Go", runner: "k8s-prod-apne2", people: ["이준호", "강태훈"],
    est: [62, 94, 48, 30, 82],
    jobs: [["go:build"], ["go:test-race"], ["gosec-trivy"], ["ko:publish"], ["argo:canary-sync"]],
    titles: ["fix: gRPC keepalive 타임아웃 조정 및 서킷브레이커 메트릭 추가", "feat: 테넌트별 속도 제한 정책", "chore: OpenTelemetry SDK 1.32 반영"],
    fail: { stage: 1, job: "go:test-race", lines: ["WARNING: DATA RACE", "  Write at 0x00c0004a2f10 by goroutine 88: ratelimit.(*Bucket).Refill()"] },
  },
  {
    path: "platform/auth-service", lang: "Go", runner: "k8s-prod-apne2", people: ["오현우", "이준호"],
    est: [54, 88, 42, 28, 51],
    jobs: [["go:build"], ["oidc-e2e"], ["gosec-secret"], ["ko:publish"], ["argo:sync-prod"]],
    titles: ["security: OIDC PKCE 강제 적용 및 Refresh Token 로테이션", "fix: 세션 만료 직전 토큰 갱신 경합", "feat: 감사 로그에 인증 수단 기록"],
    fail: { stage: 1, job: "oidc-e2e", lines: ["oidc-e2e: token refresh returned 401 after rotation", "  expected 200, got 401 (invalid_grant)"] },
  },
  {
    path: "platform/k8s-manifests", lang: "YAML", runner: "k8s-infra-ops", people: ["강태훈", "오현우"],
    est: [28, 46, 38, 22, 58],
    jobs: [["kustomize:build"], ["kubeconform"], ["kube-linter"], ["oci:push"], ["argo:sync"]],
    titles: ["security: Gitaly mTLS 인증서 자동 로테이션 반영", "chore: HPA 최소 레플리카 상향", "fix: PodDisruptionBudget 누락 서비스 보완"],
    fail: { stage: 2, job: "kube-linter", lines: ["kube-linter: deployment/gitaly-proxy has no readiness probe", "  1 lint error found"] },
  },
  {
    path: "data/feature-store", lang: "Python", runner: "docker-gpu-ml", people: ["정우성", "배성민"],
    est: [145, 198, 110, 56, 72],
    jobs: [["poetry:wheel"], ["pytest-feature"], ["trivy-python"], ["docker:push"], ["mlflow:register"]],
    titles: ["feat: 실시간 추천 피처 벡터 캐싱 파이프라인", "feat: 이상거래 탐지 5분 윈도우 집계 피처", "fix: 피처 TTL 만료 시 기본값 누락"],
    fail: { stage: 2, job: "trivy-python", lines: ["Trivy found 1 CRITICAL vulnerability in urllib3==2.0.4 (CVE-2026-4120)", "  Policy gate blocked pipeline progression."] },
  },
  {
    path: "data/etl-pipelines", lang: "Python", runner: "docker-gpu-ml", people: ["배성민", "정우성"],
    est: [96, 164, 52, 48, 66],
    jobs: [["poetry:build"], ["pytest-dag", "dbt:test"], ["bandit"], ["docker:push"], ["airflow:deploy"]],
    titles: ["feat: 주문 원장 증분 적재 DAG", "fix: 타임존 경계에서 일자 파티션 중복", "chore: dbt 1.9 업그레이드"],
    fail: { stage: 1, job: "dbt:test", lines: ["Failure in test not_null_fct_orders_settled_at", "  Got 14 results, configured to fail if != 0"] },
  },
  {
    path: "mobile/ios-app", lang: "Swift", runner: "macos-m3-arm64", people: ["한지윤", "류다은"],
    est: [340, 215, 65, 70, 122],
    jobs: [["xcodebuild:archive"], ["xctest-ui"], ["mobsf-check"], ["ipa:export"], ["fastlane:testflight"]],
    titles: ["release: iOS 4.18.0 TestFlight 자동 배포 및 dSYM 업로드", "fix: 네비게이션 스택 메모리 누수 패치", "feat: 결제 수단 간편 등록 화면"],
    fail: { stage: 1, job: "xctest-ui", lines: ["CheckoutUITests.testApplePaySheet(): XCTAssertTrue failed", "  Simulator runtime iOS 19.1 not ready (disk 96%)"] },
  },
  {
    path: "mobile/android-app", lang: "Kotlin", runner: "docker-autoscale", people: ["한지윤", "류다은"],
    est: [260, 190, 60, 64, 96],
    jobs: [["gradle:assembleRelease"], ["junit", "espresso-smoke"], ["mobsf-check"], ["aab:bundle"], ["fastlane:internal"]],
    titles: ["feat: Compose 내비게이션 3 전환", "fix: 백그라운드 복귀 시 장바구니 초기화", "chore: targetSdk 36 대응"],
    fail: { stage: 1, job: "espresso-smoke", lines: ["CartFlowTest > 결제 버튼 탭 후 주문 완료 화면 FAILED", "  androidx.test.espresso.NoMatchingViewException"] },
  },
  {
    path: "infra/ci-templates", lang: "YAML", runner: "k8s-infra-ops", people: ["이준호", "강태훈"],
    est: [18, 42, 26, 20, 30],
    jobs: [["yaml:lint"], ["template:dry-run"], ["secret-detection"], ["catalog:release"], ["catalog:publish"]],
    titles: ["chore: 공통 보안 스캐너 템플릿 v3.2 배포", "feat: 모노레포 변경 감지 규칙 템플릿", "fix: only/except → rules 전환 누락분"],
    fail: { stage: 1, job: "template:dry-run", lines: ["jobs:trivy config contains unknown keys: only", "  .gitlab-ci.yml is invalid"] },
  },
  {
    path: "infra/terraform-modules", lang: "HCL", runner: "k8s-infra-ops", people: ["강태훈", "김지원"],
    est: [34, 78, 44, 24, 42],
    jobs: [["terraform:fmt-validate"], ["terraform:plan"], ["tfsec-opa"], ["module:package"], ["terraform:apply"]],
    titles: ["infra: 서울 리전 EKS 노드그룹 Karpenter 프로비저너 업그레이드", "infra: Gitaly 전용 NVMe 스토리지 클래스 추가", "fix: NAT 게이트웨이 경로 테이블 누락"],
    fail: { stage: 2, job: "tfsec-opa", lines: ["OPA policy 'no_public_ingress' denied: aws_security_group.runner_debug", "  1 policy violation"] },
  },
];

export const PEOPLE = {
  김도현: { dept: "결제플랫폼팀", role: "Senior Backend", handle: "dohyun.kim" },
  최민지: { dept: "커머스백엔드팀", role: "Tech Lead", handle: "minji.choi" },
  박서연: { dept: "프론트엔드팀", role: "Staff Engineer", handle: "seoyeon.park" },
  이준호: { dept: "플랫폼팀", role: "Principal SRE", handle: "junho.lee" },
  정우성: { dept: "데이터엔지니어링팀", role: "ML Engineer", handle: "woosung.jung" },
  한지윤: { dept: "모바일팀", role: "iOS Lead", handle: "jiyun.han" },
  강태훈: { dept: "SRE팀", role: "Infra Architect", handle: "taehoon.kang" },
  윤재혁: { dept: "검색플랫폼팀", role: "Rust Engineer", handle: "jaehyuk.yoon" },
  오현우: { dept: "보안엔지니어링팀", role: "Security Lead", handle: "hyunwoo.oh" },
  송하은: { dept: "프론트엔드팀", role: "Design Systems", handle: "haeun.song" },
  김지원: { dept: "플랫폼팀", role: "Infra Lead", handle: "jiwon.kim" },
  신예린: { dept: "프론트엔드팀", role: "Developer", handle: "yerin.shin" },
  배성민: { dept: "데이터엔지니어링팀", role: "Developer", handle: "sungmin.bae" },
  임현석: { dept: "커머스백엔드팀", role: "Developer", handle: "hyunseok.lim" },
  장민호: { dept: "검색플랫폼팀", role: "Developer", handle: "minho.jang" },
  류다은: { dept: "모바일팀", role: "Developer", handle: "daeun.ryu" },
};

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");

// 최근 90일 파이프라인 통계. 마지막 칸이 오늘이다.
export function buildDaily(now) {
  const rand = rng(20261130);
  const out = [];
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);
  for (let i = 89; i >= 0; i--) {
    const d = new Date(base.getTime() - i * DAY);
    const dow = d.getDay();
    const weekend = dow === 0 || dow === 6;
    const volume = weekend ? Math.round(45 + rand() * 38) : Math.round(215 + rand() * 95 + (89 - i) * 0.45);
    const failRatio = 0.032 + rand() * 0.048 + (i === 4 || i === 18 ? 0.045 : 0);
    const cancelRatio = 0.015 + rand() * 0.02;
    let failed = Math.max(1, Math.round(volume * failRatio));
    let canceled = Math.max(0, Math.round(volume * cancelRatio));
    let success = Math.max(10, volume - failed - canceled);
    const p50 = Number((4.8 + rand() * 2.1 + (weekend ? -0.6 : 0.4)).toFixed(1));
    const p95 = Number((12.4 + rand() * 5.2 + (i === 4 ? 3.8 : 0)).toFixed(1));
    if (i === 0) {
      // 오늘은 아직 진행 중이므로 지금 시각만큼만 쌓여 있다.
      const frac = Math.min(1, Math.max(0.08, (now - base.getTime()) / DAY));
      success = Math.round(success * frac);
      failed = Math.max(1, Math.round(failed * frac));
      canceled = Math.round(canceled * frac);
    }
    out.push({
      ts: d.getTime(),
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      weekend,
      success,
      failed,
      canceled,
      p50,
      p95,
    });
  }
  return out;
}

// 52주 × 7일 커밋 수
export function buildYear(now) {
  const rand = rng(88421);
  const out = [];
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  // 마지막 열이 이번 주가 되도록 토요일까지 채운다.
  const offset = 6 - end.getDay();
  for (let i = 363; i >= 0; i--) {
    const d = new Date(end.getTime() + (offset - i) * DAY);
    const dow = d.getDay();
    const weekend = dow === 0 || dow === 6;
    const wave = Math.sin(i / 18) * 18;
    const future = d.getTime() > end.getTime();
    const raw = future ? -1 : weekend ? Math.max(0, Math.round(rand() * 28 - 6)) : Math.max(8, Math.round(74 + wave + rand() * 88));
    const level = raw < 0 ? -1 : raw === 0 ? 0 : raw < 45 ? 1 : raw < 95 ? 2 : raw < 145 ? 3 : 4;
    out.push({ ts: d.getTime(), count: raw, level });
  }
  return out;
}

// 요일 × 시간 커밋 수 (월~일)
export const HOURLY = (() => {
  const rand = rng(31415);
  return ["월", "화", "수", "목", "금", "토", "일"].map((day, di) => {
    const weekend = di >= 5;
    return {
      day,
      hours: Array.from({ length: 24 }, (_, h) => {
        if (weekend) return h >= 11 && h <= 22 ? Math.round(rand() * 14) : Math.round(rand() * 3);
        if (h >= 10 && h <= 18) return Math.round(22 + rand() * 44 + (h === 15 || h === 16 ? 18 : 0));
        if (h >= 19 && h <= 22) return Math.round(8 + rand() * 20);
        if (h === 9) return Math.round(12 + rand() * 18);
        return Math.round(rand() * 5);
      }),
    };
  });
})();

export const FAILURE_BY_STAGE = [
  { stage: "통합 테스트", count: 38 },
  { stage: "보안·정책 게이트", count: 22 },
  { stage: "컨테이너 빌드", count: 16 },
  { stage: "린트·타입 검사", count: 11 },
  { stage: "배포", count: 6 },
];

export const RUNNERS = [
  { id: "rnr-01", name: "k8s-prod-apne2-01", region: "ap-northeast-2a", executor: "kubernetes", status: "online", version: "17.8.2", current: true, active: 18, max: 24, cpu: 74, mem: 68, jobs7d: [142, 168, 155, 189, 204, 88, 112], tags: ["prod", "k8s", "high-mem"], contactSec: 2, queueSec: 4.2 },
  { id: "rnr-02", name: "k8s-prod-apne2-02", region: "ap-northeast-2b", executor: "kubernetes", status: "online", version: "17.8.2", current: true, active: 15, max: 24, cpu: 62, mem: 59, jobs7d: [134, 159, 171, 162, 195, 76, 98], tags: ["prod", "k8s", "arm64"], contactSec: 3, queueSec: 3.8 },
  { id: "rnr-03", name: "k8s-web-spot-01", region: "ap-northeast-2c", executor: "kubernetes", status: "online", version: "17.8.2", current: true, active: 12, max: 20, cpu: 58, mem: 52, jobs7d: [110, 128, 134, 145, 160, 42, 51], tags: ["frontend", "spot", "playwright"], contactSec: 1, queueSec: 5.1 },
  { id: "rnr-04", name: "docker-gpu-ml-01", region: "ap-northeast-2a", executor: "docker+machine", status: "online", version: "17.8.2", current: true, active: 7, max: 8, cpu: 86, mem: 82, jobs7d: [44, 52, 61, 58, 72, 31, 48], tags: ["gpu", "ml", "python"], contactSec: 4, queueSec: 14.6 },
  { id: "rnr-05", name: "macos-m3-arm64-01", region: "idc-seoul-rack4", executor: "macos-vm", status: "online", version: "17.8.2", current: true, active: 4, max: 6, cpu: 69, mem: 64, jobs7d: [28, 35, 32, 41, 46, 12, 18], tags: ["ios", "macos", "xcode16"], contactSec: 5, queueSec: 18.2 },
  { id: "rnr-06", name: "docker-autoscale-02", region: "ap-northeast-2b", executor: "docker+machine", status: "online", version: "17.6.1", current: false, active: 9, max: 16, cpu: 54, mem: 49, jobs7d: [82, 91, 88, 102, 114, 34, 41], tags: ["docker", "general"], contactSec: 6, queueSec: 6.4 },
  { id: "rnr-07", name: "shell-infra-ops-01", region: "ap-northeast-2a", executor: "shell", status: "paused", version: "17.5.3", current: false, active: 0, max: 4, cpu: 8, mem: 24, jobs7d: [18, 22, 16, 21, 14, 2, 0], tags: ["terraform", "ops-restricted"], contactSec: 12, queueSec: 2.1 },
  { id: "rnr-08", name: "docker-legacy-build-03", region: "idc-pangyo-02", executor: "docker+machine", status: "offline", version: "17.4.0", current: false, active: 0, max: 10, cpu: 0, mem: 0, jobs7d: [48, 42, 39, 12, 0, 0, 0], tags: ["legacy", "java8"], contactSec: 18420, queueSec: 0 },
];

export const EXECUTOR_LABEL = {
  kubernetes: "Kubernetes",
  "docker+machine": "Docker Machine",
  shell: "Shell",
  "macos-vm": "macOS VM",
};

export const INCIDENTS = [
  {
    id: "INC-2026-114", title: "Gitaly-02 스토리지 노드 읽기 지연 급증 (p99 1.8초 초과)", severity: "S1", status: "investigating",
    service: "Gitaly Cluster", owner: "강태훈", ownerRole: "SRE 온콜", minutesAgo: 27, group: "backend",
    impact: "backend 그룹의 git clone과 CI fetch가 느려졌습니다. 요청의 약 18%가 영향을 받습니다.",
    summary: "대규모 리팩토링 브랜치의 동시 CI 체크아웃과 야간 GC 작업이 겹치며 Gitaly-02의 NVMe IOPS가 포화됐습니다. 트래픽을 Gitaly-01/03으로 일부 우회하고 git-pack 동시성 상한을 조정하고 있습니다.",
    timeline: [
      { minutesAgo: 27, actor: "Prometheus Alert", message: "Gitaly-02 p99 RPC 지연 1,840ms, 임계치 초과 경보 발송" },
      { minutesAgo: 24, actor: "강태훈", message: "온콜 인지, 장애 대응 채널 #inc-114 개설" },
      { minutesAgo: 15, actor: "이준호", message: "야간 git-repack cron 일시 중지, 읽기 트래픽 40% 분산 적용" },
      { minutesAgo: 6, actor: "강태훈", message: "p99 지연 1.8초 → 640ms 하강 추세 확인, 안정화 지켜보는 중" },
    ],
  },
  {
    id: "INC-2026-113", title: "Container Registry 태그 삭제 가비지 컬렉션 지연", severity: "S2", status: "mitigated",
    service: "Container Registry", owner: "김지원", ownerRole: "인프라 리드", minutesAgo: 465, durationMin: 58,
    impact: "이미지 푸시는 정상이지만 만료 태그 자동 정리가 밀려 있습니다.",
    summary: "메타데이터 DB 커넥션 풀이 상한에 닿아 온라인 GC 워커가 재시도 루프에 들어갔습니다. 풀을 64에서 128로 늘린 뒤 처리 속도가 돌아왔습니다.",
    timeline: [
      { minutesAgo: 465, actor: "Registry Monitor", message: "Online GC 백로그 12,000건 초과 감지" },
      { minutesAgo: 447, actor: "김지원", message: "PostgreSQL 레지스트리 커넥션 풀 증설 배포" },
      { minutesAgo: 407, actor: "김지원", message: "백로그 정상 소진 확인, 완화 상태로 전환" },
    ],
  },
  {
    id: "INC-2026-112", title: "macOS M3 러너 Xcode 시뮬레이터 디스크 부족", severity: "S3", status: "resolved",
    service: "CI Runner Fleet", owner: "한지윤", ownerRole: "모바일팀", minutesAgo: 3 * 1440 + 730, durationMin: 31,
    impact: "ios-app UI 테스트 잡 3건이 실패했습니다.",
    summary: "DerivedData 캐시 정리 스크립트를 실행하고 7일 자동 TTL 정책을 적용해 해결했습니다.",
    timeline: [
      { minutesAgo: 3 * 1440 + 730, actor: "CI Bot", message: "macos-m3-arm64-01 디스크 사용률 96% 경고" },
      { minutesAgo: 3 * 1440 + 699, actor: "한지윤", message: "DerivedData 148GB 정리, 자동 크론 등록 완료" },
    ],
  },
  {
    id: "INC-2026-111", title: "SSO OIDC IdP 인증서 갱신 중 간헐적 502 응답", severity: "S2", status: "resolved",
    service: "GitLab Web / Auth", owner: "오현우", ownerRole: "보안팀", minutesAgo: 8 * 1440 + 220, durationMin: 18,
    impact: "신규 웹 로그인이 약 4분간 재시도가 필요했습니다. 기존 세션과 SSH는 영향이 없었습니다.",
    summary: "JWKS 캐시 TTL이 끝나기 전에 강제로 다시 불러와 바로 정상화했습니다.",
    timeline: [
      { minutesAgo: 8 * 1440 + 220, actor: "Auth Gateway", message: "OIDC 서명 검증 실패율 8% 감지" },
      { minutesAgo: 8 * 1440 + 202, actor: "오현우", message: "JWKS 캐시 플러시, 정상 로그인 확인" },
    ],
  },
];

export const SERVICES = (() => {
  const days = (degraded, outage = []) => Array.from({ length: 90 }, (_, i) => (outage.includes(i) ? 2 : degraded.includes(i) ? 1 : 0));
  return [
    { name: "GitLab Web & API", tier: "Core", uptime: 99.98, latency: 42, days: days([81]) },
    { name: "Gitaly Storage Cluster", tier: "Core", uptime: 99.91, latency: 128, days: days([34, 89]) },
    { name: "CI/CD Runner Fleet", tier: "Compute", uptime: 99.95, latency: 64, days: days([52, 86]) },
    { name: "Container Registry", tier: "Storage", uptime: 99.96, latency: 55, days: days([88]) },
    { name: "GitLab Pages CDN", tier: "Edge", uptime: 100, latency: 19, days: days([]) },
    { name: "Geo DR Mirror (Tokyo)", tier: "DR", uptime: 99.99, latency: 38, days: days([17]) },
  ];
})();

export const MTTR = [
  { label: "6월", mttr: 52, incidents: 6 },
  { label: "7월", mttr: 44, incidents: 5 },
  { label: "8월", mttr: 39, incidents: 4 },
  { label: "9월", mttr: 34, incidents: 5 },
  { label: "10월", mttr: 29, incidents: 3 },
  { label: "11월", mttr: 26, incidents: 4 },
];

export const CLUSTER = {
  cpu: 64, mem: 71, disk: 61, iops: 84, pgPool: 58, redisMem: 49, network: 1420, sidekiq: 4,
  nodes: [
    { name: "gitlab-web-01..03", role: "Web, API, Sidekiq", status: "healthy", cpu: 52, mem: 64, disk: 41 },
    { name: "gitaly-01 / 03", role: "Git RPC 스토리지", status: "healthy", cpu: 61, mem: 68, disk: 62 },
    { name: "gitaly-02", role: "Git RPC 스토리지", status: "critical", cpu: 89, mem: 86, disk: 74 },
    { name: "pg-patroni-primary", role: "PostgreSQL 16.4 HA", status: "healthy", cpu: 48, mem: 73, disk: 58 },
    { name: "redis-sentinel-cluster", role: "캐시, 잡 큐", status: "healthy", cpu: 34, mem: 49, disk: 28 },
    { name: "registry-meta-01..02", role: "Container Registry", status: "degraded", cpu: 67, mem: 76, disk: 66 },
  ],
};

export const CONTRIBUTORS = [
  { name: "박서연", commitsWeek: 46, commits4w: 164, streak: 24, reviewsWeek: 18, added: 4820, removed: 2140, project: "frontend/web-console" },
  { name: "이준호", commitsWeek: 41, commits4w: 152, streak: 19, reviewsWeek: 24, added: 3690, removed: 1840, project: "platform/gateway-api" },
  { name: "김도현", commitsWeek: 37, commits4w: 138, streak: 15, reviewsWeek: 14, added: 4120, removed: 1510, project: "backend/payment-service" },
  { name: "최민지", commitsWeek: 32, commits4w: 121, streak: 11, reviewsWeek: 21, added: 2980, removed: 1290, project: "backend/order-service" },
  { name: "정우성", commitsWeek: 29, commits4w: 115, streak: 14, reviewsWeek: 9, added: 5340, removed: 980, project: "data/feature-store" },
  { name: "한지윤", commitsWeek: 26, commits4w: 102, streak: 9, reviewsWeek: 16, added: 3410, removed: 1620, project: "mobile/ios-app" },
  { name: "강태훈", commitsWeek: 24, commits4w: 96, streak: 12, reviewsWeek: 19, added: 1940, removed: 1120, project: "infra/terraform-modules" },
  { name: "윤재혁", commitsWeek: 21, commits4w: 88, streak: 7, reviewsWeek: 11, added: 2780, removed: 1450, project: "backend/search-indexer" },
  { name: "오현우", commitsWeek: 19, commits4w: 79, streak: 8, reviewsWeek: 15, added: 1620, removed: 890, project: "platform/auth-service" },
  { name: "송하은", commitsWeek: 17, commits4w: 74, streak: 10, reviewsWeek: 13, added: 2410, removed: 1760, project: "frontend/design-system" },
];

export const COMMITS = [
  { sha: "8f3c91a", message: "feat: 토스페이먼츠 멱등성 키 검증 및 재시도 백오프 적용", project: "backend/payment-service", author: "김도현", branch: "main", minutesAgo: 7, added: 184, removed: 42, verified: true },
  { sha: "c41b02e", message: "perf: 대시보드 번들 코드 스플리팅 및 차트 지연 로딩", project: "frontend/web-console", author: "박서연", branch: "perf/split-charts", minutesAgo: 12, added: 96, removed: 138, verified: true },
  { sha: "2a9e5f1", message: "fix: gRPC keepalive 타임아웃 조정 및 서킷브레이커 메트릭 추가", project: "platform/gateway-api", author: "이준호", branch: "main", minutesAgo: 19, added: 72, removed: 18, verified: true },
  { sha: "9d1044b", message: "chore: 주문 취소 이벤트 Kafka 컨슈머 파티션 리밸런싱", project: "backend/order-service", author: "최민지", branch: "release/v2.14", minutesAgo: 36, added: 112, removed: 64, verified: true },
  { sha: "5e7b2a9", message: "feat: 실시간 추천 피처 벡터 캐싱 파이프라인", project: "data/feature-store", author: "정우성", branch: "feat/vector-ranker", minutesAgo: 54, added: 428, removed: 51, verified: false },
  { sha: "f12d880", message: "release: iOS 4.18.0 TestFlight 자동 배포 및 dSYM 업로드", project: "mobile/ios-app", author: "한지윤", branch: "main", minutesAgo: 81, added: 34, removed: 12, verified: true },
  { sha: "3c8e7a0", message: "infra: 서울 리전 EKS 노드그룹 Karpenter 프로비저너 업그레이드", project: "infra/terraform-modules", author: "강태훈", branch: "main", minutesAgo: 109, added: 215, removed: 140, verified: true },
];

export const MRS = [
  { iid: 1482, title: "feat: 결제 정산 배치 파티셔닝 및 Dead Letter Queue 도입", project: "backend/payment-service", author: "김도현", reviewer: "최민지", status: "open", pipeline: "success", added: 412, removed: 128, comments: 9, ageHours: 52, approvals: 1, required: 2, labels: ["priority::high", "payments"], source: "feat/settlement-dlq", target: "main", summary: "일 정산 배치 지연을 없애기 위해 PG사별로 파티션을 나누고, 실패 건을 DLQ로 격리해 재처리합니다." },
  { iid: 1479, title: "perf: 디자인 시스템 데이터 테이블 가상 스크롤 적용", project: "frontend/design-system", author: "송하은", reviewer: "박서연", status: "approved", pipeline: "success", added: 286, removed: 94, comments: 5, ageHours: 14, approvals: 2, required: 2, labels: ["performance", "ui"], source: "perf/virtual-table", target: "main", summary: "10,000행 이상 테이블에서 프레임 드롭을 18fps에서 60fps로 개선합니다." },
  { iid: 1476, title: "security: Gitaly mTLS 인증서 자동 로테이션 헬름 차트 반영", project: "platform/k8s-manifests", author: "오현우", reviewer: "강태훈", status: "open", pipeline: "running", added: 148, removed: 32, comments: 4, ageHours: 8, approvals: 1, required: 2, labels: ["security", "infra"], source: "sec/gitaly-mtls", target: "main", summary: "cert-manager로 Gitaly 내부 RPC용 mTLS 인증서를 30일 주기로 자동 갱신합니다." },
  { iid: 1471, title: "refactor: 레거시 검색 쿼리 파서 Rust nom v8 마이그레이션", project: "backend/search-indexer", author: "윤재혁", reviewer: "이준호", status: "open", pipeline: "failed", added: 894, removed: 712, comments: 16, ageHours: 96, approvals: 0, required: 2, labels: ["refactor", "rust"], source: "refactor/nom-v8", target: "main", summary: "한글 형태소 복합 쿼리 파싱 속도를 2.4배 높이기 위해 파서 엔진을 교체합니다." },
  { iid: 1468, title: "feat: 실시간 이상거래 탐지 ML 피처 파이프라인 추가", project: "data/feature-store", author: "정우성", reviewer: "김도현", status: "draft", pipeline: "failed", added: 632, removed: 48, comments: 3, ageHours: 78, approvals: 0, required: 2, labels: ["ml", "wip"], source: "feat/fds-features", target: "main", summary: "실시간 Kafka 스트림에서 5분 윈도우 집계 피처를 만들어 Redis에 적재합니다." },
  { iid: 1465, title: "fix: iOS SwiftUI 네비게이션 스택 메모리 누수 패치", project: "mobile/ios-app", author: "한지윤", reviewer: "박서연", status: "merged", pipeline: "success", added: 74, removed: 61, comments: 6, ageHours: 22, approvals: 2, required: 2, labels: ["bug", "mobile"], source: "fix/nav-leak", target: "main", summary: "상품 상세에서 결제로 넘어갈 때 생기는 클로저 강한 참조 순환을 해제합니다." },
  { iid: 1461, title: "chore: GitLab CI 공통 보안 스캐너 템플릿 v3.2 배포", project: "infra/ci-templates", author: "이준호", reviewer: "오현우", status: "merged", pipeline: "success", added: 124, removed: 82, comments: 7, ageHours: 36, approvals: 2, required: 2, labels: ["ci-cd", "security"], source: "chore/scanner-v32", target: "main", summary: "18개 저장소가 참조하는 공통 Trivy, Semgrep 템플릿을 최신 규칙셋으로 갱신합니다." },
];

export const THROUGHPUT = [
  { label: "10/19", opened: 64, merged: 58, lead: 19.4 },
  { label: "10/26", opened: 69, merged: 66, lead: 17.8 },
  { label: "11/02", opened: 74, merged: 71, lead: 16.2 },
  { label: "11/09", opened: 68, merged: 64, lead: 18.1 },
  { label: "11/16", opened: 81, merged: 79, lead: 14.9 },
  { label: "11/23", opened: 82, merged: 84, lead: 13.6 },
];

export const PROJECTS = [
  { id: 201, name: "web-console", path: "frontend/web-console", desc: "운영 콘솔과 고객 관리 포털", lang: "TypeScript", visibility: "private", stars: 54, openMRs: 7, openIssues: 24, success30d: 97.4, avgMin: 5.2, commits30d: 214, weekly: [42, 48, 51, 46, 58, 62, 55, 64], storage: { repository: 640, artifacts: 18400, registry: 26800, packages: 3200, lfs: 280 }, vulns: { critical: 0, high: 1, medium: 4, low: 9 }, maintainers: ["박서연", "송하은"], activeMin: 4 },
  { id: 202, name: "payment-service", path: "backend/payment-service", desc: "결제 승인, 환불, 정산과 PG 연동", lang: "Kotlin", visibility: "private", stars: 41, openMRs: 5, openIssues: 18, success30d: 93.8, avgMin: 8.6, commits30d: 186, weekly: [38, 41, 44, 52, 47, 49, 43, 51], storage: { repository: 890, artifacts: 24200, registry: 31500, packages: 4100, lfs: 120 }, vulns: { critical: 0, high: 2, medium: 5, low: 11 }, maintainers: ["김도현", "최민지"], activeMin: 7 },
  { id: 203, name: "gateway-api", path: "platform/gateway-api", desc: "엣지 API 게이트웨이, 라우팅과 속도 제한", lang: "Go", visibility: "internal", stars: 68, openMRs: 3, openIssues: 11, success30d: 99.1, avgMin: 4.4, commits30d: 162, weekly: [34, 39, 36, 42, 45, 38, 44, 49], storage: { repository: 420, artifacts: 9600, registry: 19200, packages: 620, lfs: 40 }, vulns: { critical: 0, high: 0, medium: 2, low: 5 }, maintainers: ["이준호", "강태훈"], activeMin: 18 },
  { id: 204, name: "order-service", path: "backend/order-service", desc: "주문 생성, 취소, 재고 차감 오케스트레이션", lang: "Java", visibility: "private", stars: 35, openMRs: 6, openIssues: 29, success30d: 96.2, avgMin: 7.4, commits30d: 158, weekly: [31, 35, 40, 38, 44, 41, 39, 46], storage: { repository: 1120, artifacts: 28900, registry: 34200, packages: 5400, lfs: 190 }, vulns: { critical: 0, high: 1, medium: 6, low: 14 }, maintainers: ["최민지", "김도현"], activeMin: 34 },
  { id: 205, name: "feature-store", path: "data/feature-store", desc: "추천, 이상거래 탐지용 ML 피처 스토어", lang: "Python", visibility: "private", stars: 47, openMRs: 4, openIssues: 15, success30d: 91.5, avgMin: 11.2, commits30d: 144, weekly: [28, 33, 29, 36, 41, 37, 42, 39], storage: { repository: 540, artifacts: 32400, registry: 41800, packages: 1800, lfs: 12400 }, vulns: { critical: 1, high: 2, medium: 7, low: 8 }, maintainers: ["정우성"], activeMin: 52 },
  { id: 206, name: "ios-app", path: "mobile/ios-app", desc: "iOS 고객용 앱 (SwiftUI, TCA)", lang: "Swift", visibility: "private", stars: 39, openMRs: 5, openIssues: 21, success30d: 95.8, avgMin: 12.6, commits30d: 138, weekly: [26, 31, 34, 30, 38, 35, 33, 41], storage: { repository: 1480, artifacts: 44600, registry: 0, packages: 2200, lfs: 28600 }, vulns: { critical: 0, high: 0, medium: 3, low: 6 }, maintainers: ["한지윤"], activeMin: 78 },
  { id: 207, name: "terraform-modules", path: "infra/terraform-modules", desc: "멀티리전 클라우드 인프라 IaC 모듈", lang: "HCL", visibility: "private", stars: 52, openMRs: 2, openIssues: 8, success30d: 98.9, avgMin: 3.3, commits30d: 112, weekly: [22, 26, 24, 29, 31, 27, 28, 33], storage: { repository: 280, artifacts: 4200, registry: 0, packages: 120, lfs: 0 }, vulns: { critical: 0, high: 0, medium: 1, low: 2 }, maintainers: ["강태훈", "이준호"], activeMin: 105 },
  { id: 208, name: "search-indexer", path: "backend/search-indexer", desc: "한글 형태소 검색 인덱싱 엔진", lang: "Rust", visibility: "internal", stars: 63, openMRs: 3, openIssues: 9, success30d: 94.6, avgMin: 9.1, commits30d: 108, weekly: [21, 24, 28, 25, 30, 27, 31, 28], storage: { repository: 490, artifacts: 14800, registry: 16400, packages: 900, lfs: 160 }, vulns: { critical: 0, high: 1, medium: 2, low: 4 }, maintainers: ["윤재혁"], activeMin: 142 },
  { id: 209, name: "auth-service", path: "platform/auth-service", desc: "SSO/OIDC 통합 인증과 세션 권한 게이트웨이", lang: "Go", visibility: "private", stars: 44, openMRs: 2, openIssues: 6, success30d: 99.4, avgMin: 3.9, commits30d: 96, weekly: [19, 22, 24, 21, 26, 23, 25, 29], storage: { repository: 310, artifacts: 8400, registry: 14200, packages: 450, lfs: 20 }, vulns: { critical: 0, high: 0, medium: 1, low: 3 }, maintainers: ["오현우", "이준호"], activeMin: 185 },
  { id: 210, name: "design-system", path: "frontend/design-system", desc: "UI 컴포넌트 라이브러리와 디자인 토큰", lang: "TypeScript", visibility: "public", stars: 128, openMRs: 4, openIssues: 12, success30d: 98.7, avgMin: 4.1, commits30d: 124, weekly: [24, 28, 32, 29, 35, 31, 34, 36], storage: { repository: 390, artifacts: 11200, registry: 6800, packages: 4800, lfs: 420 }, vulns: { critical: 0, high: 0, medium: 2, low: 5 }, maintainers: ["송하은", "박서연"], activeMin: 210 },
  { id: 211, name: "ci-templates", path: "infra/ci-templates", desc: "표준 CI/CD 파이프라인과 보안 스캐너 템플릿", lang: "YAML", visibility: "internal", stars: 76, openMRs: 1, openIssues: 4, success30d: 99.8, avgMin: 1.8, commits30d: 64, weekly: [12, 14, 16, 15, 18, 14, 19, 17], storage: { repository: 95, artifacts: 1200, registry: 0, packages: 0, lfs: 0 }, vulns: { critical: 0, high: 0, medium: 0, low: 1 }, maintainers: ["이준호", "강태훈"], activeMin: 320 },
  { id: 212, name: "android-app", path: "mobile/android-app", desc: "Android 고객용 앱 (Jetpack Compose)", lang: "Kotlin", visibility: "private", stars: 34, openMRs: 4, openIssues: 17, success30d: 96.4, avgMin: 10.4, commits30d: 129, weekly: [25, 29, 31, 28, 34, 33, 36, 38], storage: { repository: 1240, artifacts: 36800, registry: 0, packages: 3100, lfs: 19400 }, vulns: { critical: 0, high: 1, medium: 3, low: 7 }, maintainers: ["한지윤"], activeMin: 380 },
];

export const STORAGE_KINDS = [
  { key: "repository", label: "저장소", color: "var(--cat-1)" },
  { key: "artifacts", label: "CI 아티팩트", color: "var(--cat-2)" },
  { key: "registry", label: "컨테이너", color: "var(--cat-3)" },
  { key: "packages", label: "패키지", color: "var(--cat-4)" },
  { key: "lfs", label: "LFS", color: "var(--cat-5)" },
];

export const USERS = [
  { name: "김지원", role: "Owner", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2023-03-02", projects: 19 },
  { name: "박서연", role: "Maintainer", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2023-07-10", projects: 8 },
  { name: "이준호", role: "Owner", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2022-11-14", projects: 16 },
  { name: "김도현", role: "Maintainer", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2024-01-15", projects: 6 },
  { name: "최민지", role: "Maintainer", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2023-05-22", projects: 7 },
  { name: "정우성", role: "Developer", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2024-04-01", projects: 5 },
  { name: "오현우", role: "Owner", status: "active", twoFactor: true, lastActiveDays: 0, joined: "2023-09-04", projects: 14 },
  { name: "신예린", role: "Developer", status: "new", twoFactor: true, lastActiveDays: 1, joined: "2026-11-18", projects: 3 },
  { name: "배성민", role: "Developer", status: "new", twoFactor: false, lastActiveDays: 2, joined: "2026-11-25", projects: 2 },
  { name: "임현석", role: "Developer", status: "leaving", twoFactor: true, lastActiveDays: 4, joined: "2023-02-06", projects: 5 },
  { name: "조수빈", role: "Reporter", status: "blocked", twoFactor: false, lastActiveDays: 38, joined: "2025-08-11", projects: 1, dept: "외주협력사" },
  { name: "류다은", role: "Developer", status: "pending", twoFactor: false, lastActiveDays: 0, joined: "2026-11-29", projects: 0 },
];

export const ACCESS = [
  { id: "REQ-904", requester: "김도현", target: "platform/k8s-manifests", from: "Developer", to: "Maintainer", reason: "결제 서비스 신규 카나리 배포 매니페스트를 직접 승인하고 롤백할 권한이 필요합니다.", twoPerson: true, approvals: 1, status: "pending", minutesAgo: 120, expiresDays: 14 },
  { id: "REQ-903", requester: "신예린", target: "frontend/design-system", from: "Reporter", to: "Developer", reason: "신규 입사 온보딩. 디자인 토큰 컴포넌트 MR 작성 권한.", twoPerson: false, approvals: 0, status: "pending", minutesAgo: 300 },
  { id: "REQ-902", requester: "정우성", target: "infra/ci-templates", from: "Developer", to: "Owner", reason: "GPU 러너 전용 CI 템플릿의 배포 변수를 관리해야 합니다.", twoPerson: true, approvals: 0, status: "pending", minutesAgo: 1500, expiresDays: 7 },
  { id: "REQ-899", requester: "한지윤", target: "mobile/ios-app", from: "Developer", to: "Maintainer", reason: "iOS 릴리즈 브랜치 보호 규칙과 Fastlane 시크릿 관리.", twoPerson: true, approvals: 2, status: "approved", minutesAgo: 4320 },
];

export const VULNS = [
  { id: "VULN-412", cve: "CVE-2026-4120", title: "urllib3 프록시 리다이렉트 시 Authorization 토큰 노출", severity: "critical", scanner: "Dependency", project: "data/feature-store", pkg: "urllib3 2.0.4", days: 1, status: "open" },
  { id: "VULN-411", cve: "CVE-2026-3891", title: "Spring WebFlux 요청 헤더 파싱 메모리 소진 (DoS)", severity: "high", scanner: "Dependency", project: "backend/payment-service", pkg: "spring-webflux 6.1.8", days: 3, status: "in-review" },
  { id: "VULN-410", cve: "CWE-798", title: "스테이징 테스트 픽스처에서 AWS 임시 키 패턴 탐지", severity: "high", scanner: "Secret", project: "backend/payment-service", pkg: "src/test/fixtures.kt", days: 2, status: "open" },
  { id: "VULN-409", cve: "CVE-2026-3412", title: "Alpine OpenSSL 3.1.4 원격 인증서 체인 검증 취약점", severity: "high", scanner: "Container", project: "data/feature-store", pkg: "openssl 3.1.4-r1", days: 5, status: "open" },
  { id: "VULN-408", cve: "CWE-79", title: "마크다운 미리보기 HTML Sanitizer 우회 가능성", severity: "high", scanner: "SAST", project: "frontend/web-console", pkg: "components/MarkdownView.tsx", days: 4, status: "in-review" },
  { id: "VULN-407", cve: "CVE-2026-2988", title: "Netty HTTP/2 Rapid Reset 회귀 패치 누락", severity: "medium", scanner: "Dependency", project: "backend/order-service", pkg: "netty-codec-http2 4.1.104", days: 8, status: "open" },
  { id: "VULN-406", cve: "CWE-200", title: "GraphQL 에러 스택트레이스가 스테이징 응답에 노출", severity: "medium", scanner: "DAST", project: "platform/gateway-api", pkg: "graphql/handler.go", days: 11, status: "resolved" },
];

export const AUDIT = [
  { id: 8812, minutesAgo: 6, actor: "강태훈", role: "SRE", category: "runner", action: "Gitaly 읽기 트래픽 분산", target: "gitaly-02 → gitaly-01/03", ip: "10.24.18.42", ok: true },
  { id: 8811, minutesAgo: 41, actor: "오현우", role: "Owner", category: "security", action: "MR 승인 정책 강화", target: "platform/auth-service (2인 필수)", ip: "10.24.12.19", ok: true },
  { id: 8810, minutesAgo: 75, actor: "김지원", role: "Owner", category: "permission", action: "임시 Maintainer 연장", target: "한지윤, mobile/ios-app (+14일)", ip: "10.24.10.08", ok: true },
  { id: 8809, minutesAgo: 188, actor: "unknown_bot", role: "External", category: "auth", action: "Personal Access Token 인증 실패 5회", target: "API /v4/projects", ip: "185.220.101.44", ok: false },
  { id: 8808, minutesAgo: 344, actor: "이준호", role: "Owner", category: "system", action: "CI 아티팩트 기본 보존 기간 변경", target: "인스턴스 전역 (30일 → 14일)", ip: "10.24.10.14", ok: true },
  { id: 8807, minutesAgo: 451, actor: "김지원", role: "Owner", category: "system", action: "레지스트리 DB 풀 확장", target: "registry-pg-pool (64 → 128)", ip: "10.24.10.08", ok: true },
  { id: 8806, minutesAgo: 597, actor: "최민지", role: "Maintainer", category: "pipeline", action: "프로덕션 배포 보호 태그 실행", target: "backend/order-service v2.14.0", ip: "10.24.31.77", ok: true },
];

export const AUDIT_LABEL = { auth: "인증", permission: "권한", runner: "러너", pipeline: "파이프라인", security: "보안", system: "시스템" };

export const CLEANUP = [
  { id: "CLN-01", project: "mobile/ios-app", kind: "CI 아티팩트", sizeMb: 28400, ageDays: 45, cleaned: false },
  { id: "CLN-02", project: "data/feature-store", kind: "컨테이너 태그", sizeMb: 24600, ageDays: 62, cleaned: false },
  { id: "CLN-03", project: "backend/order-service", kind: "CI 아티팩트", sizeMb: 19200, ageDays: 38, cleaned: false },
  { id: "CLN-04", project: "mobile/android-app", kind: "미사용 LFS", sizeMb: 14800, ageDays: 90, cleaned: false },
  { id: "CLN-05", project: "frontend/web-console", kind: "컨테이너 태그", sizeMb: 12100, ageDays: 34, cleaned: false },
  { id: "CLN-06", project: "backend/payment-service", kind: "오래된 패키지", sizeMb: 8900, ageDays: 75, cleaned: false },
];

export const STORAGE_TREND = [
  { label: "6월", repo: 512, artifacts: 410, registry: 620, other: 185 },
  { label: "7월", repo: 548, artifacts: 465, registry: 688, other: 204 },
  { label: "8월", repo: 580, artifacts: 512, registry: 742, other: 219 },
  { label: "9월", repo: 618, artifacts: 548, registry: 810, other: 235 },
  { label: "10월", repo: 649, artifacts: 582, registry: 874, other: 248 },
  { label: "11월", repo: 684, artifacts: 615, registry: 938, other: 266 },
];

export const UPGRADE = [
  {
    version: "17.11.7", kind: "경유", released: "2026-06-11",
    notes: "필수 경유 버전입니다. 배치 백그라운드 마이그레이션이 100% 끝난 뒤 다음 단계로 넘어갑니다.",
    highlights: ["CI/CD 카탈로그 GA", "레지스트리 메타데이터 DB 기본 활성화", "Gitaly cgroups v2 격리"],
    checklist: [
      { id: "17.11-1", label: "PostgreSQL, Gitaly 볼륨 전체 스냅샷 백업", done: true },
      { id: "17.11-2", label: "배치 백그라운드 마이그레이션 큐 비움 확인", done: true },
      { id: "17.11-3", label: "스테이징 클러스터 17.11.7 무중단 리허설", done: true },
    ],
  },
  {
    version: "18.2.8", kind: "경유", released: "2026-08-20",
    notes: "메이저 필수 경유 버전입니다. 구 러너 등록 토큰이 제거되고 PostgreSQL 16이 필수가 됩니다.",
    highlights: ["러너 인증 토큰 전환 필수", "PostgreSQL 16.4 필수화", "only/except 키워드 경고"],
    checklist: [
      { id: "18.2-1", label: "구 등록 토큰을 쓰는 러너 3대를 인증 토큰으로 재등록", done: true },
      { id: "18.2-2", label: "7개 저장소 .gitlab-ci.yml의 only/except를 rules로 전환", done: false },
      { id: "18.2-3", label: "무중단 롤링 업그레이드 실행과 헬스체크", done: false },
    ],
  },
  {
    version: "18.5.2", kind: "목표", released: "2026-10-22",
    notes: "최종 목표 버전입니다. 업그레이드 직후 러너 전체를 18.5.x로 롤링 업데이트합니다.",
    highlights: ["MR 승인 정책 v2", "Trivy 컨테이너 스캔 속도 2배", "Geo 복제 지연 대시보드"],
    checklist: [
      { id: "18.5-1", label: "GitLab 코어 18.5.2 패키지 롤링 배포", done: false },
      { id: "18.5-2", label: "Kubernetes, macOS 러너 18.5.x 동기화", done: false },
      { id: "18.5-3", label: "스모크 테스트(로그인, Push, CI, Registry)와 공지", done: false },
    ],
  },
];

export const ACTIVITIES = [
  { tone: "crit", actor: "강태훈", title: "S1 Gitaly-02 지연에 트래픽 분산 적용", target: "INC-2026-114", minutesAgo: 6, link: "infra" },
  { tone: "good", actor: "이준호", title: "프로덕션 카나리 100% 배포 완료", target: "platform/gateway-api", minutesAgo: 18, link: "pipelines" },
  { tone: "run", actor: "박서연", title: "MR !1479 디자인 시스템 가상 스크롤 승인", target: "frontend/design-system", minutesAgo: 29, link: "code" },
  { tone: "crit", actor: "오현우", title: "CVE-2026-4120 정책 게이트 차단", target: "data/feature-store", minutesAgo: 52, link: "security" },
  { tone: "good", actor: "김지원", title: "임시 Maintainer 권한 14일 연장 승인", target: "mobile/ios-app", minutesAgo: 74, link: "security" },
];

export const TEAMS = [
  { team: "플랫폼·SRE팀", members: 11, deploys: 31, failPct: 2.1, leadHr: 9.2, mix: { feat: 36, fix: 18, refactor: 16, infra: 30 } },
  { team: "프론트엔드팀", members: 12, deploys: 28, failPct: 3.4, leadHr: 11.4, mix: { feat: 58, fix: 19, refactor: 18, infra: 5 } },
  { team: "결제플랫폼팀", members: 9, deploys: 19, failPct: 4.8, leadHr: 14.8, mix: { feat: 48, fix: 29, refactor: 15, infra: 8 } },
  { team: "커머스백엔드팀", members: 14, deploys: 22, failPct: 5.2, leadHr: 16.5, mix: { feat: 44, fix: 34, refactor: 14, infra: 8 } },
  { team: "데이터·ML팀", members: 10, deploys: 14, failPct: 7.4, leadHr: 21.2, mix: { feat: 52, fix: 24, refactor: 10, infra: 14 } },
  { team: "모바일팀", members: 10, deploys: 8, failPct: 3.9, leadHr: 18.0, mix: { feat: 54, fix: 26, refactor: 16, infra: 4 } },
];

export const MIX_KINDS = [
  { key: "feat", label: "기능", color: "var(--cat-1)" },
  { key: "fix", label: "수정", color: "var(--cat-2)" },
  { key: "refactor", label: "리팩터링", color: "var(--cat-3)" },
  { key: "infra", label: "인프라", color: "var(--cat-4)" },
];

export const BUS = [
  { project: "data/feature-store", owner: "정우성", share: 86, contributors: 2, level: "high", note: "최근 6개월 핵심 피처 서빙 커밋의 86%가 한 사람에게 몰려 있습니다. 교차 리뷰와 페어링을 권합니다." },
  { project: "backend/search-indexer", owner: "윤재혁", share: 81, contributors: 2, level: "high", note: "형태소 파서 코어를 유지보수하는 사람이 한 명뿐입니다. 부재 시 긴급 수정이 늦어질 수 있습니다." },
  { project: "mobile/ios-app", owner: "한지윤", share: 68, contributors: 3, level: "medium", note: "릴리즈 자동화와 서명 파이프라인 권한이 리드 한 명에게 치우쳐 있습니다." },
];

// DORA 네 가지 지표. series는 최근 12주.
export const DORA = [
  { key: "freq", label: "배포 빈도", value: "18.4", unit: "회/일", delta: "+2.1", good: true, grade: "엘리트", series: [11.2, 12.4, 12.1, 13.6, 13.0, 14.8, 15.2, 14.9, 16.3, 16.0, 17.6, 18.4] },
  { key: "lead", label: "변경 리드타임", value: "13.6", unit: "시간", delta: "-4.5", good: true, grade: "상위", series: [24.1, 22.8, 23.4, 21.0, 20.2, 19.4, 17.8, 16.2, 18.1, 14.9, 14.2, 13.6] },
  { key: "cfr", label: "변경 실패율", value: "4.2", unit: "%", delta: "-0.6", good: true, grade: "엘리트", series: [6.8, 6.1, 6.4, 5.9, 5.2, 5.6, 5.0, 4.8, 5.1, 4.6, 4.4, 4.2] },
  { key: "mttr", label: "복구 시간", value: "26", unit: "분", delta: "-3", good: true, grade: "엘리트", series: [52, 49, 46, 44, 41, 39, 36, 34, 31, 29, 28, 26] },
];

// ---------- dash4: 변경 하나가 운영에 닿기까지 ----------
// kind: work는 누군가 일하는 시간, wait는 누군가를 기다리는 시간.
export const STREAM = [
  { key: "code", label: "작성", note: "첫 커밋부터 MR을 열기까지", kind: "work", hours: 9.4 },
  { key: "wait", label: "리뷰 대기", note: "MR을 열고 첫 리뷰가 달리기까지", kind: "wait", hours: 6.8 },
  { key: "review", label: "리뷰", note: "첫 리뷰부터 승인까지", kind: "work", hours: 4.9 },
  { key: "verify", label: "검증", note: "CI와 재작업", kind: "work", hours: 1.9 },
  { key: "ship", label: "배포 대기", note: "머지부터 운영 배포까지", kind: "wait", hours: 1.2 },
];

// 팀별 같은 다섯 단계(시간). 순서는 STREAM과 같다.
export const TEAM_STREAM = [
  { team: "플랫폼·SRE팀", hours: [7.1, 2.9, 3.2, 1.4, 0.6] },
  { team: "프론트엔드팀", hours: [8.2, 4.1, 4.3, 1.6, 0.9] },
  { team: "결제플랫폼팀", hours: [9.8, 6.6, 5.4, 2.1, 1.3] },
  { team: "커머스백엔드팀", hours: [10.4, 7.9, 5.2, 2.3, 1.2] },
  { team: "모바일팀", hours: [9.1, 8.4, 5.1, 1.8, 2.9] },
  { team: "데이터·ML팀", hours: [11.6, 11.2, 6.1, 2.4, 1.5] },
];

// 열려 있는 MR이 얼마나 묵었는지
export const AGING = [
  { label: "하루 안", count: 21 },
  { label: "1~3일", count: 14 },
  { label: "3~7일", count: 6 },
  { label: "7일 넘음", count: 3 },
];
