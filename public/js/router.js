/**
 * Screen router + navigation guards (beforeunload & back-button trap during exam).
 */

const SCREENS = {
  setup: "screen-home",
  exam: "screen-omr",
  review: "screen-review"
};

let currentPhase = "setup";
let examGuardActive = false;
let onBackAttemptDuringExam = null;

export function setBackAttemptHandler(handler) {
  onBackAttemptDuringExam = handler;
}

function handleBeforeUnload(e) {
  if (currentPhase === "exam") {
    e.preventDefault();
    e.returnValue = "";
  }
}

function handlePopState() {
  if (currentPhase === "exam" && examGuardActive) {
    // Re-push guard state so the user stays on the OMR screen
    history.pushState({ omrExamGuard: true }, "", "#exam");
    if (typeof onBackAttemptDuringExam === "function") {
      onBackAttemptDuringExam();
    }
  }
}

export function initRouter() {
  window.addEventListener("beforeunload", handleBeforeUnload);
  window.addEventListener("popstate", handlePopState);
}

export function showScreen(phase) {
  currentPhase = phase;
  for (const [key, id] of Object.entries(SCREENS)) {
    const el = document.getElementById(id);
    if (el) {
      el.hidden = key !== phase;
    }
  }

  if (phase === "exam") {
    if (!examGuardActive) {
      history.pushState({ omrExamGuard: true }, "", "#exam");
      examGuardActive = true;
    }
  } else {
    examGuardActive = false;
    const targetHash = phase === "review" ? "#review" : "#setup";
    if (window.location.hash !== targetHash) {
      history.replaceState(null, "", targetHash);
    }
  }

  window.scrollTo({ top: 0, behavior: "auto" });
}
