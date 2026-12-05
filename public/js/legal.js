/**
 * Legal popup controller for OMR for U.
 * Opens/closes the native <dialog id="legal-dialog">. No data is read or stored.
 * Works offline. Add "/js/legal.js" to PRECACHE_URLS in sw.js and bump the cache version.
 */
(function () {
  "use strict";

  const dialog = document.getElementById("legal-dialog");
  if (!dialog) return;

  let lastOpener = null;

  function openDialog(opener) {
    lastOpener = opener || null;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", ""); // very old browsers: show without modal behaviour
    }
    document.body.classList.add("legal-open");
    const body = dialog.querySelector(".legal-dialog__body");
    if (body) body.scrollTop = 0;
  }

  function closeDialog() {
    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute("open");
      afterClose();
    }
  }

  function afterClose() {
    document.body.classList.remove("legal-open");
    if (lastOpener && typeof lastOpener.focus === "function") lastOpener.focus();
    lastOpener = null;
  }

  // Open buttons (event delegation: works even if the home screen re-renders)
  document.addEventListener("click", function (e) {
    const openBtn = e.target.closest("[data-legal-open]");
    if (openBtn) {
      e.preventDefault();
      openDialog(openBtn);
      return;
    }
    if (e.target.closest("[data-legal-close]")) {
      closeDialog();
      return;
    }
    // Click on the dark backdrop (the click target is the <dialog> itself)
    if (e.target === dialog) closeDialog();
  });

  // Fires for Esc, the close buttons and backdrop click
  dialog.addEventListener("close", afterClose);
})();