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
