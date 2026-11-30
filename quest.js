(() => {
  "use strict";

  const questions = [
    {
      title: "Помнишь ту зиму, когда я тебя уронил?",
      context: "Мне тогда было так хорошо с тобой. В каком году это было?",
      placeholder: "Мне кажется, это был…", label: "Твой ответ про ту зиму", tile: 1,
      photos: ["in-arms", "walk"]
    },
    {
      title: "Помнишь нашу первую встречу после моря?",
      context: "Ай, как же я хотел тебя обнять. С тех пор прошёл почти год. В какой кофте я тогда был?",
      placeholder: "Ты был в кофте…", label: "Твой ответ про кофту", tile: 2,
      photos: ["glasses", "hands"]
    },
    {
      title: "А какие у тебя есть ласковые словечки для меня?",
      context: "Если и вправду хочешь открыть замочек, напиши десять разных. Я уже таю ♡",
      placeholder: "Лучик, …", label: "Твои ласковые словечки", multiline: true, tile: 3,
      photos: ["hairclip", "pigtails"]
    },
    {
      title: "Что меня сшибает с ног при виде тебя?",
      choices: ["Глазки тигрицы", "Фигурка", "Улыбочка"],
      secret: "Всё, что в тебе есть", tile: 4, photos: ["glasses", "violet"]
    },
    {
      title: "Какой год стал для нас самым незабываемым?",
      choices: ["2025?", "2026?"], secret: "Каждый день с тобой незабываем", tile: 5,
      photos: ["walk", "together"]
    },
    {
      title: "Ты меня любишь?",
      context: "Думаю, ты уже догадалась, что код — это день и месяц твоего рождения. Но всё же…",
      choices: ["Да, лучик мой", "Да, котёнок мой", "Да, любовь моя"], tile: 6,
      photos: ["hands", "hug"]
    }
  ];
  const code = "247";
  const progressKey = "winter-letter-v1";
  const memoryAlts = {
    "in-arms": "На осенней прогулке, на руках", walk: "Вдвоём у столба с числом 67",
    glasses: "Мы в очках, голова к голове", hands: "Складываем сердечко ладонями",
    hairclip: "Вместе, с розовой заколкой", pigtails: "Наши смешные хвостики",
    violet: "Поцелуй в фиолетовом свете", together: "Наше домашнее селфи", hug: "Дурачимся и обнимаемся"
  };
  const songInPoint = 40;
  // Times on the original recording. The second chorus repeats 40.421s later.
  const lyricStarts = [67, 107.42];
  const lyricDuration = 5;
  const $ = (selector, root = document) => root.querySelector(selector);
  const card = $("#postcard");
  const page = $("#page");
  const lock = $("#lock");
  const lockHolder = lock.parentElement;
  const valley = $(".valley");
  const wheels = [...lock.querySelectorAll(".wheel")];
  const kiss = $("#kiss-layer");
  const sound = $("#sound");
  const announcement = $("#announcement");
  const welcomeOriginal = page.firstElementChild.cloneNode(true);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const player = new WinterPlayer(updatePlayer);
  const wait = (time) => new Promise(resolve => setTimeout(resolve, time));
  const beat = (time) => wait(motion.matches ? 12 : time);
  let completed = 0;
  let busy = false;
  let secretTimer = 0;
  let lyricFrame = 0;
  let scrubPosition = null;

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function button(text, classes, handle) {
    const el = make("button", classes, text);
    el.type = "button";
    el.addEventListener("click", handle);
    return el;
  }

  function inkText(element, text) {
    const accessible = make("span", "sr-only", text);
    const drawing = make("span");
    drawing.setAttribute("aria-hidden", "true");
    let index = 0;
    for (const part of text.split(/(\s+)/u)) {
      if (!part.trim()) { drawing.append(part); continue; }
      const word = make("span", "word");
      let snowAt = 0;
      for (const char of part) {
        const letter = make("span", "char", char);
        if (snowAt <= 0 && /[абвгдежзиклмнопрстухчшщэюяё]/iu.test(char)) {
          letter.classList.add("snow-letter");
          if (char === char.toUpperCase() || /[бйё]/u.test(char)) letter.classList.add("tall-letter");
          snowAt = 4;
        }
        snowAt--;
        letter.style.setProperty("--delay", Math.min(index++ * 13, 780) + "ms");
        word.append(letter);
      }
      drawing.append(word);
    }
    element.replaceChildren(accessible, drawing);
  }

  function save(kiss = false) {
    try { sessionStorage.setItem(progressKey, JSON.stringify({ completed, kiss })); } catch {}
  }
  function restore() {
    try {
      const value = JSON.parse(sessionStorage.getItem(progressKey));
      if (Number.isInteger(value?.completed) && value.completed >= 0 && value.completed <= questions.length) return value;
    } catch {}
    return null;
  }

  function focusTop(element) {
    window.scrollTo(0, 0);
    element.focus({ preventScroll: true });
  }

  function updateLock(open = false) {
    const revealed = Math.floor(completed / 2);
    const digits = code.slice(0, revealed).split("").join(", ");
    lock.classList.toggle("open", open);
    lock.setAttribute("aria-label", open
      ? "Замочек открыт. Код " + digits
      : "Замочек закрыт. Открыто цифр: " + revealed + " из 3" + (digits ? ". " + digits : ""));
  }

  function setWheel(index, char, lit) {
    const wheel = wheels[index];
    const reel = $(".reel", wheel);
    reel.style.transition = "none";
    reel.style.transform = "";
    reel.replaceChildren(make("b", "", char));
    wheel.classList.toggle("lit", lit);
  }

  async function roll(index, duration = 740) {
    const target = code[index];
    const reel = $(".reel", wheels[index]);
    if (!motion.matches) {
      const digits = ["?", "8", "1", "9", "0", "3", target];
      reel.style.transition = "none";
      reel.style.transform = "translateY(0)";
      reel.replaceChildren(...digits.map(digit => make("b", "", digit)));
      reel.getBoundingClientRect();
      reel.style.transition = "transform " + duration + "ms cubic-bezier(.2,.72,.2,1)";
      reel.style.transform = "translateY(-" + (digits.length - 1) * 100 + "%)";
      await wait(duration + 16);
    }
    setWheel(index, target, true);
    updateLock();
    announcement.textContent = "Открылась цифра " + target;
  }

  function shake() {
    lock.classList.remove("shaking");
    lock.getBoundingClientRect();
    lock.classList.add("shaking");
  }

  function welcome() {
    clearTimeout(secretTimer);
    completed = 0;
    busy = false;
    valley.insertBefore(lockHolder, $("#snow"));
    valley.classList.remove("scene-zoom");
    document.documentElement.classList.remove("in-flight");
    lockHolder.style.removeProperty("transform");
    card.classList.remove("at-lyric", "leaving-quiz", "lock-focus");
    delete card.dataset.ending;
    card.dataset.view = "welcome";
    page.replaceChildren(welcomeOriginal.cloneNode(true));
    restoreWheels();
    const title = $("#welcome-title");
    const first = make("span");
    title.replaceChild(first, title.firstChild);
    inkText(first, "Привет,");
    inkText($("em", title), "солнышко!");
    $("#stamp").addEventListener("click", () => {
      const secret = $("#stamp-secret");
      secret.hidden = !secret.hidden;
      $("#stamp").setAttribute("aria-expanded", String(!secret.hidden));
    });
    $("#stamp").setAttribute("aria-expanded", "false");
    $("#start").addEventListener("click", () => {
      player.startAmbient();
      save();
      renderQuestion();
    }, { once:true });
    window.scrollTo(0, 0);
  }

  function restoreWheels() {
    const amount = Math.floor(completed / 2);
    wheels.forEach((wheel, index) => setWheel(index, index < amount ? code[index] : "?", index < amount));
    updateLock(completed === questions.length);
  }

  function renderQuestion(index = completed) {
    clearTimeout(secretTimer);
    busy = false;
    card.dataset.view = "quiz";
    const question = questions[index];
    const screen = make("section", "question screen");
    screen.setAttribute("aria-labelledby", "question-title");
    screen.innerHTML = '<div class="step-line"><span class="step-count"></span><span class="progress" aria-hidden="true"></span></div><div class="question-art" aria-hidden="true"><i class="sticker"></i></div><h2 id="question-title" tabindex="-1"></h2>';
    $(".step-count", screen).textContent = "Вопрос " + (index + 1) + " из " + questions.length;
    questions.forEach((_, n) => $(".progress", screen).append(make("i", n < index ? "done" : n === index ? "current" : "")));
    $(".sticker", screen).dataset.tile = question.tile;
    const title = $("h2", screen);
    inkText(title, question.title);
    if (question.context) screen.append(make("p", "context", question.context));
    if (question.choices) buildChoices(screen, question, index);
    else buildTextForm(screen, question, index);
    const album = make("div", "memory-pair");
    for (const key of question.photos) {
      const print = make("div", "memory-print");
      const image = make("img");
      image.src = "./assets/memories/" + key + ".webp";
      image.alt = memoryAlts[key];
      image.loading = "lazy";
      image.decoding = "async";
      print.append(image);
      album.append(print);
    }
    screen.append(album);
    const footer = make("div", "question-foot", "от лучика ");
    footer.append(make("span", "", "♡"));
    screen.append(footer);
    page.replaceChildren(screen);
    focusTop(title);
    if (index === 5) player.prepareFinale();
  }

  function buildTextForm(screen, question, index) {
    const form = make("form", "answer-form");
    form.noValidate = true;
    const field = make(question.multiline ? "textarea" : "input");
    if (!question.multiline) { field.type = "text"; field.enterKeyHint = "go"; }
    else field.rows = 3;
    field.required = true;
    field.id = "memory-answer";
    field.autocomplete = "off";
    field.placeholder = question.placeholder;
    const label = make("label", "sr-only", question.label);
    label.htmlFor = field.id;
    const error = make("p", "validation", "Напиши хотя бы словечко ♡");
    error.id = "answer-error";
    error.hidden = true;
    error.setAttribute("role", "alert");
    field.setAttribute("aria-describedby", error.id);
    const submit = make("button", "snow-button primary", "Ответить");
    submit.type = "submit";
    form.append(label, field, error, submit);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (busy || completed !== index) return;
      if (!field.value.trim()) {
        field.setAttribute("aria-invalid", "true");
        error.hidden = false;
        field.focus();
        return;
      }
      field.blur();
      answer(index, submit);
    });
    field.addEventListener("input", () => { error.hidden = true; field.removeAttribute("aria-invalid"); });
    screen.append(form);
  }

  function buildChoices(screen, question, index) {
    const list = make("div", "choice-list");
    for (const item of question.choices) {
      list.append(button(item, "snow-button", event => answer(index, event.currentTarget)));
    }
    if (question.secret) {
      const space = make("div", "secret-space");
      const extra = button("", "snow-button secret-choice", event => answer(index, event.currentTarget));
      extra.append(make("span", "", question.secret), make("small", "", "тыкни на меня"));
      extra.hidden = true;
      space.append(extra);
      list.append(space);
      secretTimer = setTimeout(() => {
        if (!busy && completed === index && screen.isConnected) extra.hidden = false;
      }, 2600);
    }
    screen.append(list);
  }

  async function answer(index, control) {
    if (busy || card.dataset.view !== "quiz" || completed !== index) return;
    busy = true;
    clearTimeout(secretTimer);
    control.classList.add("picked");
    for (const item of page.querySelectorAll("button, input, textarea")) item.disabled = true;
    completed += 1;
    save(completed === 4);
    shake();
    if (completed === 6) {
      player.startFinale();
      card.classList.add("leaving-quiz");
      await beat(180);
      await flyIntoFinale();
      return;
    }
    card.classList.add("lock-focus");
    if (completed === 5) {
      const reply = make("p", "year-reply", "Каждый день с тобой незабываем ♡");
      reply.setAttribute("role", "status");
      $(".choice-list").replaceWith(reply);
    }
    if (completed % 2 === 0) {
      await beat(220);
      await roll(completed / 2 - 1);
    } else {
      await beat(650);
    }
    card.classList.remove("lock-focus");
    await beat(completed === 5 ? 710 : 360);
    if (completed === 4) showKiss();
    else renderQuestion();
  }

  async function showKiss() {
    if (!kiss.hidden) return;
    busy = true;
    const duration = motion.matches ? 2800 : 4600;
    card.classList.add("kiss-still");
    card.inert = true;
    kiss.style.setProperty("--kiss-length", duration + "ms");
    kiss.hidden = false;
    await wait(duration);
    kiss.hidden = true;
    card.inert = false;
    card.classList.remove("kiss-still");
    save();
    renderQuestion();
  }

  function clock(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
  }

  // Only the settled media clock drives the artwork. Slider previews are silent.
  function syncLyric() {
    const words = $(".lyric-words", page);
    if (!words) return;
    const audio = player.finale;
    const songTime = songInPoint + audio.currentTime;
    const settled = player.phase === "finale" && scrubPosition === null
      && player.pendingSeek === null && !audio.seeking && !audio.ended;
    const cue = settled ? lyricStarts.find(start => songTime >= start - 0.65 && songTime < start + lyricDuration) : undefined;
    const elapsed = cue === undefined ? -1 : songTime - cue;
    const visible = elapsed >= 0;
    if (visible !== card.classList.contains("at-lyric")) {
      words.hidden = !visible;
      card.classList.toggle("at-lyric", visible);
      $(".portrait", page).setAttribute("aria-hidden", String(visible));
      if (visible) announcement.textContent = "Моё солнце, я люблю тебя";
      else {
        announcement.textContent = "";
        card.style.removeProperty("--lyric-mix");
        card.style.removeProperty("--shake-x");
        card.style.removeProperty("--shake-y");
      }
    }
    if (visible) {
      const edge = audio.paused ? 1 : Math.min(1, elapsed / 0.75, (lyricDuration - elapsed) / 0.85);
      const mix = edge * edge * (3 - 2 * edge);
      const tremble = motion.matches || audio.paused ? 0 : mix * (0.65 + 0.35 * Math.cos(elapsed * 5));
      card.style.setProperty("--lyric-mix", mix.toFixed(4));
      card.style.setProperty("--shake-x", (3.4 * tremble * Math.sin(elapsed * 17)).toFixed(2) + "px");
      card.style.setProperty("--shake-y", (1.8 * tremble * Math.sin(elapsed * 14)).toFixed(2) + "px");
    }
    const followClock = cue !== undefined && !audio.paused && !document.hidden;
    if (followClock && !lyricFrame) {
      lyricFrame = requestAnimationFrame(() => { lyricFrame = 0; syncLyric(); });
    } else if (!followClock && lyricFrame) {
      cancelAnimationFrame(lyricFrame);
      lyricFrame = 0;
    }
  }

  function updatePlayer() {
    const isFinal = player.phase === "finale";
    const active = isFinal ? player.finale : player.ambient;
    const playing = player.enabled && !active.paused && !active.ended;
    sound.setAttribute("aria-pressed", String(playing));
    sound.setAttribute("aria-label", playing ? "Выключить музыку" : "Включить музыку");
    const playerView = $("#music-player");
    if (!playerView) return;
    playerView.classList.toggle("playing", playing);
    $("#play-track").setAttribute("aria-label", playing ? "Приостановить «Холод»" : "Слушать «Холод»");
    const length = Number.isFinite(active.duration) ? active.duration : 83.87;
    const slider = $("#seek");
    const max = String(Math.ceil(length * 10) / 10);
    if (scrubPosition === null && slider.max !== max) slider.max = max;
    const position = scrubPosition ?? player.pendingSeek ?? (active.seeking ? slider.valueAsNumber : active.currentTime);
    if (scrubPosition === null && !active.seeking) slider.value = String(position);
    slider.setAttribute("aria-valuetext", clock(songInPoint + position) + " из " + clock(songInPoint + length));
    $("#now").textContent = clock(songInPoint + position);
    $("#length").textContent = clock(songInPoint + length);
    $("#music-error").hidden = !active.error;
    syncLyric();
  }

  function bindSeek(slider) {
    let pointer = null;
    let key = null;
    let releaseTimer = 0;
    const rangeKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"];

    function preview() {
      clearTimeout(releaseTimer);
      scrubPosition = slider.valueAsNumber;
      updatePlayer();
    }

    function commitOnRelease() {
      if (pointer !== null || key !== null) return;
      clearTimeout(releaseTimer);
      // Browsers dispatch the final range change on either side of pointerup.
      releaseTimer = setTimeout(() => {
        if (scrubPosition === null || !slider.isConnected) return;
        const target = scrubPosition;
        scrubPosition = null;
        player.seekFinale(target);
      }, 0);
    }

    function cancel() {
      clearTimeout(releaseTimer);
      pointer = null;
      key = null;
      scrubPosition = null;
      updatePlayer();
    }

    slider.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      pointer = event.pointerId;
      slider.setPointerCapture?.(pointer);
      preview();
    });
    slider.addEventListener("pointerup", event => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      commitOnRelease();
    });
    for (const eventName of ["pointercancel", "lostpointercapture"]) {
      slider.addEventListener(eventName, event => { if (event.pointerId === pointer) cancel(); });
    }
    slider.addEventListener("keydown", event => {
      if (!rangeKeys.includes(event.key)) return;
      key = event.key;
      preview();
    });
    slider.addEventListener("keyup", event => {
      if (event.key !== key) return;
      key = null;
      commitOnRelease();
    });
    slider.addEventListener("blur", () => { if (pointer !== null || key !== null) cancel(); });
    for (const eventName of ["input", "change"]) {
      slider.addEventListener(eventName, () => {
        const current = player.pendingSeek ?? player.finale.currentTime;
        if (eventName === "change" && scrubPosition === null && Math.abs(slider.valueAsNumber - current) < 0.06) return;
        preview();
        commitOnRelease();
      });
    }
  }

  function showFinale(entering = false) {
    busy = entering;
    card.classList.remove("leaving-quiz", "lock-focus");
    card.dataset.view = "final";
    if (entering) card.dataset.ending = "flight";
    else delete card.dataset.ending;
    document.documentElement.classList.toggle("in-flight", entering);
    const screen = $("#finale-template").content.firstElementChild.cloneNode(true);
    $(".final-lock-slot", screen).append(lockHolder);
    $(".polaroid", screen).inert = entering;
    $(".replay", screen).disabled = entering;
    $(".replay", screen).addEventListener("click", () => {
      if (busy) return;
      try { sessionStorage.removeItem(progressKey); } catch {}
      scrubPosition = null;
      player.reset();
      announcement.textContent = "";
      welcome();
    });
    page.replaceChildren(screen);
    $("#play-track").addEventListener("click", () => player.toggle(true));
    bindSeek($("#seek"));
    updatePlayer();
    if (entering) window.scrollTo(0, 0);
    else focusTop($("#final-title"));
  }

  // Both legs move the original lock. Its resting slot stays in the layout
  // while the holder is transformed between viewport-space rectangles.
  function transformTo(rect, slot) {
    if (!slot.width || !slot.height) return "none";
    const x = rect.left + rect.width / 2 - slot.left - slot.width / 2;
    const y = rect.top + rect.height / 2 - slot.top - slot.height / 2;
    return "translate(" + x + "px," + y + "px) scale(" + rect.width / slot.width + ")";
  }

  async function moveLock(from, to, duration) {
    if (motion.matches) return;
    lockHolder.style.transition = "none";
    lockHolder.style.transform = from;
    lockHolder.getBoundingClientRect();
    lockHolder.style.transition = "transform " + duration + "ms cubic-bezier(.36,.01,.2,1)";
    lockHolder.style.transform = to;
    await wait(duration);
    lockHolder.style.removeProperty("transition");
  }

  async function flyIntoFinale() {
    const from = lockHolder.getBoundingClientRect();
    const landscape = valley.getBoundingClientRect();
    showFinale(true);
    const slot = $(".final-lock-slot").getBoundingClientRect();
    const frame = card.getBoundingClientRect();
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight;
    const ratio = 84 / 96;
    const width = Math.min(frame.width * 0.92, height * 0.79 / ratio);
    const peak = {
      width, height: width * ratio,
      left: frame.left + (frame.width - width) / 2,
      top: (viewport?.offsetTop || 0) + (height - width * ratio) / 2
    };
    valley.style.setProperty("--launch-top", landscape.top - frame.top + "px");
    valley.style.setProperty("--launch-height", landscape.height + "px");
    valley.classList.add("scene-zoom");
    const center = transformTo(peak, slot);
    await moveLock(transformTo(from, slot), center, 1250);
    card.dataset.ending = "digits";
    await beat(200);
    await roll(2, 1150);
    await beat(260);
    updateLock(true);
    announcement.textContent = "Замочек открылся. Код 2, 4, 7.";
    await beat(840);
    card.dataset.ending = "label";
    await beat(300);
    card.dataset.ending = "landing";
    await moveLock(center, "none", 1350);
    lockHolder.style.removeProperty("transform");
    delete card.dataset.ending;
    document.documentElement.classList.remove("in-flight");
    $(".polaroid").inert = false;
    $(".replay").disabled = false;
    busy = false;
    $("#final-title").focus({ preventScroll:true });
  }
  sound.addEventListener("click", () => player.toggle(player.phase === "finale" || card.dataset.view === "final"));
  document.addEventListener("visibilitychange", updatePlayer);
  document.addEventListener("click", event => {
    if (card.dataset.view === "quiz" && player.phase === "idle" && !sound.contains(event.target)) player.startAmbient();
  }, true);
  document.addEventListener("pointerdown", event => {
    if (motion.matches || !event.isPrimary || !kiss.hidden || event.target.id === "seek") return;
    const heart = make("i", "tap-heart", "♥");
    heart.setAttribute("aria-hidden", "true");
    heart.style.setProperty("--x", event.clientX + "px");
    heart.style.setProperty("--y", event.clientY + "px");
    heart.style.setProperty("--dx", (Math.random() * 22 - 11) + "px");
    document.body.append(heart);
    setTimeout(() => heart.remove(), 660);
  }, { passive: true });

  const snow = $("#snow");
  for (let n = 0; n < 28; n++) {
    const flake = make("i");
    flake.style.setProperty("--x", ((n * 37.3) % 100) + "%");
    flake.style.setProperty("--s", (n % 3 === 0 ? 3 : 2) + "px");
    flake.style.setProperty("--a", String(0.38 + (n % 4) * 0.14));
    flake.style.setProperty("--t", (5 + n % 7) + "s");
    flake.style.setProperty("--d", (-n * 1.53) + "s");
    snow.append(flake);
  }
  const initial = restore();
  if (!initial) welcome();
  else {
    completed = initial.completed;
    restoreWheels();
    if (completed === 6) { player.restoreFinale(); showFinale(); }
    else if (initial.kiss && completed === 4) { renderQuestion(3); showKiss(); }
    else renderQuestion();
  }
})();
