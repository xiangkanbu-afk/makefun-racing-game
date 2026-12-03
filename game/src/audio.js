// Sound made from nothing: a WebAudio engine hum that follows the player's speed, a
// scratchy skid layer while drifting, and short beeps for the countdown, laps and the
// finish. No audio files, no network; everything is synthesised after the first click
// or keypress, and M mutes it all.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 620;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(skidFilter).connect(skidGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function beep(freq, seconds, type = 'square', volume = 0.12) {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    unlock() {
      ensure();
    },
    /** Call every frame: engine pitch follows speed, the skid layer follows sideways slide. */
    update(speedKmh, drifting, running) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const load = running ? Math.min(1, Math.abs(speedKmh) / 235) : 0;
      engineOsc.frequency.setTargetAtTime(52 + load * 165, t, 0.06);
      engineGain.gain.setTargetAtTime(running ? 0.028 + load * 0.05 : 0, t, 0.09);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.34 : 0.16, 'square', 0.14);
    },
    lapBeep() {
      beep(660, 0.1, 'triangle', 0.1);
    },
    boostBeep() {
      beep(990, 0.14, 'sawtooth', 0.07);
    },
    fanfare() {
      beep(523, 0.16, 'triangle', 0.12);
      setTimeout(() => beep(659, 0.16, 'triangle', 0.12), 140);
      setTimeout(() => beep(784, 0.3, 'triangle', 0.12), 280);
    },
    toggleMute() {
      muted = !muted;
      if (ctx && muted) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
  };
}
