import { computeReviewStats, formatDurationHuman, formatQuestionTime } from "../utils.js";

/**
 * Mini Result Dashboard (Review screen, collapsible top card).
 * Dependency-free inline SVG donut + compact bar strip of all questions.
 * Updates surgically when a single question is marked Correct/Wrong.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const DONUT_R = 46;
const DONUT_CIRC = 2 * Math.PI * DONUT_R;

const STATUS_COLORS = {
  correct: "#16A34A",
  wrong: "#DC2626",
  unchecked: "#93C5FD",
  skipped: "#CBD5E1"
};

function getQuestionStatus(state, q) {
  const key = String(q);
  const ans = state.answers[key] || null;
  if (!ans) return "skipped";
  const mark = state.review[key] || null;
  if (mark === "correct") return "correct";
  if (mark === "wrong") return "wrong";
  return "unchecked";
}

export function initDashboard() {
  const toggleBtn = document.getElementById("dashboard-toggle-btn");
  const bodyEl = document.getElementById("dashboard-body");

  const donutSvg = document.getElementById("dashboard-donut-svg");
  const segCorrect = document.getElementById("donut-seg-correct");
  const segWrong = document.getElementById("donut-seg-wrong");
  const segUnchecked = document.getElementById("donut-seg-unchecked");
  const segSkipped = document.getElementById("donut-seg-skipped");
  const donutCenterText = document.getElementById("donut-center-pct");
  const donutFallbackEl = document.getElementById("donut-text-fallback");

  const tileScore = document.getElementById("dash-score");
  const tileAccuracy = document.getElementById("dash-accuracy");
  const tileAttempted = document.getElementById("dash-attempted");
  const tileAvgTime = document.getElementById("dash-avg-time");
  const tileTotalTime = document.getElementById("dash-total-time");
  const tileNetMarks = document.getElementById("dash-net-marks");

  const sparkSvg = document.getElementById("dashboard-spark-svg");
  const sparkFallbackEl = document.getElementById("spark-text-fallback");

  toggleBtn.addEventListener("click", () => {
    const expanded = toggleBtn.getAttribute("aria-expanded") === "true";
    toggleBtn.setAttribute("aria-expanded", String(!expanded));
    bodyEl.hidden = expanded;
  });

  // Tap any bar in the sparkline strip to scroll to that question row
  sparkSvg.addEventListener("click", (e) => {
    const bar = e.target.closest("[data-spark-q]");
    if (!bar) return;
    const q = bar.getAttribute("data-spark-q");
    const row = document.getElementById(`review-row-${q}`);
    if (row) {
      row.hidden = false;
      row.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });

  function updateDonutAndTiles(state, precomputedStats = null) {
    const stats = precomputedStats || computeReviewStats(state);
    const total = Math.max(1, stats.total);

    const segments = [
      { el: segCorrect, count: stats.correct },
      { el: segWrong, count: stats.wrong },
      { el: segUnchecked, count: stats.unchecked },
      { el: segSkipped, count: stats.skipped }
    ];

    let offset = 0;
    for (const seg of segments) {
      const len = (seg.count / total) * DONUT_CIRC;
      seg.el.setAttribute("stroke-dasharray", `${len.toFixed(2)} ${DONUT_CIRC.toFixed(2)}`);
      seg.el.setAttribute("stroke-dashoffset", `${(-offset).toFixed(2)}`);
      offset += len;
    }

    donutCenterText.textContent = stats.accuracyDisplay;
    const ariaSummary = `Result breakdown: ${stats.correct} correct, ${stats.wrong} wrong, ${stats.unchecked} unchecked, ${stats.skipped} skipped. Accuracy ${stats.accuracyDisplay}.`;
    donutSvg.setAttribute("aria-label", ariaSummary);
    donutFallbackEl.textContent = ariaSummary;

    tileScore.textContent = String(stats.score);
    tileAccuracy.textContent = stats.accuracyDisplay;
    tileAttempted.textContent = `${stats.answered}/${stats.total}`;
    tileAvgTime.textContent = stats.answered > 0 ? formatQuestionTime(stats.avgTimePerAnsweredMs) : "-";
    tileTotalTime.textContent = formatDurationHuman(stats.timeTakenMs);
    tileNetMarks.textContent = `${stats.positiveMarks} - ${stats.penaltyMarks} = ${stats.score}`;
  }

  function renderSparkline(state) {
    const total = state.config.totalQuestions;
    const width = 600;
    const height = 44;
    const gap = total > 120 ? 1 : 2;
    const barW = Math.max(1.5, (width - gap * (total - 1)) / total);

    // Find max question time for height scaling (minimum 5s scale so tiny times look neat)
    let maxMs = 5000;
    for (let q = 1; q <= total; q += 1) {
      const ms = Number(state.qtime?.[String(q)]) || 0;
      if (ms > maxMs) maxMs = ms;
    }

    sparkSvg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const frag = document.createDocumentFragment();

    for (let q = 1; q <= total; q += 1) {
      const status = getQuestionStatus(state, q);
      const ms = Number(state.qtime?.[String(q)]) || 0;
      const ratio = ms > 0 ? Math.max(0.22, ms / maxMs) : 0.16;
      const barH = Math.round(ratio * (height - 6));
      const x = (q - 1) * (barW + gap);
      const y = height - barH;

      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("id", `spark-bar-${q}`);
      rect.setAttribute("data-spark-q", String(q));
      rect.setAttribute("x", x.toFixed(2));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", barW.toFixed(2));
      rect.setAttribute("height", String(barH));
      rect.setAttribute("rx", "1");
      rect.setAttribute("fill", STATUS_COLORS[status]);
      rect.setAttribute("class", "spark-bar");
      const title = document.createElementNS(SVG_NS, "title");
      title.textContent = `Q${q}: ${status} (${formatQuestionTime(ms)})`;
      rect.appendChild(title);
      frag.appendChild(rect);
    }

    sparkSvg.replaceChildren(frag);
    const label = `Question status and time bar strip for ${total} questions. Click any bar to jump to that question.`;
    sparkSvg.setAttribute("aria-label", label);
    sparkFallbackEl.textContent = label;
  }

  function updateSparkBar(state, q) {
    const bar = document.getElementById(`spark-bar-${q}`);
    if (!bar) return;
    const status = getQuestionStatus(state, q);
    const ms = Number(state.qtime?.[String(q)]) || 0;
    bar.setAttribute("fill", STATUS_COLORS[status]);
    const title = bar.querySelector("title");
    if (title) {
      title.textContent = `Q${q}: ${status} (${formatQuestionTime(ms)})`;
    }
  }

  return {
    render(state, stats) {
      updateDonutAndTiles(state, stats);
      renderSparkline(state);
    },
    updateQuestion(state, q, stats) {
      updateDonutAndTiles(state, stats);
      updateSparkBar(state, q);
    }
  };
}
