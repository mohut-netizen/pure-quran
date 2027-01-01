import { buildEveryAyahUrl } from './share.js';
import { RECITERS, getGlobalAyahNumber, getSurahMeta } from './meta.js';
import { getState, showsOneSurah, updateAudioPrefs } from './store.js';

const AUDIO_CDN = 'https://cdn.islamic.network/quran/audio/128';

export class AudioPlayer {
  constructor({ onStateChange, onError }) {
    this.onStateChange = onStateChange;
    this.onError = onError;

    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.preloadAudio = new Audio();
    this.preloadAudio.preload = 'auto';

    this.active = false;
    this.isPlaying = false;
    this.isLoading = false;
    this.surah = 1;
    this.ayah = 1;
    this.mode = 'continuous'; // what is playing now: 'continuous' | 'single' | 'range'
    // How many times each verse plays, in every mode (Infinity: until stopped). Not saved.
    this.repeat = 1;
    this.repeatCount = 1; // which of those plays this is
    this.range = { surah: 1, fromAyah: 1, toAyah: 7 };
    this.playToken = 0;

    this.bindAudioEvents();
  }

  getReciter() {
    const id = getState().audio?.reciter || 'ar.alafasy';
    return RECITERS.find((r) => r.id === id) || RECITERS[0];
  }

  /** The saved choice in Playback Settings, followed by Play (Listen is always continuous): 'continuous' | 'single'. */
  getPreferredMode() {
    return getState().audio.mode;
  }

  getSpeed() {
    return getState().audio?.speed || 1;
  }

  buildUrl(surah, ayah) {
    const reciter = this.getReciter();
    if (reciter.everyAyahOnly) return buildEveryAyahUrl(reciter, surah, ayah);
    return `${AUDIO_CDN}/${reciter.id}/${getGlobalAyahNumber(surah, ayah)}.mp3`;
  }

  bindAudioEvents() {
    this.audio.addEventListener('playing', () => {
      this.isPlaying = true;
      this.isLoading = false;
      this.audio.playbackRate = this.getSpeed();
      this.emitState();
      this.preloadNext();
    });

    this.audio.addEventListener('pause', () => {
      if (!this.audio.ended) {
        this.isPlaying = false;
        this.emitState();
      }
    });

    this.audio.addEventListener('waiting', () => {
      if (this.active) {
        this.isLoading = true;
        this.emitState();
      }
    });

    this.audio.addEventListener('ended', () => {
      this.handleEnded();
    });

    this.audio.addEventListener('error', () => {
      if (!this.active) return;
      this.isPlaying = false;
      this.isLoading = false;
      this.emitState();
      if (this.onError) this.onError();
    });
  }

  getNextRef(s = this.surah, a = this.ayah) {
    if (this.mode === 'range') {
      if (s !== this.range.surah || a >= this.range.toAyah) return null;
      return { surah: s, ayah: a + 1 };
    }
    const meta = getSurahMeta(s);
    if (a < meta.v) return { surah: s, ayah: a + 1 };
    if (s < 114) return { surah: s + 1, ayah: 1 };
    return null;
  }

  getPrevRef(s = this.surah, a = this.ayah) {
    if (this.mode === 'range') {
      if (s !== this.range.surah || a <= this.range.fromAyah) return null;
      return { surah: s, ayah: a - 1 };
    }
    if (a > 1) return { surah: s, ayah: a - 1 };
    if (s > 1) {
      const prevSurah = s - 1;
      return { surah: prevSurah, ayah: getSurahMeta(prevSurah).v };
    }
    return null;
  }

  preloadNext() {
    if (this.mode === 'single') return;
    const next = this.getNextRef();
    if (!next) return;
    const url = this.buildUrl(next.surah, next.ayah);
    if (this.preloadAudio.src !== url) {
      this.preloadAudio.src = url;
    }
  }

  /** `startAt`: seconds into the first verse. */
  async play({ surah, ayah, mode = null, range = null, startAt = 0 }) {
    if (mode) this.mode = mode;
    if (range) this.range = { ...range };

    const s = Math.max(1, Math.min(114, Number(surah) || 1));
    const maxV = getSurahMeta(s).v;
    const a = Math.max(1, Math.min(maxV, Number(ayah) || 1));

    this.surah = s;
    this.ayah = a;
    this.repeatCount = 1;
    this.active = true;
    this.isLoading = true;
    this.isPlaying = false;

    const token = ++this.playToken;
    const url = this.buildUrl(s, a);
    this.audio.src = url;
    this.audio.playbackRate = this.getSpeed();
    if (startAt) {
      this.audio.addEventListener('loadedmetadata', () => {
        if (token === this.playToken) this.audio.currentTime = startAt;
      }, { once: true });
    }
    this.emitState();

    try {
      await this.audio.play();
      if (token !== this.playToken) return;
      this.isPlaying = true;
      this.isLoading = false;
      this.emitState();
    } catch {
      if (token !== this.playToken) return;
      this.isPlaying = false;
      this.isLoading = false;
      this.emitState();
    }
  }

