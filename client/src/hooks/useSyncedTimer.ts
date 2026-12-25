import { useEffect, useState } from 'react';
import type { TimerStateDTO } from '@quiz-platform/shared';

export function useSyncedTimer(timer: TimerStateDTO | undefined) {
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!timer) {
      setRemainingMs(0);
      return;
    }
    if (!timer.enabled) {
      setRemainingMs(0);
      return;
    }

    const offset = timer.serverNow - Date.now();

    const update = () => {
      if (timer.isRunning && !timer.isPaused && timer.endsAt) {
        const serverNowApprox = Date.now() + offset;
        setRemainingMs(Math.max(0, timer.endsAt - serverNowApprox));
      } else {
        setRemainingMs(Math.max(0, timer.remainingMs));
      }
    };

    update();
    if (!timer.isRunning || timer.isPaused) return;

    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [timer]);

  const seconds = Math.ceil(remainingMs / 1000);
  const progress =
    timer && timer.durationMs > 0 ? Math.max(0, Math.min(1, remainingMs / timer.durationMs)) : 0;

  return { remainingMs, seconds, progress };
}
