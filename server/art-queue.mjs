import { ApiError } from "./hero-errors.mjs";

// A single small FIFO for all image calls. A burst can wait instead of being
// dropped, but cannot create an unlimited backlog or spend beyond the provider quota.
export function createArtQueue({ maxPending = 4, maxStarts = 6, windowMs = 60_000, waitMs = 70_000 } = {}) {
  const pending = [], starts = [];
  let running = false, wake;
  const busy = () => new ApiError(429, "ART_BUSY", "Очередь на рисунки занята. Текущие картинки сохранены; попробуй позже.");
  function pump() {
    clearTimeout(wake);
    if (running || !pending.length) return;
    const now = Date.now();
    while (starts.length && starts[0] <= now - windowMs) starts.shift();
    if (starts.length >= maxStarts) {
      wake = setTimeout(pump, Math.max(1, starts[0] + windowMs - now));
      return;
    }
    const job = pending.shift();
    clearTimeout(job.timer);
    running = true;
    starts.push(now);
    Promise.resolve().then(job.work).then(job.resolve, job.reject).finally(() => {
      running = false;
      pump();
    });
  }
  return (work) => new Promise((resolve, reject) => {
    if (pending.length >= maxPending) return reject(busy());
    const job = { work, resolve, reject, timer: setTimeout(() => {
      const index = pending.indexOf(job);
      if (index >= 0) {
        pending.splice(index, 1);
        reject(busy());
        pump();
      }
    }, waitMs) };
    pending.push(job);
    pump();
  });
}
