const SOURCES_BY_TAB = {
  dashboard: ['events', 'absences', 'presence', 'announcements', 'posts', 'polls'],
  announcements: ['announcements'],
  polls: ['polls'],
  sectors: ['posts'],
  services: ['messages', 'activities'],
  inbox: ['messages'],
  support: ['messages', 'activities', 'announcements', 'posts', 'events', 'absences', 'presence', 'polls'],
  scale: ['events', 'absences', 'presence', 'activities', 'messages'],
  management: ['absences', 'presence', 'events', 'messages', 'activities', 'announcements', 'polls'],
  'time-pilot': ['absences', 'presence', 'events'],
};

export function startupSources(tab, { notifications = false, messageDetails = false, activityDetails = false, sectorLink = false } = {}) {
  return [...new Set([
    ...(SOURCES_BY_TAB[tab] || []),
    ...(notifications ? ['messages', 'activities', 'announcements', 'posts', 'polls'] : []),
    ...(messageDetails ? ['messages'] : []),
    ...(activityDetails ? ['activities'] : []),
    ...(sectorLink ? ['posts'] : []),
  ])];
}

export function afterStartupPaint(callback) {
  let secondFrame;
  const finish = () => {
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
    window.cancelAnimationFrame(secondFrame);
    callback();
  };
  const frame = window.requestAnimationFrame(() => {
    secondFrame = window.requestAnimationFrame(finish);
  });
  const timer = window.setTimeout(finish, 250);
  return () => {
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
    window.cancelAnimationFrame(secondFrame);
  };
}

export function startupStatus(status, sources) {
  if (sources.some(source => status[source] === 'error')) return 'error';
  return sources.every(source => status[source] === 'ready') ? 'ready' : 'loading';
}

export function recordStartupTiming(stage, startTime) {
  if (typeof performance.measure !== 'function') return;
  performance.measure(`comunica:startup:${stage}`, { start: startTime });
}

export function scheduleStartupRange(tab, today, selectedDate, needsHistory) {
  if (tab === 'scale') {
    if (needsHistory) return ['', ''];
    const [year, month] = selectedDate.split('-').map(Number);
    const first = new Date(Date.UTC(year, month - 1, -6));
    const last = new Date(Date.UTC(year, month, 7));
    return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
  }
  return [today, today];
}
