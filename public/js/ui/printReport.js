import { APP_NAME, OPTION_LETTERS, QUESTIONS_PER_BLOCK } from "../config.js";
import { computeReviewStats, formatDurationHuman, formatQuestionTime } from "../utils.js";

/**
 * Dedicated Print / PDF Report builder (#printReport).
 * Hidden on screen, rendered only in @media print.
 * Uses textContent for all user-supplied text.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function buildPrintDonutSvg(stats) {
  const size = 110;
  const r = 40;
  const circ = 2 * Math.PI * r;
  const total = Math.max(1, stats.total);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Accuracy ${stats.accuracyDisplay}`);

  const bg = document.createElementNS(SVG_NS, "circle");
  bg.setAttribute("cx", "55");
  bg.setAttribute("cy", "55");
  bg.setAttribute("r", String(r));
  bg.setAttribute("fill", "none");
  bg.setAttribute("stroke", "#E2E8F0");
  bg.setAttribute("stroke-width", "12");
  svg.appendChild(bg);

  const segs = [
    { count: stats.correct, color: "#16A34A" },
    { count: stats.wrong, color: "#DC2626" },
    { count: stats.unchecked, color: "#93C5FD" },
    { count: stats.skipped, color: "#CBD5E1" }
  ];

  let offset = 0;
  for (const seg of segs) {
    if (seg.count <= 0) continue;
    const len = (seg.count / total) * circ;
    const c = document.createElementNS(SVG_NS, "circle");
    c.setAttribute("cx", "55");
    c.setAttribute("cy", "55");
    c.setAttribute("r", String(r));
    c.setAttribute("fill", "none");
    c.setAttribute("stroke", seg.color);
    c.setAttribute("stroke-width", "12");
    c.setAttribute("stroke-dasharray", `${len.toFixed(2)} ${circ.toFixed(2)}`);
    c.setAttribute("stroke-dashoffset", `${(-offset).toFixed(2)}`);
    c.setAttribute("transform", "rotate(-90 55 55)");
    svg.appendChild(c);
    offset += len;
  }

  const label = document.createElementNS(SVG_NS, "text");
  label.setAttribute("x", "55");
  label.setAttribute("y", "59");
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("font-size", "16");
  label.setAttribute("font-weight", "800");
  label.setAttribute("fill", "#0F172A");
  label.textContent = stats.accuracyDisplay;
  svg.appendChild(label);

  return svg;
}

function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
}

export function clearPrintReport() {
  const root = document.getElementById("printReport");
  if (root) root.replaceChildren();
}

export function preparePrintReport(state) {
  const root = document.getElementById("printReport");
  if (!root || !state?.config) return;

  const stats = computeReviewStats(state);
  const cfg = state.config;
  const total = cfg.totalQuestions;
  const letters = OPTION_LETTERS.slice(0, cfg.optionsPerQuestion);

  const frag = document.createDocumentFragment();

  // Wrapper table gives us repeating <thead> header on every printed page
  const pageTable = el("table", "pr-page-table");
  const thead = el("thead");
  const headTr = el("tr");
  const headTd = el("td");

  const header = el("div", "pr-header");
  header.appendChild(el("div", "pr-header__app", APP_NAME));
  header.appendChild(el("div", "pr-header__title", "Result Report"));
  headTd.appendChild(header);
  headTr.appendChild(headTd);
  thead.appendChild(headTr);
  pageTable.appendChild(thead);

  const tbody = el("tbody");
  const bodyTr = el("tr");
  const bodyTd = el("td");

  // 1. Candidate Block (2-column grid)
  const candGrid = el("div", "pr-candidate-grid");
  const dateStr = new Date(state.timing.submittedAt || Date.now()).toLocaleString();
  const modeStr = cfg.unlimited ? "Practice (Unlimited)" : "Timed Exam";
  const allowedStr = cfg.unlimited ? "Unlimited" : formatDurationHuman(cfg.durationMs);
  const submitStr = state.timing.submitType === "auto" ? "Auto-submit" : "Manual";

  const fields = [
    ["Candidate", cfg.candidateName],
    ["Date & Time", dateStr],
    ["Exam Mode", modeStr],
    ["Questions", `${total} (${cfg.optionsPerQuestion} options)`],
    ["Duration Allowed", allowedStr],
    ["Time Taken", formatDurationHuman(stats.timeTakenMs)],
    ["Marking Scheme", `+${cfg.marksPerQ} / -${cfg.negativeMark}`],
    ["Submitted", submitStr]
  ];
  for (const [k, v] of fields) {
    const item = el("div", "pr-cand-item");
    item.appendChild(el("span", "pr-cand-label", `${k}: `));
    item.appendChild(el("span", "pr-cand-val", String(v)));
    candGrid.appendChild(item);
  }
  bodyTd.appendChild(candGrid);

  // 2. Summary Block (6 tiles + Donut SVG)
  const summaryWrap = el("div", "pr-summary-wrap");
  const tilesGrid = el("div", "pr-summary-tiles");
  const tileDefs = [
    ["Score", String(stats.score), "pr-tile--blue"],
    ["Accuracy", stats.accuracyDisplay, ""],
    ["Correct", String(stats.correct), "pr-tile--green"],
    ["Wrong", String(stats.wrong), "pr-tile--red"],
    ["Skipped", String(stats.skipped), ""],
    ["Unchecked", String(stats.unchecked), ""]
  ];
  for (const [lbl, val, mod] of tileDefs) {
    const tile = el("div", `pr-tile ${mod}`.trim());
    tile.appendChild(el("div", "pr-tile__label", lbl));
    tile.appendChild(el("div", "pr-tile__value", val));
    tilesGrid.appendChild(tile);
  }
  summaryWrap.appendChild(tilesGrid);
  const donutBox = el("div", "pr-donut-box");
  donutBox.appendChild(buildPrintDonutSvg(stats));
  summaryWrap.appendChild(donutBox);
  bodyTd.appendChild(summaryWrap);

  // 3. OMR-Style Answer Sheet (compact columns of 25 questions)
  bodyTd.appendChild(el("h2", "pr-section-heading", "OMR Answer Sheet"));
  const omrColumns = el("div", "pr-omr-grid");

  for (let start = 1; start <= total; start += QUESTIONS_PER_BLOCK) {
    const end = Math.min(total, start + QUESTIONS_PER_BLOCK - 1);
    const block = el("div", "pr-omr-block");
    block.appendChild(el("div", "pr-omr-block__hdr", `Q${start}–${end}`));

    for (let q = start; q <= end; q += 1) {
      const key = String(q);
      const ans = state.answers[key] || null;
      const mark = state.review[key] || null;

      const row = el("div", "pr-omr-row");
      row.appendChild(el("span", "pr-omr-qnum", String(q)));

      const bubbles = el("span", "pr-omr-bubbles");
      for (const letter of letters) {
        const b = el("span", "pr-bubble" + (ans === letter ? " pr-bubble--filled" : ""), letter);
        bubbles.appendChild(b);
      }
      row.appendChild(bubbles);

      const status = el("span", "pr-omr-status");
      if (!ans) {
        status.classList.add("pr-status--skip");
        status.textContent = "—";
      } else if (mark === "correct") {
        status.classList.add("pr-status--ok");
        status.textContent = "✓";
      } else if (mark === "wrong") {
        status.classList.add("pr-status--bad");
        status.textContent = "✗";
      } else {
        status.classList.add("pr-status--un");
        status.textContent = "•";
      }
      row.appendChild(status);

      block.appendChild(row);
    }
    omrColumns.appendChild(block);
  }
  bodyTd.appendChild(omrColumns);

  // 4. Top 10 Slowest Questions Table
  const timedRows = [];
  for (let q = 1; q <= total; q += 1) {
    const ms = Number(state.qtime?.[String(q)]) || 0;
    if (ms > 0) {
      const ans = state.answers[String(q)] || null;
      const mark = state.review[String(q)] || null;
      const resLabel = !ans ? "Skipped" : mark === "correct" ? "Correct" : mark === "wrong" ? "Wrong" : "Unchecked";
      timedRows.push({ q, ms, resLabel });
    }
  }
  timedRows.sort((a, b) => b.ms - a.ms);
  const top10 = timedRows.slice(0, 10);

  if (top10.length > 0) {
    bodyTd.appendChild(el("h2", "pr-section-heading", "Top 10 Slowest Questions"));
    const tbl = el("table", "pr-time-table");
    const th = el("thead");
    const hr = el("tr");
    hr.appendChild(el("th", "", "Question"));
    hr.appendChild(el("th", "", "Time Spent"));
    hr.appendChild(el("th", "", "Result"));
    th.appendChild(hr);
    tbl.appendChild(th);

    const tb = el("tbody");
    for (const item of top10) {
      const tr = el("tr");
      tr.appendChild(el("td", "", `Q${item.q}`));
      tr.appendChild(el("td", "", formatQuestionTime(item.ms)));
      tr.appendChild(el("td", "", item.resLabel));
      tb.appendChild(tr);
    }
    tbl.appendChild(tb);
    bodyTd.appendChild(tbl);
  }

  // 5. Footer note
  const footer = el("div", "pr-footer");
  footer.appendChild(el("span", "", `Generated by ${APP_NAME} • Results are self-evaluated.`));
  bodyTd.appendChild(footer);

  bodyTr.appendChild(bodyTd);
  tbody.appendChild(bodyTr);
  pageTable.appendChild(tbody);
  frag.appendChild(pageTable);

  root.replaceChildren(frag);
}
