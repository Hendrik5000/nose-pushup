export function studySeconds(start, now) {
  if (!Number.isFinite(start) || !Number.isFinite(now) || now < start) return null;
  const seconds = Math.ceil((now - start) / 1000);
  return seconds <= 86400 ? seconds : null;
}
export function studyClock(seconds) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 86400) return "–";
  const pad = (n) => String(n).padStart(2, "0");
  return pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
}
