export const CONFIG = Object.freeze({ width: 1200, height: 675, fieldTop: 70, fieldBottom: 625, duration: 60 });

export function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

export function circleHit(a, b, padding = 0) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= (a.r || 0) + (b.r || 0) + padding;
}

/** Detects a fast-moving circle crossing a target between rendered frames. */
export function sweptCircleHit(from, to, target, padding = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0
    ? 0
    : clamp(((target.x - from.x) * dx + (target.y - from.y) * dy) / lengthSquared, 0, 1);
  return circleHit(
    { x: from.x + dx * t, y: from.y + dy * t, r: to.r || from.r || 0 },
    target,
    padding
  );
}

export function scoreCatch(streak, perfect = false) {
  const multiplier = Math.min(5, 1 + Math.floor(streak / 3));
  return 100 * multiplier + (perfect ? 50 : 0);
}

export function formatScore(score) { return String(Math.max(0, Math.round(score))).padStart(4, "0"); }

export function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function difficulty(elapsed) {
  const level = clamp(elapsed / CONFIG.duration, 0, 1);
  return { defenderSpeed: 90 + level * 80, ballSpeed: 470 + level * 55 };
}
