import { appendHistory } from "../storage.js";
import { getState, isReadOnly, resetSession, setReview } from "../store.js";
import {
  computeReviewStats,
  formatDurationHuman,
  formatQuestionTime,
  generateUUID,
  triggerHaptic
} from "../utils.js";
import { initDashboard } from "./dashboard.js";
import { openConfirmModal } from "./modal.js";
import { clearPrintReport, preparePrintReport } from "./printReport.js";
import { showToast } from "./toast.js";

/**
 * Screen C: Review & Self-Evaluation UI controller.
 * Includes per-question time display, top-5 slowest highlights,
 * Mini Result Dashboard, and dedicated Print/PDF report.
 */

function isIOSSafari() {
  const ua = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isIOS && /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua);
}

export function initReviewScreen() {
  const endExamBtn = document.getElementById("end-exam-btn");
  const printBtn = document.getElementById("print-result-btn");
  const copyBtn = document.getElementById("copy-summary-btn");
  const saveHistoryToggle = document.getElementById("save-history-toggle");
  const filterGroup = document.getElementById("review-filter-group");
  const listEl = document.getElementById("review-list");

  const statCorrect = document.getElementById("stat-correct");
  const statWrong = document.getElementById("stat-wrong");
  const statUnchecked = document.getElementById("stat-unchecked");
  const statSkipped = document.getElementById("stat-skipped");
  const statScore = document.getElementById("stat-score");
  const statAccuracy = document.getElementById("stat-accuracy");
  const statAvgTime = document.getElementById("stat-avg-time");
  const statTime = document.getElementById("stat-time");

  const dashboard = initDashboard();
  let activeFilter = "all";

  function updateSummaryStats() {
    const state = getState();
    if (!state.config) return null;
    const stats = computeReviewStats(state);

    statCorrect.textContent = String(stats.correct);
    statWrong.textContent = String(stats.wrong);
    statUnchecked.textContent = String(stats.unchecked);
    statSkipped.textContent = String(stats.skipped);
    statScore.textContent = String(stats.score);
    statAccuracy.textContent = stats.accuracyDisplay;
    statAvgTime.textContent = stats.answered > 0 ? formatQuestionTime(stats.avgTimePerAnsweredMs) : "-";
    statTime.textContent = formatDurationHuman(stats.timeTakenMs);

    return stats;
  }

  function getTopSlowestSet(state) {
    const total = state.config.totalQuestions;
    const entries = [];
    for (let q = 1; q <= total; q += 1) {
      const ms = Number(state.qtime?.[String(q)]) || 0;
      if (ms > 0) entries.push({ q, ms });
    }
    entries.sort((a, b) => b.ms - a.ms);
    return new Set(entries.slice(0, 5).map((e) => e.q));
  }

  function applyFilter() {
    const state = getState();
    if (!state.config) return;
    const rows = listEl.querySelectorAll(".review-row");

    for (const row of rows) {
      const key = row.dataset.q;
      const ans = state.answers[key] || null;
      const mark = state.review[key] || null;
      const flagged = Boolean(state.flags[key]);

      let visible = true;
      if (activeFilter === "correct") visible = mark === "correct";
      else if (activeFilter === "wrong") visible = mark === "wrong";
      else if (activeFilter === "unchecked") visible = Boolean(ans) && !mark;
      else if (activeFilter === "skipped") visible = !ans;
      else if (activeFilter === "flagged") visible = flagged;

      row.hidden = !visible;
    }
  }

  function renderReviewList(state) {
    const total = state.config.totalQuestions;
    const slowestSet = getTopSlowestSet(state);
    const frag = document.createDocumentFragment();

    for (let q = 1; q <= total; q += 1) {
      const key = String(q);
      const ans = state.answers[key] || null;
      const mark = state.review[key] || null;
      const flagged = Boolean(state.flags[key]);
      const qMs = Number(state.qtime?.[key]) || 0;
      const isSlowest = slowestSet.has(q);

      const row = document.createElement("div");
      row.className =
        "review-row" +
        (mark === "correct" ? " review-row--correct" : "") +
        (mark === "wrong" ? " review-row--wrong" : "");
      row.id = `review-row-${q}`;
      row.dataset.q = key;

      const left = document.createElement("div");
      left.className = "review-row__left";

      const qNum = document.createElement("span");
      qNum.className = "review-qnum";
      qNum.textContent = `Q${q}`;
      left.appendChild(qNum);

      const ansBadge = document.createElement("span");
      if (ans) {
        ansBadge.className = "review-selected-badge";
        ansBadge.textContent = `Selected: ${ans}`;
      } else {
        ansBadge.className = "review-skipped-badge";
        ansBadge.textContent = "Skipped";
      }
      left.appendChild(ansBadge);

      const timeTag = document.createElement("span");
      timeTag.className = "review-time-tag" + (isSlowest ? " review-time-tag--slowest" : "");
      if (isSlowest) {
        timeTag.innerHTML = `<i class="bi bi-hourglass-split me-1" aria-hidden="true"></i>`;
        timeTag.appendChild(document.createTextNode(formatQuestionTime(qMs)));
        timeTag.title = "Top 5 slowest question";
      } else {
        timeTag.textContent = formatQuestionTime(qMs);
      }
      left.appendChild(timeTag);

      if (flagged) {
        const flagTag = document.createElement("span");
        flagTag.className = "review-flag-tag";
        flagTag.innerHTML = '<i class="bi bi-flag-fill me-1" aria-hidden="true"></i>Flagged';
        left.appendChild(flagTag);
      }

      const actions = document.createElement("div");
      actions.className = "review-row__actions";

      const correctBtn = document.createElement("button");
      correctBtn.type = "button";
      correctBtn.className = "mark-btn mark-btn--correct";
      correctBtn.dataset.q = key;
      correctBtn.dataset.mark = "correct";
      correctBtn.disabled = !ans;
      correctBtn.setAttribute("aria-label", `Mark question ${q} correct`);
      correctBtn.setAttribute("aria-pressed", String(mark === "correct"));
      correctBtn.innerHTML = '<i class="bi bi-check-lg" aria-hidden="true"></i>';

      const wrongBtn = document.createElement("button");
      wrongBtn.type = "button";
      wrongBtn.className = "mark-btn mark-btn--wrong";
      wrongBtn.dataset.q = key;
      wrongBtn.dataset.mark = "wrong";
      wrongBtn.disabled = !ans;
      wrongBtn.setAttribute("aria-label", `Mark question ${q} wrong`);
      wrongBtn.setAttribute("aria-pressed", String(mark === "wrong"));
      wrongBtn.innerHTML = '<i class="bi bi-x-lg" aria-hidden="true"></i>';

      actions.appendChild(correctBtn);
      actions.appendChild(wrongBtn);

      row.appendChild(left);
      row.appendChild(actions);
      frag.appendChild(row);
    }

    listEl.replaceChildren(frag);
    const stats = updateSummaryStats();
    dashboard.render(state, stats);
    applyFilter();
  }

  function updateReviewRowUI(q, value) {
    const row = document.getElementById(`review-row-${q}`);
    if (row) {
      row.classList.toggle("review-row--correct", value === "correct");
      row.classList.toggle("review-row--wrong", value === "wrong");
      const cBtn = row.querySelector('[data-mark="correct"]');
      const wBtn = row.querySelector('[data-mark="wrong"]');
      if (cBtn) cBtn.setAttribute("aria-pressed", String(value === "correct"));
      if (wBtn) wBtn.setAttribute("aria-pressed", String(value === "wrong"));
    }
    const state = getState();
    const stats = updateSummaryStats();
    dashboard.updateQuestion(state, q, stats);
    applyFilter();
  }

  // Event delegation for green/red mark buttons
  listEl.addEventListener("click", (e) => {
    if (isReadOnly()) return;
    const btn = e.target.closest(".mark-btn");
    if (!btn || btn.disabled) return;
    const q = Number(btn.dataset.q);
    const mark = btn.dataset.mark;
    setReview(q, mark);
    triggerHaptic(8);
  });

  // Filter chips
  filterGroup.addEventListener("click", (e) => {
    const chip = e.target.closest(".filter-chip");
    if (!chip) return;
    activeFilter = chip.dataset.filter;
    for (const c of filterGroup.querySelectorAll(".filter-chip")) {
      c.setAttribute("aria-pressed", String(c === chip));
    }
    applyFilter();
  });

  // Print / Download PDF
  window.addEventListener("beforeprint", () => {
    const state = getState();
    if (state.phase === "review") {
      preparePrintReport(state);
    }
  });

  window.addEventListener("afterprint", () => {
    clearPrintReport();
  });

  printBtn.addEventListener("click", () => {
    const state = getState();
    preparePrintReport(state);
    if (isIOSSafari()) {
      showToast("iOS Safari tip: Use Share > Print > Save as PDF.", { durationMs: 5000 });
    }
    window.print();
  });

  copyBtn.addEventListener("click", async () => {
    const state = getState();
    const stats = updateSummaryStats();
    if (!state.config || !stats) return;

    const avgStr = stats.answered > 0 ? formatQuestionTime(stats.avgTimePerAnsweredMs) : "-";
    const text = [
      `OMR Practice — ${state.config.candidateName}`,
      `Questions: ${stats.total} | Answered: ${stats.answered} | Skipped: ${stats.skipped}`,
      `Correct: ${stats.correct} | Wrong: ${stats.wrong} | Unchecked: ${stats.unchecked}`,
      `Score: ${stats.score} | Accuracy: ${stats.accuracyDisplay} | Avg/Q: ${avgStr} | Time: ${formatDurationHuman(stats.timeTakenMs)}`
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      showToast("Summary copied to clipboard.", { variant: "success" });
    } catch {
      showToast("Clipboard permission denied.", { variant: "warning" });
    }
  });

  endExamBtn.addEventListener("click", async () => {
    const ok = await openConfirmModal({
      title: "End Exam & Clear Data?",
      message: "This will clear the current OMR sheet from this device and return to the setup screen.",
      confirmLabel: "End Exam",
      confirmVariant: "danger"
    });
    if (!ok) return;

    if (saveHistoryToggle.checked) {
      const state = getState();
      const stats = computeReviewStats(state);
      appendHistory({
        id: generateUUID(),
        name: state.config.candidateName,
        date: Date.now(),
        total: stats.total,
        correct: stats.correct,
        wrong: stats.wrong,
        score: stats.score,
        timeTakenMs: stats.timeTakenMs
      });
    }

    saveHistoryToggle.checked = false;
    activeFilter = "all";
    for (const c of filterGroup.querySelectorAll(".filter-chip")) {
      c.setAttribute("aria-pressed", String(c.dataset.filter === "all"));
    }
    clearPrintReport();
    await resetSession();
  });

  return {
    enter(state) {
      saveHistoryToggle.checked = false;
      renderReviewList(state);
    },
    onReview(q, value) {
      updateReviewRowUI(q, value);
    }
  };
}
