export function pointDepartments(profile) {
  return [...new Set([
    profile?.dept, profile?.department,
    ...(Array.isArray(profile?.depts) ? profile.depts : []),
    ...(Array.isArray(profile?.departments) ? profile.departments : []),
  ].filter(id => typeof id === 'string' && id))];
}

const desiredAccuracy = 15;
const acquisitionTimeout = 12000;

export function getPunchPosition(geolocation = navigator.geolocation, timeout = acquisitionTimeout, signal) {
  return new Promise((resolve, reject) => {
    if (!geolocation || signal?.aborted) {
      reject(new Error('pointLocation'));
      return;
    }
    let best;
    let watch;
    let finished = false;
    const stop = () => {
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (watch !== undefined) geolocation.clearWatch(watch);
    };
    const finish = () => {
      stop();
      if (best) resolve(best);
      else reject(new Error('pointLocation'));
    };
    const abort = () => {
      stop();
      reject(new Error('pointLocation'));
    };
    const timer = setTimeout(finish, timeout);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      watch = geolocation.watchPosition(({ coords }) => {
        if (finished) return;
        const { latitude, longitude, accuracy } = coords;
        if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
          !Number.isFinite(accuracy) || accuracy <= 0) return;
        if (!best || accuracy <= best.accuracy) best = { latitude, longitude, accuracy };
        if (accuracy <= desiredAccuracy) finish();
      }, error => {
        if (finished || error.code !== 1) return;
        stop();
        reject(new Error('pointLocation'));
      }, { enableHighAccuracy: true, maximumAge: 0, timeout });
      if (finished) geolocation.clearWatch(watch);
    } catch {
      stop();
      reject(new Error('pointLocation'));
    }
  });
}
