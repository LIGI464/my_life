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
    if (!this.graph && AudioEngine) {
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
    this.phase = "ambient";
    if (!this.enabled || !this.ambient.paused) return;
    this.unlockAudio();
    this.level("ambient", 0);
    this.play("ambient");
    this.level("ambient", 0.72, 1.2);
  }

  prepareFinale() {
    this.finale.preload = "metadata";
    if (!this.finale.readyState && this.finale.networkState !== 2) this.finale.load();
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
        if (this.finale.ended) this.finale.currentTime = 0;
        this.level("finale", 0);
        this.play("finale");
        this.level("finale", 0.8, 0.45);
      }
    }
    this.onChange();
  }

  reset() {
    clearTimeout(this.tail);
    for (const name of ["ambient", "finale"]) {
      this[name].pause();
      this.level(name, 0);
      if (this[name].readyState) this[name].currentTime = 0;
    }
    this.phase = "idle";
    this.onChange();
  }
}
