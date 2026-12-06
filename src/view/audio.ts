export class AudioDirector {
  private context?: AudioContext;
  private master?: GainNode;
  private music?: GainNode;
  private lastHit = 0;
  enabled = false;
  start() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.context.destination);
      this.music = this.context.createGain();
      this.music.gain.value = 0.08;
      this.music.connect(this.master);
      for (const frequency of [65.41, 98, 130.81, 155.56]) {
        const oscillator = this.context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        oscillator.connect(this.music);
        oscillator.start();
      }
    }
    void this.context.resume();
    this.enabled = true;
    this.master!.gain.setTargetAtTime(0.16, this.context.currentTime, 0.1);
  }
  toggle() {
    if (!this.context) {
      this.start();
      return;
    }
    this.enabled = !this.enabled;
    this.master!.gain.setTargetAtTime(this.enabled ? 0.16 : 0, this.context.currentTime, 0.1);
  }
  tension(value: number) {
    if (this.context && this.music)
      this.music.gain.setTargetAtTime(0.07 + value * 0.09, this.context.currentTime, 2);
  }
  cue(type: string) {
    const c = this.context;
    if (!c || !this.enabled) return;
    if ((type === 'hit' || type === 'arrow') && c.currentTime - this.lastHit < 0.12) return;
    if (type === 'hit' || type === 'arrow') this.lastHit = c.currentTime;
    const specs: Record<string, [number, number, number, OscillatorType]> = {
      order: [240, 150, 0.1, 'sine'],
      recruit: [330, 440, 0.17, 'sine'],
      capture: [392, 784, 0.55, 'sine'],
      hit: [95, 40, 0.07, 'triangle'],
      arrow: [600, 180, 0.09, 'triangle'],
      heal: [330, 660, 0.7, 'sine'],
      'cache-warning': [220, 440, 0.65, 'sine'],
      spawn: [200, 300, 0.12, 'sine'],
      speech: [180, 220, 0.06, 'sine'],
    };
    const spec = specs[type];
    if (!spec) return;
    const [a, b, duration, wave] = spec;
    const osc = c.createOscillator(),
      gain = c.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(a, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(b, c.currentTime + duration);
    gain.gain.setValueAtTime(0.001, c.currentTime);
    gain.gain.linearRampToValueAtTime(type === 'hit' ? 0.3 : 0.7, c.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.master!);
    osc.start();
    osc.stop(c.currentTime + duration + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
  dispose() {
    void this.context?.close();
  }
}
