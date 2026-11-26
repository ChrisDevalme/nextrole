export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
export const safe = (value) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};
export const urlLink = (url, label) =>
  safe(url)
    ? `<a class="button secondary" href="${esc(safe(url))}" target="_blank" rel="noopener noreferrer">${label}</a>`
    : "";
export const payValue = (amount) =>
  Number.isFinite(Number(amount)) && Number(amount) > 0 ? Number(amount) : null;
