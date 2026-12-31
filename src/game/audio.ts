/**
 * Procedural Web Audio marine soundscape:
 * - Rolling ocean surf (slowly modulated pink/brown noise)
 * - Deck wind hiss scaled to speed
 * - Warm outboard engine hum scaled smoothly with throttle & speed
 * - Dual-tone brass marine foghorn with subtle decay
 * Zero external audio files.
 */
export class SeaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private combatDroneGain: GainNode | null = null;
  private combatDroneOsc: OscillatorNode | null = null;
  private silenceUntil = 0;
  private cutsceneSilence = false;
  private lastDrumBeat = 0;
  private muted = false;
  private initialized = false;
  private lastSplashTime = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.65;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Create 3-second seamless brown/pink noise buffer
      const bufferLen = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.032 * white) / 1.032;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.1));
      }
      this.noiseBuffer = buffer;

      // 1. Ambient rolling ocean surf
      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = buffer;
      surfSrc.loop = true;

      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 340;
      surfFilter.Q.value = 0.7;

      const surfGain = ctx.createGain();
      surfGain.gain.value = 0.24;

      surfSrc.connect(surfFilter);
      surfFilter.connect(surfGain);
      surfGain.connect(master);
      surfSrc.start();

      this.surfFilter = surfFilter;
      this.surfGain = surfGain;

      // 2. Wind howl across deck
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 680;
      windFilter.Q.value = 1.6;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.02;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windGain = windGain;
      this.windFilter = windFilter;

      // 2b. Rainstorm hiss / patter bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buffer;
      rainSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1350;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0;

      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      // 3. Outboard engine purr (dual slightly detuned warm oscillators)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 44;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 88;

      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 190;
      engineFilter.Q.value = 1.5;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      osc1.start();
      osc2.start();

      // 4. Layered combat tension drone (fades in smoothly during boss fights)
      const droneOsc = ctx.createOscillator();
      droneOsc.type = 'sawtooth';
      droneOsc.frequency.value = 55;
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 115;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.0;
      droneOsc.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(master);
      droneOsc.start();
      this.combatDroneOsc = droneOsc;
      this.combatDroneGain = droneGain;

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      this.initialized = true;
    } catch {
      // Silently ignore audio errors in restricted headless environments
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.65, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(
    time: number,
    speed: number,
    throttleActual: number,
    waveAmplitudeScale: number,
    waveImpact: number,
    paused: boolean,
    rainIntensity = 0,
    windSpeedKnots = 6,
    combatTension = 0,
  ): void {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    if (paused) {
      this.masterGain?.gain.setTargetAtTime(0.08, now, 0.12);
      return;
    }
    // Silence-beat ducking before massive Resolve bell impact or silent cutscene moments
    const inSilence = this.cutsceneSilence || now < this.silenceUntil;
    const targetMaster = inSilence ? 0.004 : 0.65;
    this.masterGain?.gain.setTargetAtTime(targetMaster, now, inSilence ? 0.04 : 0.14);

    // Layered combat tension drone & subtle rhythmic hand drum
    this.combatDroneGain?.gain.setTargetAtTime(combatTension * 0.065, now, 0.35);
    if (this.combatDroneOsc) {
      this.combatDroneOsc.frequency.setTargetAtTime(55 + Math.sin(time * 0.25) * 4, now, 0.2);
    }
    if (combatTension > 0.3 && now >= this.silenceUntil && now - this.lastDrumBeat > (combatTension > 0.7 ? 0.54 : 0.85)) {
      this.lastDrumBeat = now;
      const dOsc = this.ctx.createOscillator();
      dOsc.type = 'sine';
      dOsc.frequency.setValueAtTime(102, now);
      dOsc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      const dGain = this.ctx.createGain();
      dGain.gain.setValueAtTime(0.085 * combatTension, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      dOsc.connect(dGain);
      dGain.connect(this.masterGain!);
      dOsc.start(now);
      dOsc.stop(now + 0.2);
    }

    const absSpeed = Math.abs(speed);
    const speedNorm = Math.min(1.4, absSpeed / 14);
    const thrNorm = Math.min(1, Math.abs(throttleActual));
    const windNorm = Math.min(1.5, windSpeedKnots / 26);

    // Gently swell ocean surf in rhythm with rolling waves
    const swellWave = 0.5 + 0.5 * Math.sin(time * 0.42);
    const surfVol = 0.16 + 0.14 * waveAmplitudeScale + 0.08 * swellWave + speedNorm * 0.14 + windNorm * 0.09;
    this.surfGain?.gain.setTargetAtTime(Math.min(0.65, surfVol), now, 0.12);
    this.surfFilter?.frequency.setTargetAtTime(260 + waveAmplitudeScale * 170 + speedNorm * 420 + swellWave * 90, now, 0.15);

    // Wind howl responds smoothly to true weather wind speed + gustiness
    this.windGain?.gain.setTargetAtTime(0.02 + speedNorm * 0.11 + windNorm * 0.22, now, 0.15);
    this.windFilter?.frequency.setTargetAtTime(480 + windNorm * 520 + Math.sin(time * 0.7) * 90, now, 0.18);

    // Rain patter bed
    this.rainGain?.gain.setTargetAtTime(rainIntensity * 0.34, now, 0.2);

    // Outboard motor RPM pitch & rumble
    const rpm = 42 + speedNorm * 68 + thrNorm * 30;
    this.engineOsc1?.frequency.setTargetAtTime(rpm, now, 0.09);
    this.engineOsc2?.frequency.setTargetAtTime(rpm * 1.98, now, 0.09);
    this.engineFilter?.frequency.setTargetAtTime(160 + thrNorm * 260 + speedNorm * 180, now, 0.1);
    this.engineGain?.gain.setTargetAtTime(0.02 + thrNorm * 0.09 + speedNorm * 0.055, now, 0.1);

    // Occasional bow splash burst when slamming into a wave crest
    if (waveImpact > 0.45 && now - this.lastSplashTime > 0.65) {
      this.lastSplashTime = now;
      this.playSplash(Math.min(1, waveImpact));
    }
  }

  public playThunder(intensity = 0.85): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 2.8);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45 * intensity, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.18 * intensity, now + 0.9);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 3.2);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.2);
    src.stop(now + 3.4);
  }

  public playSplash(intensity = 0.6): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.45);
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 * intensity, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.55);
  }

  public playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Classic low brass ship horn chord (F2 + A2 slightly detuned)
    const freqs = [130.81, 164.81, 196.0];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.985, now + 1.05);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.linearRampToValueAtTime(640, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(240, now + 1.15);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.09);
      gain.gain.setValueAtTime(0.088, now + 0.62);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.25);
    }
  }

  // --- Sea Monster Combat Procedural SFX ---

  public playMonsterSpawn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep sub-bass breach roar
    for (const baseFreq of [52, 78]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.48);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 1.75);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.5);
      filter.frequency.exponentialRampToValueAtTime(95, now + 1.8);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.9);
    }
    this.playSplash(1.0);
  }

  public playMonsterDespawn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(96, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 1.15);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.15);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.25);
    this.playSplash(0.85);
  }

  public playMonsterWindup(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep rising cryo-charge + frost inhale swirl from mouth
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(58, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.05);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 1.05);
    filter.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.78);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.2);

    // Shimmering crystalline frost whistle
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hpf = this.ctx.createBiquadFilter();
    hpf.type = 'bandpass';
    hpf.frequency.setValueAtTime(1800, now);
    hpf.frequency.exponentialRampToValueAtTime(4200, now + 1.05);
    hpf.Q.value = 2.2;
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.12, now + 0.85);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 1.12);
    src.connect(hpf);
    hpf.connect(sGain);
    sGain.connect(this.masterGain);
    src.start(now, 0.2, 1.15);
  }

  public playFishThrow(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Explosive cryo mouth-blast roar + rushing ice meteor whoosh
    const boom = this.ctx.createOscillator();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(185, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.32, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    boom.connect(bGain);
    bGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.48);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(2100, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.55);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.4, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random(), 0.62);
  }

  public playFishNear(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Brief descending alert whistle so player knows to turn now
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.34);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playDodgeChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25]; // crisp C5 -> E5 shimmer
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.075);

      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, now + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.075, now + idx * 0.075 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.32);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.36);
    });
  }

  public playBoatHit(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Heavy thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);

    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(thudGain);
    thudGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);

    // Timber crunch
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(720, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.32);
    filter.Q.value = 1.0;

    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.36, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    src.connect(filter);
    filter.connect(cGain);
    cGain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.38);
  }

  public playCannonFire(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Punchy low cannon boom
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.38);

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.38, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(bGain);
    bGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.45);

    // Sharp powder crack + lingering echo
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.85);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now, 0, 0.95);
  }

  public playReloadReady(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Crisp brass breech-lock chime
    [880, 1174.66].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.11, now + i * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.5);
    });
  }

  public playMeteorSplash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Heavy sub-bass ice detonation + towering water geyser
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.58);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.42, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    sub.connect(sGain);
    sGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.65);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2800, now);
    lpf.frequency.exponentialRampToValueAtTime(220, now + 0.95);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.48, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    src.connect(lpf);
    lpf.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, 1.05);

    // Sparkling shattered ice shards
    for (let i = 0; i < 4; i++) {
      const shard = this.ctx.createOscillator();
      shard.type = 'triangle';
      const delay = 0.03 + i * 0.045;
      shard.frequency.setValueAtTime(1900 + Math.random() * 1600, now + delay);
      shard.frequency.exponentialRampToValueAtTime(950, now + delay + 0.14);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.001, now + delay);
      sg.gain.linearRampToValueAtTime(0.06, now + delay + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.16);
      shard.connect(sg);
      sg.connect(this.masterGain);
      shard.start(now + delay);
      shard.stop(now + delay + 0.18);
    }
  }

  public playMonsterHit(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Massive AAA cannon-impact detonation + shockwave bass drop
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.85);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.55, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.95);

    const blast = this.ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(4200, now);
    lpf.frequency.exponentialRampToValueAtTime(140, now + 1.45);
    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.62, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
    blast.connect(lpf);
    lpf.connect(bGain);
    bGain.connect(this.masterGain);
    blast.start(now, 0, 1.55);

    // Pained resonant ice-beast shriek
    for (const startF of [310, 155]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startF, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(startF * 0.36, now + 0.95);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(startF * 2.4, now + 0.04);
      filter.frequency.exponentialRampToValueAtTime(startF * 0.8, now + 0.95);
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + 0.04);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + 0.04);
      osc.stop(now + 1.05);
    }
  }

  public playMonsterDeath(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Colossal chained multi-stage AAA explosion sequence!
    const blastDelays = [0, 0.18, 0.42, 0.72, 1.1];
    blastDelays.forEach((d, idx) => {
      const pwr = idx === 0 ? 1.0 : 0.65 + (idx === 2 ? 0.25 : 0);
      const sub = this.ctx!.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(210 - idx * 20, now + d);
      sub.frequency.exponentialRampToValueAtTime(18, now + d + 1.2);
      const sg = this.ctx!.createGain();
      sg.gain.setValueAtTime(0.5 * pwr, now + d);
      sg.gain.exponentialRampToValueAtTime(0.001, now + d + 1.25);
      sub.connect(sg);
      sg.connect(this.masterGain!);
      sub.start(now + d);
      sub.stop(now + d + 1.3);

      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const lpf = this.ctx!.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(4800, now + d);
      lpf.frequency.exponentialRampToValueAtTime(110, now + d + 1.9);
      const ng = this.ctx!.createGain();
      ng.gain.setValueAtTime(0.52 * pwr, now + d);
      ng.gain.exponentialRampToValueAtTime(0.001, now + d + 2.0);
      src.connect(lpf);
      lpf.connect(ng);
      ng.connect(this.masterGain!);
      src.start(now + d, Math.random() * 0.6, 2.05);
    });

    // Shattering crystal glacier storm
    for (let i = 0; i < 8; i++) {
      const sh = this.ctx.createOscillator();
      sh.type = 'triangle';
      const d = 0.08 + i * 0.14;
      sh.frequency.setValueAtTime(2400 + Math.random() * 1800, now + d);
      sh.frequency.exponentialRampToValueAtTime(680, now + d + 0.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.28);
      sh.connect(g);
      g.connect(this.masterGain);
      sh.start(now + d);
      sh.stop(now + d + 0.3);
    }

    // Final fading colossal beast bellow
    for (const startF of [190, 96, 54]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(20, now + 2.9);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720, now);
      filter.frequency.exponentialRampToValueAtTime(50, now + 2.9);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 3.0);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 3.05);
    }
    this.playThunder(1.0);
  }

  public playBoatSunk(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [98, 123.47].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 1.5);
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 1.6);
    });
  }

  public setCutsceneSilence(active: boolean): void {
    this.cutsceneSilence = active;
  }

  public playOpeningBell(soft = false): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const scale = soft ? 0.45 : 1.0;
    const partials = [
      { f: 110.0, a: 0.34 * scale, d: 5.5 },
      { f: 220.0, a: 0.22 * scale, d: 4.4 },
      { f: 263.6, a: 0.14 * scale, d: 3.8 },
      { f: 329.6, a: 0.12 * scale, d: 3.2 },
      { f: 440.0, a: 0.08 * scale, d: 2.2 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f, now);
      osc.frequency.exponentialRampToValueAtTime(p.f * 0.996, now + p.d);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.a, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + p.d);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + p.d + 0.08);
    }
  }

  public playChainSnap(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bpf = this.ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(2200, now);
    bpf.frequency.exponentialRampToValueAtTime(520, now + 0.38);
    bpf.Q.value = 3.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(bpf);
    bpf.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 0.45);
  }

  public playGullCry(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.24].forEach((delay, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      const base = idx === 0 ? 1850 : 1620;
      osc.frequency.setValueAtTime(base, now + delay);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + delay + 0.07);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + delay + 0.19);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(0.11, now + delay + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.21);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + delay);
      osc.stop(now + delay + 0.24);
    });
  }

  public playVoiceBlip(who: string, mood: string): void {
    if (!this.ctx || !this.masterGain || this.muted || this.cutsceneSilence) return;
    const now = this.ctx.currentTime;
    const basePitch = who === 'bran' ? 165 : who === 'pym' ? 360 : who === 'ilse' ? 300 : 255;
    const moodMul = mood === 'shock' ? 1.18 : mood === 'sorrow' ? 0.86 : mood === 'smug' ? 1.04 : 1.0;
    const freq = basePitch * moodMul * (0.94 + Math.random() * 0.12);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.9, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public duckForSilence(seconds = 0.42): void {
    if (!this.ctx) return;
    this.silenceUntil = Math.max(this.silenceUntil, this.ctx.currentTime + seconds);
  }

  public playBroadside(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Staggered triple-cannon punch!
    [0, 0.055, 0.11].forEach((delay, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 - idx * 12, now + delay);
      osc.frequency.exponentialRampToValueAtTime(28, now + delay + 0.42);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.32, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.45);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + delay);
      osc.stop(now + delay + 0.48);

      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const lpf = this.ctx!.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(2100, now + delay);
      lpf.frequency.exponentialRampToValueAtTime(160, now + delay + 0.72);
      const ng = this.ctx!.createGain();
      ng.gain.setValueAtTime(0.36, now + delay);
      ng.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.76);
      src.connect(lpf);
      lpf.connect(ng);
      ng.connect(this.masterGain!);
      src.start(now + delay, Math.random() * 0.4, 0.8);
    });
  }

  public playPerfectReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [1046.5, 1318.5, 1568].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.045);
      g.gain.linearRampToValueAtTime(0.14, now + i * 0.045 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.3);
    });
  }

  public playReloadJammed(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playDriftBoost(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bpf = this.ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(420, now);
    bpf.frequency.exponentialRampToValueAtTime(1800, now + 0.25);
    bpf.frequency.exponentialRampToValueAtTime(620, now + 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(bpf);
    bpf.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 0.7);
  }

  public playRepairChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.12, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.5);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.54);
    });
  }

  public playBellToll(full: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep bronze harmonic bell chime (inharmonic partials for real bell resonance!)
    const partials = full
      ? [
          { f: 146.83, a: 0.28, d: 3.2 },
          { f: 293.66, a: 0.22, d: 2.6 },
          { f: 352.4, a: 0.16, d: 2.2 },
          { f: 587.33, a: 0.11, d: 1.5 },
        ]
      : [
          { f: 293.66, a: 0.2, d: 1.6 },
          { f: 440.0, a: 0.12, d: 1.2 },
        ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.a, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + p.d);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + p.d + 0.05);
    }
    if (full) {
      this.duckForSilence(0.42);
    }
  }

  public playRamImpact(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.6);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.48, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.68);
    this.playBoatHit();
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
