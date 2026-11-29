window.StickFight = window.StickFight || {};

(function (SF) {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function makeNoiseBuffer(audioCtx, duration) {
    const sampleRate = audioCtx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  const Sound = {
    isEnabled() {
      return enabled;
    },

    toggle() {
      enabled = !enabled;
      return enabled;
    },

    unlock() {
      ensureContext();
    },

    whiff(heavy = false) {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const dur = heavy ? 0.14 : 0.085;

      const src = c.createBufferSource();
      src.buffer = makeNoiseBuffer(c, dur);

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(heavy ? 650 : 1200, now);
      filter.frequency.exponentialRampToValueAtTime(heavy ? 240 : 420, now + dur);
      filter.Q.value = 1.8;

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + dur);
    },

    hit(heavy = false) {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      // Low punch thud
      const osc = c.createOscillator();
      osc.type = heavy ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(heavy ? 175 : 230, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 55, now + (heavy ? 0.16 : 0.095));

      const oscGain = c.createGain();
      oscGain.gain.setValueAtTime(heavy ? 0.34 : 0.24, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.1));

      osc.connect(oscGain);
      oscGain.connect(c.destination);
      osc.start(now);
      osc.stop(now + (heavy ? 0.18 : 0.11));

      // Crisp slap transient
      const noiseDur = heavy ? 0.11 : 0.065;
      const noise = c.createBufferSource();
      noise.buffer = makeNoiseBuffer(c, noiseDur);

      const filter = c.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(heavy ? 700 : 1100, now);

      const nGain = c.createGain();
      nGain.gain.setValueAtTime(heavy ? 0.28 : 0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + noiseDur);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(c.destination);
      noise.start(now);
      noise.stop(now + noiseDur);
    },

    block() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.07);

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 2.5;

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    },

    dash() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const dur = 0.11;

      const src = c.createBufferSource();
      src.buffer = makeNoiseBuffer(c, dur);

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + dur);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + dur);
    },

    jump() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    },

    ko() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.6);
    },

    kokusen() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      // Deep bass drop
      const sub = c.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(190, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.38);

      const subGain = c.createGain();
      subGain.gain.setValueAtTime(0.45, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      sub.connect(subGain);
      subGain.connect(c.destination);
      sub.start(now);
      sub.stop(now + 0.44);

      // Electric crackle burst
      const noise = c.createBufferSource();
      noise.buffer = makeNoiseBuffer(c, 0.28);
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2600, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.28);
      filter.Q.value = 2.0;

      const nGain = c.createGain();
      nGain.gain.setValueAtTime(0.36, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(c.destination);
      noise.start(now);
      noise.stop(now + 0.29);
    },

    castEnergy() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    },

    castFire() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const dur = 0.22;

      const src = c.createBufferSource();
      src.buffer = makeNoiseBuffer(c, dur);
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + dur);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + dur);
    },

    domainExpand() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc1 = c.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(95, now);
      osc1.frequency.exponentialRampToValueAtTime(42, now + 0.75);

      const osc2 = c.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(440, now);
      osc2.frequency.exponentialRampToValueAtTime(220, now + 0.75);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(c.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.82);
      osc2.stop(now + 0.82);
    },

    shieldBreak() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const dur = 0.24;

      const src = c.createBufferSource();
      src.buffer = makeNoiseBuffer(c, dur);
      const filter = c.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1800;

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + dur);
    },

    heal() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1040, now + 0.22);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    },

    ultimate() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      // Massive resonant sub-bass boom
      const sub = c.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(160, now);
      sub.frequency.exponentialRampToValueAtTime(22, now + 0.72);

      const subGain = c.createGain();
      subGain.gain.setValueAtTime(0.42, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      sub.connect(subGain);
      subGain.connect(c.destination);
      sub.start(now);
      sub.stop(now + 0.78);

      // Spatial tear high sweep
      const noise = c.createBufferSource();
      noise.buffer = makeNoiseBuffer(c, 0.45);
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3200, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.45);
      filter.Q.value = 1.6;

      const nGain = c.createGain();
      nGain.gain.setValueAtTime(0.34, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(c.destination);
      noise.start(now);
      noise.stop(now + 0.48);
    },

    parry() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(1760, now + 0.09);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    },

    clap() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const dur = 0.09;

      const src = c.createBufferSource();
      src.buffer = makeNoiseBuffer(c, dur);
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1550;
      filter.Q.value = 2.4;

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + dur);
    },

    summon() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.16);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    },

    jackpot() {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((freq, idx) => {
        const osc = c.createOscillator();
        osc.type = 'triangle';
        const t = now + idx * 0.065;
        osc.frequency.setValueAtTime(freq, t);
        const gain = c.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      });
    },
  };

  SF.Sound = Sound;
})(window.StickFight);
