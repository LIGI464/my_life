/* Both local excerpts start at their intended in-point. A media-element graph
   gives iOS the same gradual fades as desktop without decoding the whole loop. */
class WinterPlayer {
  constructor(onChange) {
    this.onChange = onChange;
    this.ambient = new Audio("./assets/winter.mp3");
    this.finale = new Audio("./assets/holod.mp3?from=40");
    this.ambient.loop = true;
    this.phase = "idle";
    this.enabled = true;
    this.graph = null;
    this.frames = new Map();
    this.tail = 0;
    this.preparingFinale = false;
    this.seekSource = null;
    this.seekRequest = null;
    this.finale.addEventListener("loadedmetadata", () => this.applyPendingSeek());
    this.finale.addEventListener("seeked", () => {
      if (this.seekRequest?.issued && !this.finale.seeking) this.seekRequest = null;
    });
    for (const audio of [this.ambient, this.finale]) {
      audio.preload = "none";
      audio.setAttribute("playsinline", "");
      for (const event of ["play", "playing", "pause", "ended", "error", "timeupdate", "loadedmetadata", "seeking", "seeked"]) {
        audio.addEventListener(event, () => this.onChange());
      }
    }
  }

  unlockAudio() {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!this.graph && AudioEngine && location.protocol !== "file:") {
      try {
        const context = new AudioEngine();
        this.graph = { context };
        for (const name of ["ambient", "finale"]) {
          const gain = context.createGain();
          const source = context.createMediaElementSource(this[name]);
          source.connect(gain);
          gain.connect(context.destination);
          this.graph[name] = gain.gain;
        }
      } catch {
        // Per-element volume remains available for a channel without a gain node.
      }
    }
    if (this.graph && this.graph.context.state !== "running") {
      this.graph.context.resume().catch(() => {});
    }
  }

  level(name, target, seconds = 0, curve = null) {
    const param = this.graph?.[name];
    if (param) {
      const now = this.graph.context.currentTime;
      const previous = param.value;
      if (typeof param.cancelAndHoldAtTime === "function") {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(previous, now);
      }
      if (!seconds) param.setValueAtTime(target, now);
      else if (!curve) param.linearRampToValueAtTime(target, now + seconds);
      else {
        for (let step = 1; step <= 24; step++) {
          const part = step / 24;
          param.linearRampToValueAtTime(previous + (target - previous) * curve(part), now + seconds * part);
        }
      }
      return;
    }
    const audio = this[name];
    cancelAnimationFrame(this.frames.get(name));
    if (!seconds) { audio.volume = target; return; }
    const initial = audio.volume;
    const start = performance.now();
    const tick = (now) => {
      const part = Math.min(1, (now - start) / (seconds * 1000));
      audio.volume = initial + (target - initial) * (curve ? curve(part) : part);
      if (part < 1) this.frames.set(name, requestAnimationFrame(tick));
    };
    this.frames.set(name, requestAnimationFrame(tick));
  }

  play(name) {
    const audio = this[name];
    if (audio.error) audio.load();
    const result = audio.play();
    if (result) result.catch(() => this.onChange());
  }

  startAmbient() {
    if (this.phase === "finale") return;
    this.prepareFinale();
    this.phase = "ambient";
    if (!this.enabled || !this.ambient.paused) return;
    this.unlockAudio();
    this.level("ambient", 0);
    this.play("ambient");
    this.level("ambient", 0.72, 1.2);
  }

  async prepareFinale() {
    if (this.preparingFinale) return;
    this.preparingFinale = true;
    const audio = this.finale;
    let source = audio.src;
    // A complete local copy supports random access even on static servers
    // that return the entire MP3 for HTTP byte-range requests.
    if (location.protocol !== "file:" && window.fetch && URL.createObjectURL) {
      try {
        const response = await fetch(source);
        if (response.ok) {
          const bytes = await response.arrayBuffer();
          if (bytes.byteLength) source = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
        }
      } catch {
        // The original media URL is also usable offline or with a cached file.
      }
    }
    this.seekSource = source;
    audio.preload = "metadata";
    if (this.pendingSeek !== null) {
      this.applyPendingSeek();
    } else if (audio.paused && !audio.currentTime && audio.src !== source) {
      audio.src = source;
    }
    if (!audio.readyState && audio.paused && audio.networkState !== 2) audio.load();
    this.onChange();
  }

  get pendingSeek() {
    return this.seekRequest?.position ?? null;
  }

  seekFinale(seconds) {
    this.seekRequest = { position: seconds, issued: false };
    this.applyPendingSeek();
    this.onChange();
  }

  applyPendingSeek() {
    const audio = this.finale;
    const request = this.seekRequest;
    if (!request || request.issued || !this.seekSource) return;
    if (audio.src !== this.seekSource) {
      // If playback began before the download finished, switch on the user's
      // next seek, preserving play/pause. Metadata will apply the latest target.
      const playing = !audio.paused && !audio.ended;
      audio.src = this.seekSource;
      if (playing) this.play("finale");
      else audio.load();
      return;
    }
    if (!audio.readyState) return;
    if (Number.isFinite(audio.duration)) request.position = Math.min(request.position, audio.duration);
    request.issued = true;
    audio.currentTime = request.position;
    if (!audio.seeking && Math.abs(audio.currentTime - request.position) < 0.001) this.seekRequest = null;
  }

  startFinale() {
    this.phase = "finale";
    if (this.enabled) {
      this.unlockAudio();
      const smooth = t => t * t * (3 - 2 * t);
      this.level("finale", 0.004);
      this.play("finale");
      this.level("finale", 0.8, 8, t => smooth(Math.max(0, (t - 0.15) / 0.85)) ** 1.35);
      this.level("ambient", 0, 5.2, smooth);
    }
    clearTimeout(this.tail);
    this.tail = setTimeout(() => this.ambient.pause(), 5300);
    this.onChange();
  }

  restoreFinale() {
    this.phase = "finale";
    this.prepareFinale();
  }

  toggle(isFinale) {
    const name = isFinale ? "finale" : "ambient";
    if (this.enabled && !this[name].paused && !this[name].ended) {
      this.enabled = false;
      clearTimeout(this.tail);
      this.ambient.pause();
      this.finale.pause();
    } else {
      this.enabled = true;
      if (name === "ambient") this.startAmbient();
      else {
        this.phase = "finale";
        this.unlockAudio();
        if (this.finale.ended && this.pendingSeek === null) this.finale.currentTime = 0;
        this.level("finale", 0);
        this.play("finale");
        this.level("finale", 0.8, 0.45);
      }
    }
    this.onChange();
  }

  reset() {
    clearTimeout(this.tail);
    this.seekRequest = null;
    for (const name of ["ambient", "finale"]) {
      this[name].pause();
      this.level(name, 0);
      if (this[name].readyState) this[name].currentTime = 0;
    }
    this.phase = "idle";
    this.onChange();
  }
}
