// js/timer.js — 타이머 표시/계산 공용 함수 (room.js에서 사용)

// 초 -> "mm:ss" (1시간 이상이면 "h:mm:ss")
export function formatSeconds(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// timerState: { running, endTime(Firestore Timestamp|null), duration(seconds) }
// 반환: 현재 남은 초 (음수 없이 0까지)
export function remainingSeconds(timerState, now = Date.now()) {
  if (!timerState) return 0;
  if (timerState.running && timerState.endTime) {
    const endMs = timerState.endTime.toMillis ? timerState.endTime.toMillis() : timerState.endTime;
    return Math.max(0, (endMs - now) / 1000);
  }
  return Math.max(0, timerState.duration || 0);
}

export function isFinished(timerState, now = Date.now()) {
  return !!(timerState && timerState.running && remainingSeconds(timerState, now) <= 0);
}
