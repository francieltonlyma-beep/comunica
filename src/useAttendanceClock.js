import { useEffect, useState } from 'react';
import { nextAttendanceChange } from './attendanceClock.js';

export function useAttendanceClock(records) {
  const [, refresh] = useState(0);
  useEffect(() => {
    let timer;
    function schedule() {
      clearTimeout(timer);
      if (document.hidden) return;
      const now = new Date();
      timer = setTimeout(update, Math.max(1, nextAttendanceChange(records, now) - Date.now()));
    }
    function update() {
      if (!document.hidden) refresh(value => value + 1);
      schedule();
    }
    schedule();
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [records]);
}
