/** The click of the wheel, made by the device itself: no sound file. Without audio the wheel turns silently. */
const START_HZ = 1500;
const END_HZ = 350;
const PITCH_SECONDS = 0.03;
const CLICK_SECONDS = 0.05;
const VOLUME = 0.35;
const SILENT = 0.001;

/** iOS plays the click with the ringer off only for this kind of sound. */
type NavigatorWithSession = Navigator & { audioSession?: { type: string } };

export class WheelSound {
  private context: AudioContext | null = null;

  /** Must be called in the tap itself: iOS allows sound only from there. */
  unlock(win: Window, isHeard = false): void {
    try {
      const { audioSession } = win.navigator as NavigatorWithSession;
      if (audioSession) audioSession.type = "playback";
      this.context ??= new AudioContext();
      if (this.context.state !== "running") void this.context.resume();
      this.click(isHeard ? VOLUME : SILENT * 2);
    } catch {
      this.context = null;
    }
  }

  click(volume = VOLUME): void {
    const { context } = this;
    if (!context) return;
    const now = context.currentTime;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(START_HZ, now);
    tone.frequency.exponentialRampToValueAtTime(END_HZ, now + PITCH_SECONDS);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(SILENT, now + CLICK_SECONDS);
    tone.connect(gain).connect(context.destination);
    tone.start(now);
    tone.stop(now + CLICK_SECONDS);
  }

  close(): void {
    void this.context?.close();
    this.context = null;
  }
}
