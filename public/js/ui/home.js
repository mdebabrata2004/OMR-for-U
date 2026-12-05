import { APP_NAME, MAX_QUESTIONS } from "../config.js";
import { deleteHistoryItem, loadHistory, loadSession, wipeAllSessionData } from "../storage.js";
import { hydrateState, resetSession, startExam } from "../store.js";
import { formatDurationHuman } from "../utils.js";
import { openConfirmModal, openHistoryModal } from "./modal.js";
import { showToast } from "./toast.js";

/**
 * Screen A: Home / Setup UI controller.
 */

let deferredInstallPrompt = null;

export function initHomeScreen() {
  const form = document.getElementById("setup-form");
  const nameInput = document.getElementById("candidate-name");
  const nameError = document.getElementById("candidate-name-error");
  const totalQSelect = document.getElementById("total-questions");
  const timeSelect = document.getElementById("exam-time");
  const customMinutesWrap = document.getElementById("custom-minutes-wrap");
  const customMinutesInput = document.getElementById("custom-minutes");
  const customMinutesError = document.getElementById("custom-minutes-error");
  const marksPerQInput = document.getElementById("marks-per-q");
  const marksError = document.getElementById("marks-per-q-error");
  const startBtn = document.getElementById("start-exam-btn");

  const optGroup = document.getElementById("options-per-q-group");
  const negGroup = document.getElementById("negative-mark-group");
  const resumeCard = document.getElementById("resume-card");
  const resumeMeta = document.getElementById("resume-card-meta");
  const resumeBtn = document.getElementById("resume-exam-btn");
  const discardBtn = document.getElementById("discard-exam-btn");
  const installBtn = document.getElementById("install-app-btn");
  const historyBtn = document.getElementById("view-history-btn");

  let selectedOptions = 4;
  let selectedNegative = 0;

  // Populate 1..250 questions dropdown (default 100)
  const qFrag = document.createDocumentFragment();
  for (let i = 1; i <= MAX_QUESTIONS; i += 1) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `${i} Question${i === 1 ? "" : "s"}`;
    if (i === 100) opt.selected = true;
    qFrag.appendChild(opt);
  }
  totalQSelect.appendChild(qFrag);

  function validateForm(showErrors = false) {
    let valid = true;
    const rawName = nameInput.value.trim();
    if (!rawName) {
      valid = false;
      if (showErrors) nameError.textContent = "Please enter your name.";
    } else if (rawName.length > 50) {
      valid = false;
      if (showErrors) nameError.textContent = "Name must be 50 characters or fewer.";
    } else {
      nameError.textContent = "";
    }

    if (timeSelect.value === "custom") {
      const mins = Number(customMinutesInput.value);
      if (!Number.isFinite(mins) || mins < 1 || mins > 600) {
        valid = false;
        if (showErrors) customMinutesError.textContent = "Enter 1 to 600 minutes.";
      } else {
        customMinutesError.textContent = "";
      }
    } else {
      customMinutesError.textContent = "";
    }

    const marks = Number(marksPerQInput.value);
    if (!Number.isFinite(marks) || marks <= 0 || marks > 100) {
      valid = false;
      if (showErrors) marksError.textContent = "Marks must be between 0.25 and 100.";
    } else {
      marksError.textContent = "";
    }

    startBtn.disabled = !valid;
    return valid;
  }

  // Segmented controls
  optGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-value]");
    if (!btn) return;
    selectedOptions = Number(btn.dataset.value);
    for (const b of optGroup.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
  });

  negGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-value]");
    if (!btn) return;
    selectedNegative = Number(btn.dataset.value);
    for (const b of negGroup.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
  });

  timeSelect.addEventListener("change", () => {
    const isCustom = timeSelect.value === "custom";
    customMinutesWrap.hidden = !isCustom;
    validateForm(true);
  });

  nameInput.addEventListener("input", () => validateForm(true));
  customMinutesInput.addEventListener("input", () => validateForm(true));
  marksPerQInput.addEventListener("input", () => validateForm(true));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validateForm(true)) return;

    const candidateName = nameInput.value.trim().slice(0, 50);
    const totalQuestions = Number(totalQSelect.value);
    const unlimited = timeSelect.value === "unlimited";
    let durationMs = null;

    if (!unlimited) {
      const minutes =
        timeSelect.value === "custom"
          ? Number(customMinutesInput.value)
          : Number(timeSelect.value);
      durationMs = Math.round(minutes * 60 * 1000);
    }

    const marksPerQ = Number(marksPerQInput.value) || 1;

    startExam({
      candidateName,
      totalQuestions,
      optionsPerQuestion: selectedOptions,
      durationMs,
      unlimited,
      marksPerQ,
      negativeMark: selectedNegative
    });
  });

  // Resume unfinished exam card
  function refreshResumeCard() {
    const saved = loadSession();
    if (saved && (saved.phase === "exam" || saved.phase === "review") && saved.config) {
      const answeredCount = Object.values(saved.answers || {}).filter(Boolean).length;
      const modeText = saved.phase === "review" ? "Ready for review" : "In progress";
      resumeMeta.textContent = `${saved.config.candidateName} • ${answeredCount}/${saved.config.totalQuestions} answered • ${modeText}`;
      resumeCard.hidden = false;
    } else {
      resumeCard.hidden = true;
    }
  }

  resumeBtn.addEventListener("click", () => {
    const saved = loadSession();
    if (saved) {
      hydrateState(saved);
    }
  });

  discardBtn.addEventListener("click", async () => {
    const ok = await openConfirmModal({
      title: "Discard unfinished exam?",
      message: "This will permanently delete the saved session from this device.",
      confirmLabel: "Discard",
      confirmVariant: "danger"
    });
    if (ok) {
      await wipeAllSessionData();
      await resetSession();
      refreshResumeCard();
      showToast("Saved exam discarded.");
    }
  });

  // PWA install prompt
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    installBtn.hidden = true;
    showToast(`${APP_NAME} installed for offline use.`, { variant: "success" });
  });

  installBtn.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === "accepted") {
      installBtn.hidden = true;
    }
    deferredInstallPrompt = null;
  });

  // Past Results History Modal
  historyBtn.addEventListener("click", () => {
    openHistoryModal((container) => {
      renderHistoryList(container);
    });
  });

  function renderHistoryList(container) {
    container.replaceChildren();
    const items = loadHistory();
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "text-muted mb-0";
      empty.textContent = "No saved results yet. Enable 'Save this result to history' on the Review screen to keep a record.";
      container.appendChild(empty);
      return;
    }

    const list = document.createElement("div");
    list.className = "history-list";

    for (const item of items) {
      const card = document.createElement("div");
      card.className = "history-item";

      const info = document.createElement("div");
      const title = document.createElement("div");
      title.className = "fw-bold";
      title.textContent = `${item.name} — Score: ${item.score}`;

      const meta = document.createElement("div");
      meta.className = "history-item__meta";
      const dateStr = new Date(item.date).toLocaleString();
      meta.textContent = `${dateStr} • ${item.correct}✓ ${item.wrong}✗ / ${item.total} Qs • ${formatDurationHuman(item.timeTakenMs)}`;

      info.appendChild(title);
      info.appendChild(meta);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-outline-danger";
      delBtn.setAttribute("aria-label", `Delete result for ${item.name}`);
      delBtn.innerHTML = '<i class="bi bi-trash" aria-hidden="true"></i>';
      delBtn.addEventListener("click", () => {
        deleteHistoryItem(item.id);
        renderHistoryList(container);
      });

      card.appendChild(info);
      card.appendChild(delBtn);
      list.appendChild(card);
    }

    container.appendChild(list);
  }

  validateForm(false);
  refreshResumeCard();

  return {
    resetForm() {
      form.reset();
      selectedOptions = 4;
      selectedNegative = 0;
      for (const b of optGroup.querySelectorAll("button")) {
        b.setAttribute("aria-pressed", String(b.dataset.value === "4"));
      }
      for (const b of negGroup.querySelectorAll("button")) {
        b.setAttribute("aria-pressed", String(b.dataset.value === "0"));
      }
      customMinutesWrap.hidden = true;
      nameError.textContent = "";
      customMinutesError.textContent = "";
      marksError.textContent = "";
      validateForm(false);
      refreshResumeCard();
    },
    refreshResumeCard
  };
}
