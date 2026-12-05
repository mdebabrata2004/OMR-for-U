import { OPTION_LETTERS, QUESTIONS_PER_BLOCK } from "../config.js";
import {
  attachQuestionTimeListeners,
  detachQuestionTimeListeners,
  pauseQuestionTracking,
  resumeQuestionTracking,
  setActiveQuestion
} from "../qtime.js";
import { loadPrefs, savePrefs } from "../storage.js";
import {
  getState,
  isReadOnly,
  resumePause,
  setAnswer,
  startPause,
  submitExam,
  toggleFlag
} from "../store.js";
import { acquireWakeLock, startTimer, stopTimer, updateTimerTiming } from "../timer.js";
import { triggerHaptic } from "../utils.js";
import { closeActiveModal, openConfirmModal } from "./modal.js";
import { showToast } from "./toast.js";

/**
 * Screen B: OMR Sheet UI controller.
 * Includes: 25-q block grid, event delegation, per-question time tracking,
 * Focus Mode (Fullscreen + minimal UI), and Unlimited-mode Pause overlay.
 */

export function initOmrScreen() {
  const candidateEl = document.getElementById("omr-candidate-name");
  const answeredEl = document.getElementById("omr-answered-count");
  const timerBadge = document.getElementById("omr-timer-badge");
  const timerText = document.getElementById("omr-timer-text");
  const pauseBtn = document.getElementById("omr-pause-btn");
  const focusBtn = document.getElementById("omr-focus-btn");
  const returnFocusChip = document.getElementById("omr-return-focus-chip");
  const submitBtn = document.getElementById("omr-submit-btn");
  const workspaceEl = document.getElementById("omr-workspace");
  const gridEl = document.getElementById("omr-grid");
  const paletteGridEl = document.getElementById("palette-grid");
  const paletteToggleBtn = document.getElementById("palette-toggle-btn");
  const paletteBodyEl = document.getElementById("palette-body");

  const pauseOverlay = document.getElementById("omr-pause-overlay");
  const resumeOverlayBtn = document.getElementById("omr-resume-overlay-btn");

  let focusedQuestion = 1;
  let renderedSessionId = null;
  let focusModeActive = false;

  function updateAnsweredCounter() {
    const state = getState();
    if (!state.config) return;
    const total = state.config.totalQuestions;
    let answered = 0;
    for (let q = 1; q <= total; q += 1) {
      if (state.answers[String(q)]) answered += 1;
    }
    answeredEl.textContent = `${answered}/${total} answered`;
  }

  function highlightActiveRow(q) {
    const prev = gridEl.querySelector(".omr-row--active");
    if (prev) prev.classList.remove("omr-row--active");
    if (!q) return;
    const row = document.getElementById(`omr-row-${q}`);
    if (row) row.classList.add("omr-row--active");
  }

  function syncPauseOverlay(paused) {
    const state = getState();
    const allowPause = Boolean(state.config?.unlimited);
    const showPaused = allowPause && Boolean(paused);

    pauseOverlay.hidden = !showPaused;
    workspaceEl.hidden = showPaused;
    pauseBtn.hidden = !allowPause;
    updatePauseButton(showPaused);

    if (showPaused) {
      window.requestAnimationFrame(() => {
        resumeOverlayBtn.focus();
      });
    }
  }

  function renderGridAndPalette(state) {
    renderedSessionId = state.sessionId;
    const total = state.config.totalQuestions;
    const optCount = state.config.optionsPerQuestion;
    const letters = OPTION_LETTERS.slice(0, optCount);

    candidateEl.textContent = state.config.candidateName;

    // Build OMR blocks (25 questions per block) in one DocumentFragment pass
    const gridFrag = document.createDocumentFragment();
    for (let start = 1; start <= total; start += QUESTIONS_PER_BLOCK) {
      const end = Math.min(total, start + QUESTIONS_PER_BLOCK - 1);
      const block = document.createElement("section");
      block.className = "omr-block";
      block.setAttribute("aria-label", `Questions ${start} to ${end}`);

      const header = document.createElement("div");
      header.className = "omr-block__header";
      header.textContent = `Questions ${start}–${end}`;
      block.appendChild(header);

      for (let q = start; q <= end; q += 1) {
        const key = String(q);
        const selected = state.answers[key] || null;
        const flagged = Boolean(state.flags[key]);
        const isActive = state.activeQ === q;

        const row = document.createElement("div");
        row.className =
          "omr-row" +
          (flagged ? " omr-row--flagged" : "") +
          (isActive ? " omr-row--active" : "");
        row.id = `omr-row-${q}`;
        row.dataset.q = key;
        row.setAttribute("role", "radiogroup");
        row.setAttribute("aria-label", `Question ${q}`);

        const qNum = document.createElement("span");
        qNum.className = "omr-qnum";
        qNum.textContent = `${q}.`;
        row.appendChild(qNum);

        const bubblesWrap = document.createElement("div");
        bubblesWrap.className = "omr-bubbles";

        for (const letter of letters) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "omr-bubble";
          btn.dataset.q = key;
          btn.dataset.opt = letter;
          btn.setAttribute("role", "radio");
          btn.setAttribute("aria-label", `Question ${q}, option ${letter}`);
          btn.setAttribute("aria-checked", String(selected === letter));
          btn.textContent = letter;
          bubblesWrap.appendChild(btn);
        }
        row.appendChild(bubblesWrap);

        const flagBtn = document.createElement("button");
        flagBtn.type = "button";
        flagBtn.className = "omr-flag-btn";
        flagBtn.dataset.flagQ = key;
        flagBtn.setAttribute("aria-label", `Flag question ${q} for review`);
        flagBtn.setAttribute("aria-pressed", String(flagged));
        flagBtn.innerHTML = `<i class="bi ${flagged ? "bi-flag-fill" : "bi-flag"}" aria-hidden="true"></i>`;
        row.appendChild(flagBtn);

        block.appendChild(row);
      }
      gridFrag.appendChild(block);
    }

    gridEl.replaceChildren(gridFrag);

    // Build Question Palette chips in one DocumentFragment pass
    const palFrag = document.createDocumentFragment();
    for (let q = 1; q <= total; q += 1) {
      const key = String(q);
      const answered = Boolean(state.answers[key]);
      const flagged = Boolean(state.flags[key]);

      const chip = document.createElement("button");
      chip.type = "button";
      chip.className =
        "palette-chip" +
        (answered ? " palette-chip--answered" : "") +
        (flagged ? " palette-chip--flagged" : "");
      chip.id = `palette-chip-${q}`;
      chip.dataset.jumpQ = key;
      chip.setAttribute("aria-label", `Jump to question ${q}`);
      chip.textContent = key;
      palFrag.appendChild(chip);
    }
    paletteGridEl.replaceChildren(palFrag);

    updateAnsweredCounter();
    syncPauseOverlay(state.timing.pausedAt !== null);
    focusedQuestion = state.activeQ || 1;
  }

  function updateRowAnswerUI(q, value) {
    const row = document.getElementById(`omr-row-${q}`);
    if (row) {
      const bubbles = row.querySelectorAll(".omr-bubble");
      for (const b of bubbles) {
        b.setAttribute("aria-checked", String(b.dataset.opt === value));
      }
    }
    const chip = document.getElementById(`palette-chip-${q}`);
    if (chip) {
      chip.classList.toggle("palette-chip--answered", Boolean(value));
    }
    updateAnsweredCounter();
  }

  function updateRowFlagUI(q, flagged) {
    const row = document.getElementById(`omr-row-${q}`);
    if (row) {
      row.classList.toggle("omr-row--flagged", flagged);
      const flagBtn = row.querySelector(".omr-flag-btn");
      if (flagBtn) {
        flagBtn.setAttribute("aria-pressed", String(flagged));
        flagBtn.innerHTML = `<i class="bi ${flagged ? "bi-flag-fill" : "bi-flag"}" aria-hidden="true"></i>`;
      }
    }
    const chip = document.getElementById(`palette-chip-${q}`);
    if (chip) {
      chip.classList.toggle("palette-chip--flagged", flagged);
    }
  }

  function updatePauseButton(paused) {
    pauseBtn.innerHTML = paused
      ? '<i class="bi bi-play-fill me-1" aria-hidden="true"></i>Resume'
      : '<i class="bi bi-pause-fill me-1" aria-hidden="true"></i>Pause';
  }

  function focusQuestionRow(q) {
    const state = getState();
    if (!state.config || state.timing.pausedAt !== null) return;
    const clamped = Math.max(1, Math.min(state.config.totalQuestions, q));
    const prev = document.getElementById(`omr-row-${focusedQuestion}`);
    if (prev) prev.classList.remove("omr-row--focused");

    focusedQuestion = clamped;
    setActiveQuestion(clamped);
    highlightActiveRow(clamped);

    const row = document.getElementById(`omr-row-${clamped}`);
    if (row) {
      row.classList.add("omr-row--focused");
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      const firstBubble = row.querySelector(".omr-bubble");
      if (firstBubble) firstBubble.focus({ preventScroll: true });
    }
  }

  // --- Focus Mode (Feature 4) ---
  function updateFocusButtonUI(active) {
    focusBtn.setAttribute("aria-pressed", String(active));
    focusBtn.setAttribute("aria-label", active ? "Exit focus mode" : "Enter focus mode");
    focusBtn.innerHTML = active
      ? '<i class="bi bi-fullscreen-exit" aria-hidden="true"></i>'
      : '<i class="bi bi-arrows-fullscreen" aria-hidden="true"></i>';
  }

  async function enterFocusMode() {
    focusModeActive = true;
    document.body.classList.add("focus-mode");
    returnFocusChip.hidden = true;
    updateFocusButtonUI(true);
    savePrefs({ focusMode: true });

    if (typeof document.documentElement.requestFullscreen === "function") {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        showToast("Minimal focus view enabled (fullscreen unavailable).", { durationMs: 2800 });
      }
    } else {
      showToast("Minimal focus view enabled.", { durationMs: 2500 });
    }
    acquireWakeLock();
  }

  async function exitFocusMode(persistPref = true) {
    focusModeActive = false;
    document.body.classList.remove("focus-mode");
    updateFocusButtonUI(false);
    if (persistPref) {
      savePrefs({ focusMode: false });
    }
    if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore exitFullscreen error
      }
    }
    acquireWakeLock();
  }

  document.addEventListener("fullscreenchange", () => {
    const inFs = Boolean(document.fullscreenElement);
    if (!inFs && focusModeActive) {
      // User pressed Esc to exit fullscreen -> keep state in sync
      focusModeActive = false;
      document.body.classList.remove("focus-mode");
      updateFocusButtonUI(false);
      savePrefs({ focusMode: false });
    }
    if (getState().phase === "exam") {
      acquireWakeLock();
    }
  });

  focusBtn.addEventListener("click", () => {
    if (focusModeActive) {
      exitFocusMode(true);
    } else {
      enterFocusMode();
    }
  });

  returnFocusChip.addEventListener("click", () => {
    enterFocusMode();
  });

  // --- Pause / Resume (Feature 5) ---
  function handlePauseRequest() {
    const state = getState();
    if (isReadOnly() || state.phase !== "exam" || !state.config?.unlimited) return;
    if (state.timing.pausedAt === null) {
      pauseQuestionTracking(true);
      startPause();
    } else {
      resumePause();
      resumeQuestionTracking();
    }
  }

  pauseBtn.addEventListener("click", handlePauseRequest);
  resumeOverlayBtn.addEventListener("click", handlePauseRequest);

  // Trap Tab focus inside Pause overlay while paused
  pauseOverlay.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      resumeOverlayBtn.focus();
    }
  });

  // Event delegation: single click listener on OMR grid
  gridEl.addEventListener("click", (e) => {
    if (isReadOnly() || getState().timing.pausedAt !== null) return;

    const bubble = e.target.closest(".omr-bubble");
    if (bubble) {
      const q = Number(bubble.dataset.q);
      const opt = bubble.dataset.opt;
      focusedQuestion = q;
      setActiveQuestion(q);
      highlightActiveRow(q);
      setAnswer(q, opt);
      triggerHaptic(10);
      return;
    }

    const flagBtn = e.target.closest(".omr-flag-btn");
    if (flagBtn) {
      const q = Number(flagBtn.dataset.flagQ);
      focusedQuestion = q;
      setActiveQuestion(q);
      highlightActiveRow(q);
      toggleFlag(q);
      triggerHaptic(8);
    }
  });

  // Event delegation: palette jump
  paletteGridEl.addEventListener("click", (e) => {
    const chip = e.target.closest(".palette-chip");
    if (!chip) return;
    const q = Number(chip.dataset.jumpQ);
    focusQuestionRow(q);
  });

  // Mobile palette collapse toggle
  paletteToggleBtn.addEventListener("click", () => {
    const expanded = paletteToggleBtn.getAttribute("aria-expanded") === "true";
    paletteToggleBtn.setAttribute("aria-expanded", String(!expanded));
    paletteBodyEl.hidden = expanded;
  });

  // Keyboard shortcuts on laptop
  document.addEventListener("keydown", (e) => {
    const state = getState();
    if (state.phase !== "exam" || isReadOnly()) return;
    if (document.querySelector("dialog[open]")) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    // Unlimited mode Space / P pause toggle
    if (state.config?.unlimited && (e.key === " " || e.key.toLowerCase() === "p")) {
      // Avoid hijacking Space when focused on a button other than resume overlay
      if (e.key === " " && document.activeElement?.tagName === "BUTTON" && state.timing.pausedAt === null) {
        // Let Space activate the focused bubble/button unless it's not a button
      } else {
        e.preventDefault();
        handlePauseRequest();
        return;
      }
    }

    if (state.timing.pausedAt !== null) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusQuestionRow(focusedQuestion + 1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      focusQuestionRow(focusedQuestion - 1);
      return;
    }

    const upper = e.key.toUpperCase();
    const optCount = state.config.optionsPerQuestion;
    const validLetters = OPTION_LETTERS.slice(0, optCount);

    if (validLetters.includes(upper)) {
      e.preventDefault();
      setActiveQuestion(focusedQuestion);
      highlightActiveRow(focusedQuestion);
      setAnswer(focusedQuestion, upper);
      return;
    }

    const num = Number(e.key);
    if (num >= 1 && num <= optCount) {
      e.preventDefault();
      setActiveQuestion(focusedQuestion);
      highlightActiveRow(focusedQuestion);
      setAnswer(focusedQuestion, OPTION_LETTERS[num - 1]);
      return;
    }

    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      const current = state.answers[String(focusedQuestion)];
      if (current) {
        setActiveQuestion(focusedQuestion);
        highlightActiveRow(focusedQuestion);
        setAnswer(focusedQuestion, current);
      }
    }
  });

  async function requestManualSubmit() {
    if (isReadOnly()) return;
    const state = getState();
    if (state.phase !== "exam") return;

    const total = state.config.totalQuestions;
    let answered = 0;
    let flagged = 0;
    for (let q = 1; q <= total; q += 1) {
      const k = String(q);
      if (state.answers[k]) answered += 1;
      if (state.flags[k]) flagged += 1;
    }
    const unanswered = total - answered;

    const ok = await openConfirmModal({
      title: "Submit OMR Sheet?",
      message: `You answered ${answered} of ${total}. ${unanswered} unanswered, ${flagged} flagged. Submit now?`,
      confirmLabel: "Submit",
      confirmVariant: "primary"
    });

    if (ok) {
      pauseQuestionTracking(true);
      stopTimer();
      submitExam("manual");
    }
  }

  submitBtn.addEventListener("click", requestManualSubmit);

  function startExamTimer(state) {
    startTimer(state, {
      onTick({ unlimited, paused, display, severity }) {
        timerText.textContent = unlimited
          ? `Practice ${display}${paused ? " (Paused)" : ""}`
          : display;
        timerBadge.classList.toggle("timer-badge--amber", severity === "amber");
        timerBadge.classList.toggle("timer-badge--red", severity === "red");
      },
      onWarning(msg) {
        showToast(msg, { variant: "warning", durationMs: 4500 });
      },
      onExpire() {
        closeActiveModal();
        pauseQuestionTracking(true);
        const didSubmit = submitExam("auto");
        if (didSubmit) {
          showToast("Time is up! Sheet auto-submitted.", { variant: "danger", durationMs: 5000 });
        }
      }
    });
  }

  return {
    enter(state) {
      if (renderedSessionId !== state.sessionId) {
        renderGridAndPalette(state);
      } else {
        syncPauseOverlay(state.timing.pausedAt !== null);
      }
      attachQuestionTimeListeners();
      startExamTimer(state);

      // On resume, do not auto-enter fullscreen; show chip if preference was ON
      const prefs = loadPrefs();
      returnFocusChip.hidden = !(prefs.focusMode && !focusModeActive);
    },
    leave() {
      detachQuestionTimeListeners();
      stopTimer();
      renderedSessionId = null;
      returnFocusChip.hidden = true;
      pauseOverlay.hidden = true;
      workspaceEl.hidden = false;
      if (focusModeActive) {
        exitFocusMode(false);
      }
    },
    onAnswer(q, value) {
      updateRowAnswerUI(q, value);
    },
    onFlag(q, flagged) {
      updateRowFlagUI(q, flagged);
    },
    onPause(paused) {
      syncPauseOverlay(paused);
      updateTimerTiming(getState().timing);
    },
    requestManualSubmit
  };
}
