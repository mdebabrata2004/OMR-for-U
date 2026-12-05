/**
 * Lightweight accessible toast notifications.
 */

export function showToast(message, { variant = "default", durationMs = 3500, actionLabel = "", onAction = null } = {}) {
  const region = document.getElementById("toast-region");
  if (!region) return null;

  const toast = document.createElement("div");
  toast.className = "omr-toast" + (variant !== "default" ? ` omr-toast--${variant}` : "");
  toast.setAttribute("role", "status");

  const text = document.createElement("span");
  text.textContent = message;
  toast.appendChild(text);

  if (actionLabel && typeof onAction === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "omr-toast__action";
    btn.textContent = actionLabel;
    btn.addEventListener("click", () => {
      onAction();
      toast.remove();
    });
    toast.appendChild(btn);
  }

  region.appendChild(toast);

  if (durationMs > 0) {
    window.setTimeout(() => {
      toast.remove();
    }, durationMs);
  }

  return toast;
}
