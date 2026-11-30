// 작은 SVG 차트들. 한 축, 얇은 표식, 실선 눈금. 글자는 잉크색이고 값은 말풍선과 표로도 읽을 수 있다.

import { esc, num, showTip, hideTip } from "./ui.js";
import * as D from "./data.js";

function niceTicks(max, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.500 ? 2.500 : norm <= 5 ? 5 : 10) * mag;
  const out = [];
  for (let v = 0; v <= max + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

// 인라인 스파크라인. 마지막 점만 찍는다.
export function spark(values, opts = {}) {
  const w = opts.w ?? 96;
  const h = opts.h ?? 28;
  const color = opts.color ?? "var(--ink)";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 4;
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (w - pad * 2), pad + (1 - (v - min) / span) * (h - pad * 2)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  const label = opts.label ? ` role="img" aria-label="${esc(opts.label)}"` : ' aria-hidden="true"';
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${label}><path d="${d}" fill="none" stroke="${color}" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.200" fill="${color}" stroke="var(--bg)" stroke-width="2"/></svg>`;
}

function tipRows(title, rows) {
  return `<b>${esc(title)}</b>${rows.map((r) => `<div class="tip-row"><span>${r.color ? `<i style="background:${r.color}"></i>` : ""}${esc(r.label)}</span><span>${esc(r.value)}</span></div>`).join("")}`;
}

function roundedTop(x, yTop, w, h, color) {
  if (h <= 0) return "";
  const r = Math.min(3, w / 2, h);
  return `<path d="M${x} ${yTop + h}V${yTop + r}q0 ${-r} ${r} ${-r}h${w - r * 2}q${r} 0 ${r} ${r}V${yTop + h}z" fill="${color}"/>`;
}

function columns(el, cfg) {
  const W = Math.max(260, el.clientWidth);
  const H = cfg.height ?? 220;
  const m = { l: 36, r: 6, t: 12, b: 26 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const n = cfg.data.length;
  const ticks = niceTicks(Math.max(...cfg.data.map((d) => Math.max(...cfg.series.map((s) => d[s.key])))), 4);
  const yMax = ticks[ticks.length - 1];
  const y = (v) => m.t + ih - (v / yMax) * ih;
  const band = iw / n;
  const k = cfg.series.length;
  const barW = Math.max(3, Math.min(22, (band - 14) / k - 2));
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.label)}">`;
  ticks.forEach((t) => {
    s += `<line class="${t === 0 ? "axis" : "grid"}" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${num(t)}</text>`;
  });
  s += `<rect class="hoverband" x="0" y="${m.t}" width="${band}" height="${ih}" fill="var(--ink)" opacity="0" rx="4"/>`;
  cfg.data.forEach((d, i) => {
    const cx = m.l + band * i + band / 2;
    const totalW = k * barW + (k - 1) * 2;
    cfg.series.forEach((se, j) => {
      const v = d[se.key];
      s += roundedTop(cx - totalW / 2 + j * (barW + 2), y(v), barW, (v / yMax) * ih, se.color);
    });
    s += `<text x="${cx}" y="${H - 7}" text-anchor="middle">${esc(d.label)}</text>`;
  });
  s += "</svg>";
  el.innerHTML = s;
  const svg = el.firstElementChild;
  const bandEl = svg.querySelector(".hoverband");
  svg.addEventListener("mousemove", (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left - m.l) / band)));
    bandEl.setAttribute("x", m.l + band * i);
    bandEl.setAttribute("opacity", "0.05");
    const d = cfg.data[i];
    showTip(tipRows(cfg.tipTitle ? cfg.tipTitle(d) : d.label, cfg.series.map((se) => ({ label: se.label, value: num(d[se.key]) + (cfg.unit || ""), color: se.color }))), e.clientX, e.clientY);
  });
  svg.addEventListener("mouseleave", () => {
    bandEl.setAttribute("opacity", "0");
    hideTip();
  });
}

// 요일 × 시간. 한 가지 잉크의 진하기로 많고 적음을 말한다.
function hourMap(el) {
  const W = Math.max(260, el.clientWidth);
  const left = 24;
  const gap = 2;
  const cw = (W - left - gap * 23) / 24;
  const ch = Math.min(24, Math.max(14, cw * 0.82));
  const H = 7 * (ch + gap) + 20;
  const max = Math.max(...D.HOURLY.flatMap((d) => d.hours));
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="요일과 시간대별 커밋 수">`;
  D.HOURLY.forEach((row, r) => {
    s += `<text x="0" y="${r * (ch + gap) + ch / 2 + 4}">${row.day}</text>`;
    row.hours.forEach((v, h) => {
      const ratio = v / max;
      const level = v === 0 ? 0 : ratio < 0.15 ? 1 : ratio < 0.4 ? 2 : ratio < 0.7 ? 3 : 4;
      s += `<rect x="${left + h * (cw + gap)}" y="${r * (ch + gap)}" width="${cw}" height="${ch}" rx="2.500" fill="var(--seq-${level})" data-tip="${row.day}요일 ${h}시\n커밋 ${v}건"/>`;
    });
  });
  [0, 6, 12, 18, 23].forEach((h) => {
    s += `<text x="${left + h * (cw + gap) + cw / 2}" y="${H - 4}" text-anchor="middle">${h}시</text>`;
  });
  s += "</svg>";
  el.innerHTML = s;
}

const REG = {
  throughput(el) {
    columns(el, {
      data: D.THROUGHPUT,
      series: [
        { key: "opened", label: "열림", color: "var(--seq-1)" },
        { key: "merged", label: "머지됨", color: "var(--ink)" },
      ],
      height: 220,
      label: "주마다 열리고 머지된 MR 수",
      unit: "건",
      tipTitle: (d) => `${d.label} 주`,
    });
  },
  hourly: hourMap,
};

const ro =
  typeof ResizeObserver !== "undefined"
    ? new ResizeObserver((entries) => {
        for (const e of entries) {
          const el = e.target;
          const w = Math.round(e.contentRect.width);
          if (el._w !== w && el._draw) {
            el._w = w;
            el._draw();
          }
        }
      })
    : null;

export function mountCharts(root, state) {
  root.querySelectorAll(".chart[data-chart]").forEach((el) => {
    if (el._draw) return;
    const fn = REG[el.dataset.chart];
    if (!fn) return;
    el._draw = () => fn(el, state);
    el._w = Math.round(el.clientWidth);
    el._draw();
    ro?.observe(el);
  });
}

// 차트와 같은 값을 표로
export function dataTable(rows, cols) {
  return `<div class="scroll-x"><table><thead><tr>${cols.map((c, i) => `<th${i ? ' class="r"' : ""}>${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c, i) => `<td class="${i ? "r num" : ""}">${esc(c.fmt ? c.fmt(r[c.key], r) : r[c.key])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
