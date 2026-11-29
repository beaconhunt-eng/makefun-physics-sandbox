// Sound, synthesized with WebAudio and nothing else: no audio files, no
// network. Every sound is a short oscillator or filtered-noise burst built in
// code. The context is created on the first user gesture, so the page stays
// silent (and autoplay-safe) until the player interacts.

export function createAudio() {
  let context = null;
  let master = null;
  let rocketGain = null;
  let rocketNoise = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.35;
      master.connect(context.destination);
      // The rocket rumble: looped noise through a low-pass, gain driven by setRocket().
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      rocketNoise = context.createBufferSource();
      rocketNoise.buffer = buffer;
      rocketNoise.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      rocketGain = context.createGain();
      rocketGain.gain.value = 0;
      rocketNoise.connect(filter);
      filter.connect(rocketGain);
      rocketGain.connect(master);
      rocketNoise.start();
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(dur, vol, cutoff) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const len = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    resume,
    click() { tone(660, 0.06, 'sine', 0.25); },
    place() { tone(440, 0.08, 'triangle', 0.3, 620); },
    snap() { noiseBurst(0.12, 0.5, 2400); tone(180, 0.1, 'square', 0.2, 90); },
    thud(power) {
      const vol = Math.min(0.6, 0.15 + power / 2400);
      noiseBurst(0.14, vol, 420);
      tone(90, 0.12, 'sine', vol, 45);
    },
    pop() { tone(520, 0.07, 'sine', 0.3, 880); },
    win() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.22, 'triangle', 0.32), i * 110);
      });
    },
    setRocket(on) {
      if (!ensure() || !rocketGain) return;
      rocketGain.gain.setTargetAtTime(on && !muted ? 0.22 : 0, context.currentTime, 0.08);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      if (rocketGain) rocketGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
  };
}
