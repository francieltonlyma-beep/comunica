export function pointDepartments(profile) {
  return [...new Set([
    profile?.dept, profile?.department,
    ...(Array.isArray(profile?.depts) ? profile.depts : []),
    ...(Array.isArray(profile?.departments) ? profile.departments : []),
  ].filter(id => typeof id === 'string' && id))];
}

export function getPunchPosition() {
  return new Promise((resolve, reject) => {
    const unavailable = () => reject(new Error('pointLocation'));
    if (!navigator.geolocation) {
      unavailable();
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      resolve({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });
    }, unavailable, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
  });
}
