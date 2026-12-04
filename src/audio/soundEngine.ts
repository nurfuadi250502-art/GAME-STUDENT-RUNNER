const YOUTUBE_BGM_VIDEO_ID = 'qvQSLvi_5WA';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      height: string | number;
      width: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private coinPitchStep: number = 0;
  private lastCoinTime: number = 0;

  // BGM state
  private musicPlaying = false;
  private musicPaused = false;
  private musicTimerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private noiseBuffer: AudioBuffer | null = null;

  // YouTube IFrame BGM player (qvQSLvi_5WA - Senam Anak Indonesia Hebat)
  private ytPlayer: YTPlayerInstance | null = null;
  private ytContainer: HTMLElement | null = null;
  private ytReady = false;
  private ytFailed = false;
  private ytInitStarted = false;
  private ytTimeoutId: number | null = null;

  constructor() {
    try {
      const saved = localStorage.getItem('bank_runner_muted');
      if (saved === 'true') this.muted = true;
    } catch {
      // ignore storage failure
    }
    if (typeof window !== 'undefined') {
      this.initYouTubePlayer();
    }
  }

  private initYouTubePlayer(): void {
    if (this.ytInitStarted || typeof document === 'undefined') return;
    this.ytInitStarted = true;

    const mountPlayer = () => {
      if (this.ytPlayer || !window.YT?.Player) return;

      if (!this.ytContainer) {
        const host = document.createElement('div');
        host.id = 'bank-runner-yt-bgm';
        host.setAttribute('aria-hidden', 'true');
        host.style.position = 'fixed';
        host.style.right = '0';
        host.style.bottom = '0';
        host.style.width = '120px';
        host.style.height = '120px';
        host.style.opacity = '0.001';
        host.style.pointerEvents = 'none';
        host.style.overflow = 'hidden';
        host.style.zIndex = '-1';
        document.body.appendChild(host);
        this.ytContainer = host;
      }

      const target = document.createElement('div');
      this.ytContainer.appendChild(target);

      this.ytPlayer = new window.YT.Player(target, {
        height: 120,
        width: 120,
        videoId: YOUTUBE_BGM_VIDEO_ID,
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          loop: 1,
          playlist: YOUTUBE_BGM_VIDEO_ID,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (this.ytTimeoutId !== null) {
              window.clearTimeout(this.ytTimeoutId);
              this.ytTimeoutId = null;
            }
            this.ytReady = true;
            this.ytFailed = false;
            try {
              this.ytPlayer?.setVolume(75);
              if (this.muted) {
                this.ytPlayer?.mute();
              } else {
                this.ytPlayer?.unMute();
                if (this.musicPlaying && !this.musicPaused) {
                  this.stopMusicLoopTimer();
                  this.ytPlayer?.playVideo();
                }
              }
            } catch {
              // ignore player readiness race
            }
          },
          onStateChange: (event) => {
            // 0 = ENDED, 1 = PLAYING
            if (event.data === 1) {
              this.stopMusicLoopTimer();
            } else if (
              event.data === 0 &&
              this.musicPlaying &&
              !this.musicPaused &&
              !this.muted
            ) {
              try {
                this.ytPlayer?.seekTo(0, true);
                this.ytPlayer?.playVideo();
              } catch {
                // ignore
              }
            }
          },
          onError: () => {
            this.activateFallbackMusic();
          },
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
      return;
    }

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      mountPlayer();
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => this.activateFallbackMusic();
      document.head.appendChild(tag);
    }

    // If YouTube IFrame API fails to become ready within 6s (e.g., offline), use cheerful fallback
    this.ytTimeoutId = window.setTimeout(() => {
      if (!this.ytReady) {
        this.activateFallbackMusic();
      }
    }, 6000);
  }

  private activateFallbackMusic(): void {
    if (this.ytTimeoutId !== null) {
      window.clearTimeout(this.ytTimeoutId);
      this.ytTimeoutId = null;
    }
    this.ytFailed = true;
    if (this.musicPlaying && !this.musicPaused && !this.muted) {
      this.resumeMusicLoop();
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem('bank_runner_muted', String(mute));
    } catch {
      // ignore
    }

    if (mute) {
      this.stopMusicLoopTimer();
      if (this.ytReady && this.ytPlayer) {
        try {
          this.ytPlayer.mute();
          this.ytPlayer.pauseVideo();
        } catch {
          // ignore
        }
      }
    } else if (this.musicPlaying && !this.musicPaused) {
      this.playActiveTrack();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ==================== BGM LIFECYCLE ====================
  private playActiveTrack(): void {
    if (this.muted) return;
    if (this.ytReady && !this.ytFailed && this.ytPlayer) {
      this.stopMusicLoopTimer();
      try {
        this.ytPlayer.unMute();
        this.ytPlayer.setVolume(75);
        this.ytPlayer.playVideo();
        return;
      } catch {
        // fall through to fallback if YT throws
      }
    }
    if (this.ytFailed) {
      this.resumeMusicLoop();
    }
  }

  public startMusic(): void {
    this.musicPlaying = true;
    this.musicPaused = false;
    this.stepIndex = 0;
    if (!this.muted) {
      this.playActiveTrack();
    }
  }

  public ensureMusicPlaying(): void {
    if (this.muted) return;
    if (!this.musicPlaying) {
      this.musicPlaying = true;
      this.musicPaused = false;
      this.stepIndex = 0;
    }
    if (!this.musicPaused) {
      if (this.ytReady && !this.ytFailed && this.ytPlayer) {
        try {
          const state = this.ytPlayer.getPlayerState();
          // 1 = PLAYING, 3 = BUFFERING
          if (state !== 1 && state !== 3) {
            this.ytPlayer.unMute();
            this.ytPlayer.setVolume(75);
            this.ytPlayer.playVideo();
          }
          return;
        } catch {
          // ignore
        }
      }
      if (this.ytFailed && this.musicTimerId === null) {
        this.resumeMusicLoop();
      }
    }
  }

  public pauseMusic(): void {
    this.musicPaused = true;
    this.stopMusicLoopTimer();
    if (this.ytReady && this.ytPlayer) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // ignore
      }
    }
  }

  public resumeMusic(): void {
    if (!this.musicPlaying) {
      this.startMusic();
      return;
    }
    this.musicPaused = false;
    if (!this.muted) {
      this.playActiveTrack();
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.musicPaused = false;
    this.stopMusicLoopTimer();
    if (this.ytReady && this.ytPlayer) {
      try {
        this.ytPlayer.pauseVideo();
        this.ytPlayer.seekTo(0, true);
      } catch {
        // ignore
      }
    }
  }

  private stopMusicLoopTimer(): void {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  // Cheerful C-major school exercise fallback if YouTube embed is unreachable/offline
  private resumeMusicLoop(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.stopMusicLoopTimer();
    this.nextStepTime = ctx.currentTime + 0.05;
    const stepDuration = 60 / 128 / 4;

    this.musicTimerId = window.setInterval(() => {
      if (this.muted || !this.musicPlaying || this.musicPaused) return;
      const c = this.getContext();
      if (!c) return;
      while (this.nextStepTime < c.currentTime + 0.16) {
        this.scheduleFallbackStep(c, this.stepIndex, this.nextStepTime, stepDuration);
        this.nextStepTime += stepDuration;
        this.stepIndex = (this.stepIndex + 1) % 64;
      }
    }, 35);
  }

  private scheduleFallbackStep(
    ctx: AudioContext,
    step: number,
    t: number,
    stepDur: number
  ): void {
    const stepInBar = step % 16;
    const bar = Math.floor(step / 16);

    if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(130, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.09);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    if (stepInBar === 4 || stepInBar === 12) {
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2000, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.11);
    }

    // Bright C -> G -> Am -> F cheerful major progression
    const bassRoots = [130.81, 98.0, 110.0, 87.31];
    const root = bassRoots[bar];
    if (stepInBar % 4 === 0 || stepInBar % 4 === 2) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(stepInBar % 4 === 0 ? root : root * 1.5, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + stepDur * 1.7);
    }

    const melodyByBar: (number | null)[][] = [
      [523.25, null, 659.25, null, 783.99, null, 659.25, null, 587.33, null, 523.25, null, 659.25, null, null, null],
      [392.0, null, 493.88, null, 587.33, null, 659.25, null, 587.33, null, 493.88, null, 392.0, null, null, null],
      [440.0, null, 523.25, null, 659.25, null, 523.25, null, 587.33, null, 523.25, null, 440.0, null, null, null],
      [349.23, null, 440.0, null, 523.25, null, 659.25, null, 587.33, null, 523.25, null, 587.33, null, null, null],
    ];
    const note = melodyByBar[bar][stepInBar];
    if (note) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, t);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + stepDur * 1.8);
    }
  }

  // ==================== SFX ====================
  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.14,
    delay: number = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration
      );
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playLaneShift(): void {
    this.playTone(320, 460, 0.08, 'triangle', 0.09);
  }

  public playJump(): void {
    this.playTone(260, 620, 0.17, 'sine', 0.14);
  }

  public playSlide(): void {
    this.playTone(420, 160, 0.15, 'triangle', 0.11);
  }

  public playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinTime < 650) {
      this.coinPitchStep = Math.min(8, this.coinPitchStep + 1);
    } else {
      this.coinPitchStep = 0;
    }
    this.lastCoinTime = now;
    const base = 780 * Math.pow(1.06, this.coinPitchStep);
    this.playTone(base, base * 1.45, 0.11, 'sine', 0.11);
  }

  public playPowerUp(): void {
    this.playTone(523.25, 523.25, 0.09, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.09, 'triangle', 0.13, 0.07);
    this.playTone(783.99, 1046.5, 0.18, 'triangle', 0.15, 0.14);
  }

  public playHit(): void {
    this.playTone(170, 55, 0.24, 'sawtooth', 0.18);
    this.playTone(110, 42, 0.28, 'square', 0.12, 0.02);
  }

  public playCorrect(): void {
    this.playTone(523.25, 523.25, 0.1, 'triangle', 0.14, 0);
    this.playTone(659.25, 659.25, 0.1, 'triangle', 0.14, 0.09);
    this.playTone(783.99, 1046.5, 0.22, 'sine', 0.16, 0.18);
  }

  public playWrong(): void {
    this.playTone(250, 190, 0.15, 'sawtooth', 0.1, 0);
    this.playTone(190, 140, 0.2, 'sawtooth', 0.1, 0.12);
  }

  public playGateOpen(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.22, 'triangle', 0.14, idx * 0.07);
    });
  }
}

export const soundEngine = new SoundEngine();
