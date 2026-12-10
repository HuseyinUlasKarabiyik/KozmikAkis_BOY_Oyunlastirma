const TTS_KEY = 'kozmik_akis_tts';
const CONTRAST_KEY = 'kozmik_akis_high_contrast';

export function getTtsEnabled(): boolean {
  return localStorage.getItem(TTS_KEY) === '1';
}

export function setTtsEnabled(enabled: boolean): void {
  localStorage.setItem(TTS_KEY, enabled ? '1' : '0');
  if (!enabled && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function getHighContrastEnabled(): boolean {
  return localStorage.getItem(CONTRAST_KEY) === '1';
}

export function setHighContrastEnabled(enabled: boolean): void {
  localStorage.setItem(CONTRAST_KEY, enabled ? '1' : '0');
  document.documentElement.classList.toggle('high-contrast', enabled);
}

export function speakTurkish(text: string, interrupt = true): void {
  if (!getTtsEnabled()) return;
  if (!('speechSynthesis' in window)) return;
  try {
    if (interrupt) window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'tr-TR';
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    /* ignore */
  }
}
