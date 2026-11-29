(() => {
  "use strict";

  const questions = [
    {
      title: "Помнишь ту зиму, когда я тебя уронил?",
      context: "Мне тогда было так хорошо с тобой. В каком году это было?",
      placeholder: "Мне кажется, это был…", label: "Твой ответ про ту зиму", tile: 1
    },
    {
      title: "Помнишь нашу первую встречу после моря?",
      context: "Ай, как же я хотел тебя обнять. С тех пор прошёл почти год. В какой кофте я тогда был?",
      placeholder: "Ты был в кофте…", label: "Твой ответ про кофту", tile: 2
    },
    {
      title: "А какие у тебя есть ласковые словечки для меня?",
      context: "Если и вправду хочешь открыть замочек, напиши десять разных. Я уже таю ♡",
      placeholder: "Лучик, …", label: "Твои ласковые словечки", multiline: true, tile: 3
    },
    {
      title: "Что меня сшибает с ног при виде тебя?",
      choices: ["Глазки тигрицы", "Фигурка", "Улыбочка"],
      secret: "Всё, что в тебе есть", tile: 4
    },
    {
      title: "Какой год стал для нас самым незабываемым?",
      choices: ["2025?", "2026?"], secret: "Каждый день с тобой незабываем", tile: 5
    },
    {
      title: "Ты меня любишь?",
      context: "Думаю, ты уже догадалась, что код — это день и месяц твоего рождения. Но всё же…",
      choices: ["Да, лучик мой", "Да, котёнок мой", "Да, любовь моя"], tile: 6
    }
  ];
  const code = "247";
  const progressKey = "winter-letter-v1";
  const songInPoint = 64;
  const $ = (selector, root = document) => root.querySelector(selector);
  const card = $("#postcard");
  const page = $("#page");
  const lock = $("#lock");
  const wheels = [...lock.querySelectorAll(".wheel")];
  const note = $("#love-note");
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
      for (const char of part) {
        const letter = make("span", "char", char);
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

  async function roll(index) {
    const target = code[index];
    const reel = $(".reel", wheels[index]);
    if (!motion.matches) {
      const digits = ["?", "8", "1", "9", "0", "3", target];
      reel.style.transition = "none";
      reel.style.transform = "translateY(0)";
      reel.replaceChildren(...digits.map(digit => make("b", "", digit)));
      reel.getBoundingClientRect();
      reel.style.transition = "transform 740ms cubic-bezier(.2,.72,.2,1)";
      reel.style.transform = "translateY(-" + (digits.length - 1) * 100 + "%)";
      await wait(755);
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
      }, 2100);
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
    if (completed === 6) player.startFinale();
    if (completed === 5) {
      const reply = make("p", "year-reply", "Каждый день с тобой незабываем ♡");
      reply.setAttribute("role", "status");
      $(".choice-list").replaceWith(reply);
    }
    if (completed % 2 === 0) {
      await beat(135);
      await roll(completed / 2 - 1);
    } else {
      await beat(completed === 5 ? 1350 : 540);
    }
    if (completed === 4) { showKiss(); return; }
    if (completed === 6) {
      updateLock(true);
      announcement.textContent = "Замочек открылся!";
      await beat(690);
      showFinale();
      return;
    }
    renderQuestion();
  }

  function showKiss() {
    busy = true;
    if (!note.open) note.showModal();
    $("#kiss-next").focus({ preventScroll: true });
  }
  note.addEventListener("close", () => {
    if (completed === 4 && card.dataset.view === "quiz") { save(); renderQuestion(); }
  });
  $("#kiss-next").addEventListener("click", () => note.close());

  function clock(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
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
    const length = Number.isFinite(active.duration) ? active.duration : 59.85;
    const slider = $("#seek");
    slider.max = String(length);
    slider.value = String(active.currentTime || 0);
    slider.setAttribute("aria-valuetext", clock(songInPoint + active.currentTime) + " из " + clock(songInPoint + length));
    $("#now").textContent = clock(songInPoint + active.currentTime);
    $("#length").textContent = clock(songInPoint + length);
    $("#music-error").hidden = !active.error;
  }

  function showFinale() {
    busy = false;
    card.dataset.view = "final";
    const screen = make("section", "finale screen");
    screen.setAttribute("aria-labelledby", "final-code");
    screen.innerHTML = '<p class="code-label">Код от твоего замочка</p><h1 class="final-code" id="final-code" tabindex="-1"></h1><figure class="polaroid"><img class="portrait" src="./assets/polaroid.webp" width="960" height="1280" alt="Мы смеёмся вдвоём на солнечной осенней улице"><figcaption class="player" id="music-player"><div class="track"><div><h2>Холод</h2><p class="artist">shadowraze</p></div><span class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div><input class="seek" id="seek" type="range" min="0" max="60" step="0.1" value="0" aria-label="Позиция в треке Холод"><div class="times" aria-hidden="true"><span id="now">1:04</span><span id="length"></span></div><div class="transport"><button class="play" id="play-track" type="button" aria-label="Слушать «Холод»"><i class="play-icon" aria-hidden="true"></i></button></div><p id="music-error" role="status" hidden>Музыка не загрузилась. Тыкни на воспроизведение ещё раз.</p></figcaption></figure>';
    $(".final-code", screen).textContent = code;
    screen.append(button("Пройти ещё раз", "replay", () => {
      try { sessionStorage.removeItem(progressKey); } catch {}
      player.reset();
      announcement.textContent = "";
      welcome();
    }));
    page.replaceChildren(screen);
    $("#play-track").addEventListener("click", () => player.toggle(true));
    $("#seek").addEventListener("input", event => {
      if (Number.isFinite(player.finale.duration)) {
        player.finale.currentTime = Number(event.target.value);
        updatePlayer();
      }
    });
    updatePlayer();
    focusTop($("#final-code"));
  }

  sound.addEventListener("click", () => player.toggle(player.phase === "finale" || card.dataset.view === "final"));
  document.addEventListener("click", event => {
    if (card.dataset.view === "quiz" && player.phase === "idle" && !sound.contains(event.target)) player.startAmbient();
  }, true);
  document.addEventListener("pointerdown", event => {
    if (motion.matches || !event.isPrimary) return;
    const heart = make("i", "tap-heart", "♥");
    heart.setAttribute("aria-hidden", "true");
    heart.style.setProperty("--x", event.clientX + "px");
    heart.style.setProperty("--y", event.clientY + "px");
    heart.style.setProperty("--dx", (Math.random() * 22 - 11) + "px");
    (note.open ? note : document.body).append(heart);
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