  playSingle({ surah, ayah }) {
    return this.play({ surah, ayah, mode: 'single' });
  }

  playFrom({ surah, ayah, startAt = 0 }) {
    return this.play({ surah, ayah, startAt, mode: this.getPreferredMode() });
  }

  playRange({ surah, fromAyah, toAyah }) {
    const s = Math.max(1, Math.min(114, Number(surah) || 1));
    const maxV = getSurahMeta(s).v;
    const a1 = Math.max(1, Math.min(maxV, Number(fromAyah) || 1));
    const a2 = Math.max(a1, Math.min(maxV, Number(toAyah) || a1));
    return this.play({
      surah: s,
      ayah: a1,
      mode: 'range',
      range: { surah: s, fromAyah: a1, toAyah: a2 },
    });
  }

  pause() {
    if (this.active) this.audio.pause();
  }

  togglePlayPause() {
    if (!this.active) return;
    if (this.isPlaying) {
      this.audio.pause();
    } else {
      if (this.audio.ended) this.repeatCount = 1;
      this.audio.playbackRate = this.getSpeed();
      this.audio.play().catch(() => {});
    }
  }

  handleEnded() {
    if (this.repeatCount < this.repeat) {
      this.repeatCount += 1;
      this.audio.currentTime = 0;
      this.audio.play().catch(() => {
        this.isPlaying = false;
        this.emitState();
      });
      this.emitState();
      return;
    }
    // A single verse stops here; the Next button can still step on from it
    const next = this.mode === 'single' ? null : this.getNextRef();
    // So does the surah's end, while the reader shows one surah at a time
    if (!next || (next.surah !== this.surah && showsOneSurah())) {
      this.isPlaying = false;
      this.isLoading = false;
      this.emitState();
      return;
    }
    this.play({ surah: next.surah, ayah: next.ayah });
  }

  nextVerse() {
    const next = this.getNextRef();
    if (next) {
      this.play({ surah: next.surah, ayah: next.ayah });
    }
  }

  restartVerse() {
    if (!this.active) return;
    if (this.audio.ended) this.repeatCount = 1;
    this.audio.currentTime = 0;
    if (!this.isPlaying) {
      this.audio.playbackRate = this.getSpeed();
      this.audio.play().catch(() => {});
    }
  }

  prevVerse() {
    const prev = this.getPrevRef();
    if (prev) {
      this.play({ surah: prev.surah, ayah: prev.ayah });
    }
  }

  setMode(mode) {
    if (!['continuous', 'single'].includes(mode)) return;
    updateAudioPrefs({ mode });
    this.mode = mode;
    this.emitState();
  }

  setRepeat(times) {
    this.repeat = times;
    this.emitState();
  }

  setReciter(reciterId) {
    if (!RECITERS.some((r) => r.id === reciterId)) return;
    const prevId = this.getReciter().id;
    updateAudioPrefs({ reciter: reciterId });
    if (this.active && prevId !== reciterId) {
      const wasPlaying = this.isPlaying || this.isLoading;
      this.audio.src = this.buildUrl(this.surah, this.ayah);
      this.audio.playbackRate = this.getSpeed();
      if (wasPlaying) {
        this.isLoading = true;
        this.audio.play().catch(() => {});
      }
    }
    this.emitState();
  }

  /** Whether this verse is playing on its own and paused partway. */
  isPausedSingle(surah, ayah) {
    return this.active && this.mode === 'single' && this.surah === surah && this.ayah === ayah
      && !this.isPlaying && !this.audio.ended && this.audio.currentTime > 0;
  }

  setSpeed(speed) {
    updateAudioPrefs({ speed });
    this.audio.playbackRate = this.getSpeed();
    this.emitState();
  }

  stop() {
    this.playToken++;
    this.active = false;
    this.isPlaying = false;
    this.isLoading = false;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.emitState();
  }

  getSnapshot() {
    return {
      active: this.active,
      isPlaying: this.isPlaying,
      isLoading: this.isLoading,
      surah: this.surah,
      ayah: this.ayah,
      mode: this.mode === 'range' ? 'range' : this.getPreferredMode(),
      playingMode: this.mode,
      range: { ...this.range },
      reciter: this.getReciter(),
      speed: this.getSpeed(),
      repeat: this.repeat,
      repeatCount: Math.min(this.repeatCount, this.repeat),
      hasPrev: Boolean(this.getPrevRef()),
      hasNext: Boolean(this.getNextRef()),
    };
  }

  emitState() {
    if (this.onStateChange) {
      this.onStateChange(this.getSnapshot());
    }
  }
}
