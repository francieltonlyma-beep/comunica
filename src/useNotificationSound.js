import { useEffect, useRef, useState } from 'react';

const preferenceKey = 'comunica_notification_sound';

function readPreference() {
  try {
    return window.localStorage.getItem(preferenceKey) === 'on';
  } catch {
    return false;
  }
}

function playChime(audio) {
  if (audio?.state !== 'running') return false;

  const start = audio.currentTime;
  const oscillator = audio.createOscillator();
  const volume = audio.createGain();
  oscillator.frequency.setValueAtTime(659.25, start);
  oscillator.frequency.setValueAtTime(880, start + 0.12);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.09, start + 0.025);
  volume.gain.linearRampToValueAtTime(0, start + 0.12);
  volume.gain.linearRampToValueAtTime(0.07, start + 0.145);
  volume.gain.linearRampToValueAtTime(0, start + 0.28);
  oscillator.connect(volume);
  volume.connect(audio.destination);
  oscillator.onended = () => volume.disconnect();
  oscillator.start(start);
  oscillator.stop(start + 0.28);
  return true;
}

export function useNotificationSound() {
  const [enabled, setEnabled] = useState(readPreference);
  const audioRef = useRef(null);
  const nextChimeAt = useRef(0);

  useEffect(() => () => {
    const audio = audioRef.current;
    audioRef.current = null;
    audio?.close().catch(() => {});
  }, []);

  useEffect(() => {
    const syncPreference = event => {
      if (event.key === preferenceKey || event.key === null) setEnabled(readPreference());
    };
    window.addEventListener('storage', syncPreference);
    return () => window.removeEventListener('storage', syncPreference);
  }, []);

  const unlock = async () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      const audio = audioRef.current ?? (audioRef.current = new AudioContext());
      if (audio.state !== 'running') await audio.resume();
      return audio;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (!enabled) return;
    // A browser may require a new interaction after opening or reloading the app.
    const unlockAfterInteraction = () => { void unlock(); };
    window.addEventListener('click', unlockAfterInteraction, true);
    window.addEventListener('keydown', unlockAfterInteraction, true);
    return () => {
      window.removeEventListener('click', unlockAfterInteraction, true);
      window.removeEventListener('keydown', unlockAfterInteraction, true);
    };
  }, [enabled]);

  const setPreference = value => {
    setEnabled(value);
    try {
      window.localStorage.setItem(preferenceKey, value ? 'on' : 'off');
    } catch {
      // The preference stays active for the current page.
    }
    if (value) void unlock();
  };

  const play = () => {
    if (!enabled || document.visibilityState !== 'visible' || !document.hasFocus()) return false;
    const audio = audioRef.current;
    if (audio?.state !== 'running') return false;
    if (audio.currentTime < nextChimeAt.current) return true;
    playChime(audio);
    nextChimeAt.current = audio.currentTime + 0.5;
    return true;
  };

  return { enabled, setPreference, play, preview: async () => playChime(await unlock()) };
}
