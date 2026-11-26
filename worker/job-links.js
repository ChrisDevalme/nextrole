export function publicJobUrl(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.hostname !== "serpapi.com"
    )
      return url.href;
  } catch {}
  return "";
}
