import { EquipmentId, ItemRarity, WeatherType } from './types';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private blowerGain: GainNode | null = null;
  private blowerOsc: OscillatorNode | null = null;
  private blowerNoise: AudioBufferSourceNode | null = null;
  private blowerFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windNoise: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private volume = 0.65;
  private muted = false;
  private alarmTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  startAlarmLoop(): void {
    this.stopAlarmLoop();
    const ring = () => {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain || this.muted) return;
      const now = ctx.currentTime;
      const notes = [880, 1174.66, 880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.12);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.13);
      });
    };
    ring();
    this.alarmTimer = window.setInterval(ring, 1450);
  }

  stopAlarmLoop(): void {
    if (this.alarmTimer !== null) {
      window.clearInterval(this.alarmTimer);
      this.alarmTimer = null;
    }
  }

  playDoorToggle(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 140 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 220 : 105, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playFootstep(onSnow: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    if (onSnow) {
      // Crisp snow crunch via filtered noise burst
      const bufferSize = Math.floor(ctx.sampleRate * 0.09);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150 * pitchJitter;
      filter.Q.value = 1.4;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
    } else {
      // Soft wooden floor tap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.06);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  setBlowerActive(active: boolean, equipmentId: EquipmentId, melting: boolean): void {
    if (!active) {
      if (this.blowerGain && this.ctx) {
        this.blowerGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;

    if (!this.blowerGain) {
      // Create persistent blower sound graph
      this.blowerGain = ctx.createGain();
      this.blowerGain.gain.value = 0.0001;

      this.blowerFilter = ctx.createBiquadFilter();
      this.blowerFilter.type = 'bandpass';
      this.blowerFilter.frequency.value = 500;
      this.blowerFilter.Q.value = 0.9;

      // White noise loop for airflow
      const bufLen = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
      this.blowerNoise = ctx.createBufferSource();
      this.blowerNoise.buffer = buf;
      this.blowerNoise.loop = true;

      // Motor hum oscillator
      this.blowerOsc = ctx.createOscillator();
      this.blowerOsc.type = 'sawtooth';
      this.blowerOsc.frequency.value = 110;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.22;

      this.blowerNoise.connect(this.blowerFilter);
      this.blowerOsc.connect(oscGain);
      oscGain.connect(this.blowerFilter);
      this.blowerFilter.connect(this.blowerGain);
      this.blowerGain.connect(this.masterGain);

      this.blowerNoise.start();
      this.blowerOsc.start();
    }

    const profile: Record<EquipmentId, { freq: number; filter: number; gain: number }> = {
      mini_heater: { freq: 135, filter: 620, gain: 0.09 },
      hair_dryer: { freq: 240, filter: 1200, gain: 0.12 },
      heater_fan: { freq: 165, filter: 850, gain: 0.14 },
      industrial_blower: { freq: 92, filter: 480, gain: 0.18 },
      thermal_melter: { freq: 185, filter: 1550, gain: 0.2 },
    };
    const p = profile[equipmentId];
    const now = ctx.currentTime;
    this.blowerOsc?.frequency.setTargetAtTime(p.freq, now, 0.08);
    this.blowerFilter?.frequency.setTargetAtTime(
      melting ? p.filter * 1.25 : p.filter,
      now,
      0.08,
    );
    this.blowerGain.gain.setTargetAtTime(p.gain, now, 0.06);
  }

  playRewardChime(big = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const freqs = big ? [523.25, 659.25, 783.99, 1046.5] : [698.46, 932.33];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = big ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (0.97 + Math.random() * 0.06), now + idx * 0.065);
      gain.gain.setValueAtTime(0.001, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(big ? 0.16 : 0.09, now + idx * 0.065 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + (big ? 0.28 : 0.14));
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.3);
    });
  }

  playPurchase(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [587.33, 880, 1174.66].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.22);
    });
  }

  playPhoneAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    // Distinctive modern smartphone two-step completion notification chime
    const notes = [
      { f: 783.99, t: 0, d: 0.14 },
      { f: 1046.5, t: 0.12, d: 0.16 },
      { f: 1318.51, t: 0.26, d: 0.28 },
      { f: 1567.98, t: 0.42, d: 0.38 },
    ];
    notes.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + t);
      gain.gain.setValueAtTime(0.001, now + t);
      gain.gain.exponentialRampToValueAtTime(0.18, now + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + d);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + t);
      osc.stop(now + t + d + 0.03);
    });
  }

  playSleepChill(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 2.4);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.7);
  }

  playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.13, now + idx * 0.09 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 1.4);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 1.5);
    });
  }

  setWeatherAmbience(weather: WeatherType, isIndoors: boolean, active: boolean): void {
    if (!active || this.muted) {
      if (this.windGain && this.ctx) {
        this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
      }
      return;
    }

    const baseLevel: Record<WeatherType, { gain: number; freq: number; q: number }> = {
      clear: { gain: 0.0001, freq: 320, q: 0.8 },
      heatwave: { gain: 0.008, freq: 260, q: 0.6 },
      light_snow: { gain: 0.025, freq: 420, q: 1.1 },
      coldwave: { gain: 0.06, freq: 720, q: 2.2 },
      strong_wind: { gain: 0.13, freq: 560, q: 1.8 },
      blizzard: { gain: 0.16, freq: 480, q: 1.5 },
    };
    const cfg = baseLevel[weather];
    if (cfg.gain <= 0.001 && !this.windGain) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.windGain) {
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.0001;

      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 460;
      this.windFilter.Q.value = 1.4;

      const bufLen = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        // Soft pink-ish wind noise
        lastOut = (lastOut + 0.05 * white) / 1.05;
        data[i] = lastOut * 3.2;
      }
      this.windNoise = ctx.createBufferSource();
      this.windNoise.buffer = buf;
      this.windNoise.loop = true;
      this.windNoise.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      this.windNoise.start();
    }

    const now = ctx.currentTime;
    const indoorMuffle = isIndoors ? 0.22 : 1.0;
    const targetFreq = isIndoors ? cfg.freq * 0.55 : cfg.freq;
    this.windFilter?.frequency.setTargetAtTime(targetFreq, now, 0.35);
    this.windFilter?.Q.setTargetAtTime(cfg.q, now, 0.35);
    this.windGain.gain.setTargetAtTime(cfg.gain * indoorMuffle, now, 0.35);
  }

  playWeatherAlert(isSevere: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const notes = isSevere ? [660, 523.25, 660] : [587.33, 783.99, 987.77];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isSevere ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.13);
      gain.gain.setValueAtTime(0.001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(isSevere ? 0.11 : 0.14, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.2);
    });
  }

  playCollapseRumble(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const bufLen = Math.floor(ctx.sampleRate * 0.9);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin((i / bufLen) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(70, now + 0.85);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  playMalfunction(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [320, 210, 140].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      osc.frequency.exponentialRampToValueAtTime(f * 0.6, now + idx * 0.08 + 0.08);
      gain.gain.setValueAtTime(0.09, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.11);
    });
  }

  playRestComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.5);
    });
  }

  playRepairSound(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [520, 740, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      gain.gain.setValueAtTime(0.13, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.14);
    });
  }

  playItemPickup(rarity: ItemRarity): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    const chordMap: Record<ItemRarity, number[]> = {
      common: [587.33, 783.99],
      uncommon: [659.25, 880, 1046.5],
      rare: [523.25, 783.99, 1046.5, 1318.51],
      epic: [440, 659.25, 880, 1174.66, 1567.98],
      legendary: [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98],
      mythic: [392.0, 587.33, 783.99, 987.77, 1318.51, 1760.0],
    };
    const notes = chordMap[rarity];
    const isHigh = rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isHigh ? 'triangle' : 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(isHigh ? 0.16 : 0.11, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (isHigh ? 0.36 : 0.2));
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  playTutorialStep(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  dispose(): void {
    this.stopAlarmLoop();
    try {
      this.blowerOsc?.stop();
      this.blowerNoise?.stop();
      this.windNoise?.stop();
      this.ctx?.close();
    } catch {
      // Ignore audio teardown warnings
    }
    this.ctx = null;
    this.blowerGain = null;
    this.windGain = null;
  }
}
