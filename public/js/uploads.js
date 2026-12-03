/* eslint-disable no-undef */
async function copyTextToClipboard(text) {
  if (
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    await navigator.clipboard.writeText(text);
    return true;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  return copied;
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest(".js-copy-share-link");

  if (!button) return;

  const shareUrl = button.dataset.shareUrl;
  const feedbackEl = button.nextElementSibling;

  if (!shareUrl) return;

  try {
    await copyTextToClipboard(shareUrl);
    if (feedbackEl) {
      feedbackEl.textContent = "Copied!";
      window.setTimeout(() => {
        feedbackEl.textContent = "";
      }, 2000);
    }
  } catch {
    if (feedbackEl) {
      feedbackEl.textContent = "Copy failed";
    }
  }
});

document.addEventListener("click", (event) => {
  const toggleBtn = event.target.closest(".js-share-toggle");
  if (toggleBtn && toggleBtn.dataset.dirId) {
    const row = toggleBtn.closest(".directory-row");
    const popover = row?.querySelector(".js-share-popover");

    document.querySelectorAll(".js-share-popover").forEach((el) => {
      if (el !== popover) el.hidden = true;
    });

    if (popover) {
      popover.hidden = !popover.hidden;
    }

    return;
  }

  const cancelBtn = event.target.closest(".js-cancel-share");
  if (cancelBtn) {
    const popover = cancelBtn.closest(".js-share-popover");
    if (popover) popover.hidden = true;
  }
});
