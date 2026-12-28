import { useUi } from '../../contract/uiState';

export type ToneName = 'opened' | 'shortage' | 'victory';

/** Notes as [pitch in Hz, start in seconds, length in seconds]. */
const TONES: Record<ToneName, [number, number, number][]> = {
  opened: [[523, 0, 0.18], [784, 0.12, 0.3]],
  shortage: [[392, 0, 0.25], [294, 0.22, 0.4]],
  victory: [[523, 0, 0.2], [659, 0.16, 0.2], [784, 0.32, 0.2], [1047, 0.48, 0.6]],
};

let context: AudioContext | null = null;

/** A short, soft tone made on the spot. Silent when sound is off or the browser cannot play it. */
export function playTone(name: ToneName): void {
  if (!useUi.getState().settings.sound || typeof AudioContext !== 'function') return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    for (const [pitch, start, length] of TONES[name]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const from = context.currentTime + start;
      oscillator.type = 'sine';
      oscillator.frequency.value = pitch;
      gain.gain.setValueAtTime(0, from);
      gain.gain.linearRampToValueAtTime(0.08, from + 0.03);
      gain.gain.linearRampToValueAtTime(0, from + length);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(from);
      oscillator.stop(from + length);
    }
  } catch {
    // Sound is only decoration: without it the game still tells everything in words.
  }
}
