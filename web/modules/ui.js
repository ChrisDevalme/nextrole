import { esc } from "./html.js";

export const modal = document.querySelector("#modal");
let toastTimer;
export function notify(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.textContent = ""), 3900);
}
export function formData(form) {
  return Object.fromEntries(new FormData(form));
}
export function dialog(title, html) {
  modal.innerHTML = `<div class="heading"><h2 id="dialog-title">${esc(title)}</h2><button class="secondary" data-act="close" aria-label="Close dialog">✕</button></div>${html}`;
  if (!modal.open) modal.showModal();
}
