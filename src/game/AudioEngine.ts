import { FloorMaterial, GameSettings } from './types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private tensionGain: GainNode | null = null;
  private tensionOsc: OscillatorNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private jumpscareBuffer: AudioBuffer | null = null;
  private preloadedJumpscareBytes: ArrayBuffer | null = null;
  private jumpscareLoading = false;
  private lastJumpscareTime = -10;
  private isStarted = false;
  private lastBreathingTime = 0;
  private lastAmbientCreakTime = 0;

  private masterVolume = 0.8;
  private musicVolume = 0.65;
  private sfxVolume = 0.85;

  public setPreloadedJumpscareBytes(bytes: ArrayBuffer): void {
    this.preloadedJumpscareBytes = bytes;
    if (this.ctx && !this.jumpscareBuffer) {
      this.decodePreloadedJumpscare();
    }
  }

  private decodePreloadedJumpscare(): void {
    if (!this.ctx || !this.preloadedJumpscareBytes || this.jumpscareBuffer || this.jumpscareLoading) return;
    this.jumpscareLoading = true;
    const copy = this.preloadedJumpscareBytes.slice(0);
    this.ctx
      .decodeAudioData(copy)
      .then((decoded) => {
        this.jumpscareBuffer = decoded;
      })
      .catch(() => {
        // Fallback synth sting remains active
      })
      .finally(() => {
        this.jumpscareLoading = false;
      });
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.masterGain.gain.value = this.masterVolume;
    this.musicGain.gain.value = this.musicVolume;
    this.sfxGain.gain.value = this.sfxVolume;

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 2 seconds of white noise for procedural impacts/footsteps
    const sampleRate = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.startAmbientBed();
    if (this.preloadedJumpscareBytes) {
      this.decodePreloadedJumpscare();
    } else {
      this.preloadJumpscareAudio();
    }
    this.isStarted = true;
  }

  private preloadJumpscareAudio(): void {
    if (!this.ctx || this.jumpscareBuffer || this.jumpscareLoading) return;
    this.jumpscareLoading = true;
    fetch('/assets/aistudio/Jumpscare_Sound_Effects__Free_Download__7906af89.mp3')
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('Audio fetch failed'))))
      .then((buf) => (this.ctx ? this.ctx.decodeAudioData(buf) : Promise.reject(new Error('Disposed'))))
      .then((decoded) => {
        this.jumpscareBuffer = decoded;
      })
      .catch(() => {
        // Fallback synth sting remains active if audio decode fails
      })
      .finally(() => {
        this.jumpscareLoading = false;
      });
  }

  public applySettings(settings: GameSettings): void {
    this.masterVolume = settings.masterVolume;
    this.musicVolume = settings.musicVolume;
    this.sfxVolume = settings.sfxVolume;

    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.05);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.05);
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.musicGain || this.isStarted) return;

    // Deep ominous sub-bass drone
    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 135;
    this.droneFilter.Q.value = 2.5;

    const droneLevel = this.ctx.createGain();
    droneLevel.gain.value = 0.22;

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 41.2; // E1

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 61.7; // B1 slightly detuned

    // Slow LFO modulating filter cutoff
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 45;
    lfo.connect(lfoGain);
    lfoGain.connect(this.droneFilter.frequency);

    this.droneOsc1.connect(this.droneFilter);
    this.droneOsc2.connect(this.droneFilter);
    this.droneFilter.connect(droneLevel);
    droneLevel.connect(this.musicGain);

    this.droneOsc1.start();
    this.droneOsc2.start();
    lfo.start();

    // Dynamic chase/tension harmonic layer
    this.tensionGain = this.ctx.createGain();
    this.tensionGain.gain.value = 0.0;

    const tensionFilter = this.ctx.createBiquadFilter();
    tensionFilter.type = 'bandpass';
    tensionFilter.frequency.value = 280;
    tensionFilter.Q.value = 4;

    this.tensionOsc = this.ctx.createOscillator();
    this.tensionOsc.type = 'sawtooth';
    this.tensionOsc.frequency.value = 73.4; // dissonant tritone tension

    this.tensionOsc.connect(tensionFilter);
    tensionFilter.connect(this.tensionGain);
    this.tensionGain.connect(this.musicGain);
    this.tensionOsc.start();
  }

  public updateAtmosphere(
    tensionAmount: number, // 0..1 (proximity + chase)
    isHiding: boolean,
    nowSeconds: number
  ): void {
    if (!this.ctx || !this.tensionGain || !this.droneFilter) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, tensionAmount));
    this.tensionGain.gain.setTargetAtTime(clamped * 0.24, t, 0.25);
    this.droneFilter.frequency.setTargetAtTime(125 + clamped * 210, t, 0.25);

    // Subtle breathing + heartbeat when hiding
    if (isHiding && nowSeconds - this.lastBreathingTime > (clamped > 0.45 ? 0.72 : 1.35)) {
      this.lastBreathingTime = nowSeconds;
      this.playHeartbeat(0.18 + clamped * 0.25);
    }

    // Occasional distant mansion creak
    if (nowSeconds - this.lastAmbientCreakTime > 14 + Math.random() * 10) {
      this.lastAmbientCreakTime = nowSeconds;
      this.playDistantCreak();
    }
  }

  public playFootstep(material: FloorMaterial, running: boolean, crouching: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const vol = crouching ? 0.07 : running ? 0.34 : 0.18;

    // Noise burst shaped by floor material
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    let dur = 0.09;
    if (material === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = 220 + Math.random() * 80;
      filter.Q.value = 2.2;
      dur = 0.11;
      // Subtle floorboard creak chance
      if (Math.random() < (running ? 0.32 : 0.14)) {
        this.playFloorCreak(vol * 0.55);
      }
    } else if (material === 'stone') {
      filter.type = 'lowpass';
      filter.frequency.value = 420 + Math.random() * 120;
      dur = 0.08;
    } else if (material === 'tile') {
      filter.type = 'highpass';
      filter.frequency.value = 850 + Math.random() * 250;
      dur = 0.06;
    } else if (material === 'carpet') {
      filter.type = 'lowpass';
      filter.frequency.value = 190 + Math.random() * 40;
      dur = 0.09;
    } else {
      // gravel
      filter.type = 'bandpass';
      filter.frequency.value = 1100 + Math.random() * 400;
      filter.Q.value = 1.1;
      dur = 0.12;
    }

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(t, Math.random() * 0.6, dur + 0.02);
    noise.stop(t + dur + 0.03);
  }

  public playEnemyFootstep(distance: number, pan: number, running: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    if (distance > 28) return;

    const t = this.ctx.currentTime;
    const attenuation = Math.max(0, 1 - distance / 28);
    const vol = Math.pow(attenuation, 1.5) * (running ? 0.55 : 0.35);
    if (vol < 0.01) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(running ? 92 : 76, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.13);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.sfxGain);

    osc.start(t);
    osc.stop(t + 0.16);
  }

  private playFloorCreak(volume = 0.12): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const startF = 180 + Math.random() * 90;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.linearRampToValueAtTime(startF * 0.72, t + 0.24);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playCreakingFloorboard(volume = 0.55): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const baseFreq = 135 + Math.random() * 35;

    [1, 1.48].forEach((mult, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq * mult, t);
      osc.frequency.linearRampToValueAtTime(baseFreq * mult * 0.66, t + 0.38);
      osc.frequency.linearRampToValueAtTime(baseFreq * mult * 0.76, t + 0.52);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420 + idx * 180, t);
      filter.Q.value = 7.5;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(volume * (idx === 0 ? 0.85 : 0.45), t + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.56);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playBearTrapPlace(distance: number, pan: number): void {
    if (!this.ctx || !this.sfxGain) return;
    if (distance > 36) return;
    const t = this.ctx.currentTime;
    const atten = Math.max(0.14, 1 - distance / 36);
    const vol = Math.pow(atten, 1.15) * 0.68;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.sfxGain);

    // Heavy iron thud + metallic ring clunk
    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145, t);
    thud.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, t);
    thudGain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    thud.connect(thudGain);
    thudGain.connect(panner);
    thud.start(t);
    thud.stop(t + 0.22);

    [460, 715].forEach((freq, i) => {
      if (!this.ctx) return;
      const clink = this.ctx.createOscillator();
      clink.type = 'square';
      clink.frequency.setValueAtTime(freq, t + i * 0.025);
      clink.frequency.exponentialRampToValueAtTime(freq * 0.78, t + 0.18);
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, t + i * 0.025);
      cGain.gain.exponentialRampToValueAtTime(vol * 0.28, t + i * 0.025 + 0.006);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
      clink.connect(cGain);
      cGain.connect(panner);
      clink.start(t + i * 0.025);
      clink.stop(t + 0.22);
    });
  }

  public playBearTrapSnap(distance: number, pan: number): void {
    if (!this.ctx || !this.sfxGain) return;
    if (distance > 42) return;
    const t = this.ctx.currentTime;
    const atten = Math.max(0.18, 1 - distance / 42);
    const vol = Math.pow(atten, 1.05) * 0.92;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.sfxGain);

    // Sharp steel jaw slam + spring twang + noise burst
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1450;
      filter.Q.value = 1.6;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(vol * 0.95, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(panner);
      noise.start(t, 0.1, 0.18);
      noise.stop(t + 0.19);
    }

    [620, 980, 185].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 2 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.52, t + 0.24);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol * (idx === 2 ? 0.55 : 0.34), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playBearTrapRelease(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [340, 490].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.06);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + idx * 0.06 + 0.12);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.17);
    });
  }

  public playGunshot(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 1. Explosive supersonic muzzle crack (white noise transient)
    if (this.noiseBuffer) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const cFilter = this.ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime(3200, t);
      cFilter.frequency.exponentialRampToValueAtTime(800, t + 0.12);
      cFilter.Q.value = 1.4;

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.95, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      crack.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(this.sfxGain);
      crack.start(t, 0.05, 0.2);
      crack.stop(t + 0.22);
    }

    // 2. Heavy sub-bass blast body (punch)
    const kick = this.ctx.createOscillator();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(175, t);
    kick.frequency.exponentialRampToValueAtTime(36, t + 0.28);
    const kGain = this.ctx.createGain();
    kGain.gain.setValueAtTime(0.92, t);
    kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    kick.connect(kGain);
    kGain.connect(this.sfxGain);
    kick.start(t);
    kick.stop(t + 0.38);

    // 3. Distortion / chamber bark
    const body = this.ctx.createOscillator();
    body.type = 'sawtooth';
    body.frequency.setValueAtTime(260, t);
    body.frequency.exponentialRampToValueAtTime(54, t + 0.19);
    const bFilter = this.ctx.createBiquadFilter();
    bFilter.type = 'lowpass';
    bFilter.frequency.setValueAtTime(1400, t);
    bFilter.frequency.exponentialRampToValueAtTime(320, t + 0.25);
    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.55, t);
    bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    body.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(this.sfxGain);
    body.start(t);
    body.stop(t + 0.28);

    // 4. Mansion hall acoustic echo tail
    [110, 185, 290].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const echo = this.ctx.createOscillator();
      echo.type = 'triangle';
      echo.frequency.setValueAtTime(freq, t + 0.04);
      echo.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.75);
      const eGain = this.ctx.createGain();
      eGain.gain.setValueAtTime(0.001, t);
      eGain.gain.setValueAtTime(0.18 / (idx + 1), t + 0.05);
      eGain.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
      echo.connect(eGain);
      eGain.connect(this.sfxGain);
      echo.start(t + 0.04);
      echo.stop(t + 0.8);
    });

    // 5. Mechanical slide action click
    const slide = this.ctx.createOscillator();
    slide.type = 'square';
    slide.frequency.setValueAtTime(840, t + 0.15);
    slide.frequency.exponentialRampToValueAtTime(320, t + 0.21);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, t);
    sGain.gain.setValueAtTime(0.16, t + 0.15);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    slide.connect(sGain);
    sGain.connect(this.sfxGain);
    slide.start(t + 0.15);
    slide.stop(t + 0.24);
  }

  public playEmptyGunClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const click = this.ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(1750, t);
    click.frequency.exponentialRampToValueAtTime(280, t + 0.04);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    click.connect(gain);
    gain.connect(this.sfxGain);
    click.start(t);
    click.stop(t + 0.06);
  }

  public playReloadSound(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Mag slide in
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(450, t);
    osc1.frequency.exponentialRampToValueAtTime(680, t + 0.08);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.22, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc1.connect(g1);
    g1.connect(this.sfxGain);
    osc1.start(t);
    osc1.stop(t + 0.11);

    // Lock latch snap
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(920, t + 0.14);
    osc2.frequency.exponentialRampToValueAtTime(320, t + 0.19);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.001, t);
    g2.gain.setValueAtTime(0.28, t + 0.14);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc2.connect(g2);
    g2.connect(this.sfxGain);
    osc2.start(t + 0.14);
    osc2.stop(t + 0.24);
  }

  public playGunCabinetUnlock(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Heavy key turn & bolt retraction
    [480, 720].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t + idx * 0.08);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + idx * 0.08 + 0.08);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.setValueAtTime(0.26, t + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.1);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + idx * 0.08);
      osc.stop(t + idx * 0.08 + 0.12);
    });

    // Cabinet door creak open
    const creak = this.ctx.createOscillator();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(190, t + 0.2);
    creak.frequency.linearRampToValueAtTime(280, t + 0.55);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 6;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.001, t);
    cGain.gain.setValueAtTime(0.22, t + 0.22);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    creak.connect(filter);
    filter.connect(cGain);
    cGain.connect(this.sfxGain);
    creak.start(t + 0.2);
    creak.stop(t + 0.62);
  }

  public playGrannyDeathSound(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 1. Agonized horror scream / wail (multi-oscillator dissonant bend)
    [310, 360, 415].forEach((baseF, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.linearRampToValueAtTime(baseF * 1.35, t + 0.25);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.42, t + 1.2);

      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(750 + idx * 250, t);
      f.Q.value = 3.5;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.55 / (idx + 1), t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.25);

      osc.connect(f);
      f.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.3);
    });

    // 2. Choking rattle / gasp
    if (this.noiseBuffer) {
      const gasp = this.ctx.createBufferSource();
      gasp.buffer = this.noiseBuffer;
      const gFilter = this.ctx.createBiquadFilter();
      gFilter.type = 'bandpass';
      gFilter.frequency.setValueAtTime(1100, t + 0.15);
      gFilter.frequency.linearRampToValueAtTime(450, t + 0.85);
      gFilter.Q.value = 2.4;

      const gGain = this.ctx.createGain();
      gGain.gain.setValueAtTime(0.001, t);
      gGain.gain.setValueAtTime(0.35, t + 0.18);
      gGain.gain.exponentialRampToValueAtTime(0.001, t + 0.95);

      gasp.connect(gFilter);
      gFilter.connect(gGain);
      gGain.connect(this.sfxGain);
      gasp.start(t + 0.15, 0.2, 0.85);
      gasp.stop(t + 1.05);
    }

    // 3. Heavy body collapse thud onto floor at t + 0.42s
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(95, t + 0.42);
    thud.frequency.exponentialRampToValueAtTime(26, t + 0.72);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.001, t);
    tGain.gain.setValueAtTime(0.68, t + 0.43);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    thud.connect(tGain);
    tGain.connect(this.sfxGain);
    thud.start(t + 0.42);
    thud.stop(t + 0.8);

    // 4. Clatter of dropped cane & lantern
    [540, 780, 1150].forEach((cf, ci) => {
      if (!this.ctx || !this.sfxGain) return;
      const clatter = this.ctx.createOscillator();
      clatter.type = 'square';
      clatter.frequency.setValueAtTime(cf, t + 0.48 + ci * 0.07);
      clatter.frequency.exponentialRampToValueAtTime(cf * 0.6, t + 0.58 + ci * 0.07);
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, t);
      cGain.gain.setValueAtTime(0.2, t + 0.48 + ci * 0.07);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.62 + ci * 0.07);
      clatter.connect(cGain);
      cGain.connect(this.sfxGain);
      clatter.start(t + 0.48 + ci * 0.07);
      clatter.stop(t + 0.65 + ci * 0.07);
    });
  }

  private playDistantCreak(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.8);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.random() * 1.6 - 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.055, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.9);
  }

  public playDoorSound(opening: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 140 : 195, t);
    osc.frequency.linearRampToValueAtTime(opening ? 225 : 115, t + 0.38);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 5.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.44);
  }

  public playLockedRattle(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [0, 0.09].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(290, t + offset);
      osc.frequency.exponentialRampToValueAtTime(110, t + offset + 0.05);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.06);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + offset);
      osc.stop(t + offset + 0.07);
    });
  }

  public playDrawerSlide(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, t);
    filter.frequency.linearRampToValueAtTime(520, t + 0.22);
    filter.Q.value = 2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(t, 0.2, 0.26);
    noise.stop(t + 0.27);
  }

  public playPickup(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.11);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playItemDrop(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.38, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playFlashlightClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.025);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.035);
  }

  public playPuzzleAction(type: 'unlock' | 'smash' | 'snip' | 'power' | 'secret'): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    if (type === 'smash') {
      this.playItemDrop();
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.28);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.32);
    } else if (type === 'snip') {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1800, t);
      osc.frequency.exponentialRampToValueAtTime(260, t + 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.1);
    } else if (type === 'power') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(55, t);
      osc.frequency.linearRampToValueAtTime(120, t + 0.55);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.7);
    } else if (type === 'secret') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(85, t);
      osc.frequency.linearRampToValueAtTime(62, t + 1.1);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.25);
    } else {
      // unlock
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.setValueAtTime(740, t + 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  public playHeartbeat(intensity = 0.2): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [0, 0.18].forEach((delay, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, t + delay);
      osc.frequency.exponentialRampToValueAtTime(28, t + delay + 0.14);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t + delay);
      gain.gain.exponentialRampToValueAtTime(intensity * (idx === 0 ? 1 : 0.7), t + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.16);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + delay);
      osc.stop(t + delay + 0.18);
    });
  }

  public playGrannyFoundJumpscare(nowSeconds: number): void {
    if (!this.ctx || !this.sfxGain) return;
    if (nowSeconds - this.lastJumpscareTime < 6.5) return;
    this.lastJumpscareTime = nowSeconds;

    const t = this.ctx.currentTime;
    if (this.jumpscareBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.jumpscareBuffer;
      const gain = this.ctx.createGain();
      const dur = 4.2;
      gain.gain.setValueAtTime(0.01, t);
      gain.gain.linearRampToValueAtTime(0.92, t + 0.04);
      gain.gain.setValueAtTime(0.92, t + dur - 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(t, 2.68, dur);
      src.stop(t + dur + 0.05);
      return;
    }

    // Immediate synthesized horror sting fallback if audio file is still decoding
    [138.6, 146.8, 277.2, 415.3].forEach((f) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.78, t + 1.1);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  public playCaptureSting(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (this.jumpscareBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.jumpscareBuffer;
      const gain = this.ctx.createGain();
      const dur = 2.6;
      gain.gain.setValueAtTime(0.85, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(t, 10.48, dur);
      src.stop(t + dur + 0.05);
    }

    const freqs = [110, 116.5, 233, 311];
    freqs.forEach((f) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.9);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.95);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  public playBatSwing(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(880, t + 0.09);
    filter.frequency.exponentialRampToValueAtTime(190, t + 0.22);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.45, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

    whoosh.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    whoosh.start(t, 0.3, 0.25);
    whoosh.stop(t + 0.26);
  }

  public playBatHitPlayer(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 1. Solid wooden bat crack
    if (this.noiseBuffer) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const cFilter = this.ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime(1250, t);
      cFilter.frequency.exponentialRampToValueAtTime(280, t + 0.14);
      cFilter.Q.value = 1.5;

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.88, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      crack.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(this.sfxGain);
      crack.start(t, 0.12, 0.19);
      crack.stop(t + 0.2);
    }

    // 2. Heavy chest/skull impact thud
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(135, t);
    thud.frequency.exponentialRampToValueAtTime(34, t + 0.26);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.95, t);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    thud.connect(tGain);
    tGain.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.32);

    // 3. Brief dizzy ear-ring sting
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(2150, t);
    const rGain = this.ctx.createGain();
    rGain.gain.setValueAtTime(0.001, t);
    rGain.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
    rGain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    ring.connect(rGain);
    rGain.connect(this.sfxGain);
    ring.start(t);
    ring.stop(t + 0.58);
  }

  public playVictoryChord(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.16, t + i * 0.07 + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t + i * 0.07);
      osc.stop(t + 2.3);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
