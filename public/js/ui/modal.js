/**
 * Accessible modal helper using native <dialog> (focus-trapped, Esc-closable,
 * returns focus to the triggering element on close).
 */

let activeDialog = null;
let returnFocusEl = null;

export function closeActiveModal() {
  if (activeDialog && activeDialog.open) {
    activeDialog.close("dismiss");
  }
}

export function openConfirmModal({
  title,
  message,
  confirmLabel = "Confirm",
  confirmVariant = "primary",
  cancelLabel = "Cancel"
}) {
  return new Promise((resolve) => {
    closeActiveModal();
    returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = document.getElementById("app-confirm-dialog");
    const titleEl = document.getElementById("confirm-dialog-title");
    const bodyEl = document.getElementById("confirm-dialog-body");
    const cancelBtn = document.getElementById("confirm-dialog-cancel");
    const okBtn = document.getElementById("confirm-dialog-ok");

    titleEl.textContent = title;
    bodyEl.textContent = message;
    cancelBtn.textContent = cancelLabel;
    okBtn.textContent = confirmLabel;

    okBtn.className = "btn " + (confirmVariant === "danger" ? "btn-danger" : "btn-omr-primary");

    const cleanup = () => {
      dialog.removeEventListener("close", onClose);
      cancelBtn.removeEventListener("click", onCancel);
      okBtn.removeEventListener("click", onOk);
      activeDialog = null;
      if (returnFocusEl && typeof returnFocusEl.focus === "function") {
        returnFocusEl.focus();
      }
      returnFocusEl = null;
    };

    const onClose = () => {
      const confirmed = dialog.returnValue === "confirm";
      cleanup();
      resolve(confirmed);
    };

    const onCancel = () => {
      dialog.close("cancel");
    };

    const onOk = () => {
      dialog.close("confirm");
    };

    dialog.addEventListener("close", onClose);
    cancelBtn.addEventListener("click", onCancel);
    okBtn.addEventListener("click", onOk);

    activeDialog = dialog;
    dialog.showModal();
  });
}

export function openHistoryModal(renderContentFn) {
  closeActiveModal();
  returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const dialog = document.getElementById("history-dialog");
  const bodyEl = document.getElementById("history-dialog-body");
  const closeBtn = document.getElementById("history-dialog-close");

  bodyEl.replaceChildren();
  renderContentFn(bodyEl);

  const onClose = () => {
    dialog.removeEventListener("close", onClose);
    closeBtn.removeEventListener("click", onBtnClose);
    activeDialog = null;
    if (returnFocusEl && typeof returnFocusEl.focus === "function") {
      returnFocusEl.focus();
    }
    returnFocusEl = null;
  };

  const onBtnClose = () => dialog.close("close");

  dialog.addEventListener("close", onClose);
  closeBtn.addEventListener("click", onBtnClose);

  activeDialog = dialog;
  dialog.showModal();
}
