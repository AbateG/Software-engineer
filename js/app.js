/* app.js — SWE Trainer engine
   Loads data/curriculum.json, renders sidebar navigation, lesson theory,
   and interactive exercises. Progress persists via storage.js (IndexedDB).
   Zero build step, zero external dependencies — works from file:// or any
   static server, fully offline once loaded.
*/

let CURRICULUM = null;
let PROGRESS = {};
let FLAT_LESSONS = []; // flattened list of {stageId, stageTitle, lesson}
let currentIndex = 0;

async function boot() {
  const res = await fetch("data/curriculum.json");
  CURRICULUM = await res.json();
  PROGRESS = await SweStorage.getAllProgress();

  FLAT_LESSONS = [];
  CURRICULUM.stages.forEach(stage => {
    stage.lessons.forEach(lesson => {
      FLAT_LESSONS.push({ stageId: stage.id, stageTitle: stage.title, lesson });
    });
  });

  renderSidebar();
  updateGlobalProgress();

  if (FLAT_LESSONS.length > 0) {
    loadLesson(0);
  } else {
    document.getElementById("lesson-title").textContent = "Aún no hay lecciones cargadas";
  }

  document.getElementById("btn-prev").addEventListener("click", () => {
    if (currentIndex > 0) loadLesson(currentIndex - 1);
  });
  document.getElementById("btn-next").addEventListener("click", () => {
    if (currentIndex < FLAT_LESSONS.length - 1) loadLesson(currentIndex + 1);
  });
}

function renderSidebar() {
  const list = document.getElementById("stage-list");
  list.innerHTML = "";

  CURRICULUM.stages.forEach(stage => {
    const li = document.createElement("li");
    li.className = "stage-item";

    const doneCount = stage.lessons.filter(l => PROGRESS[l.id]?.done).length;
    const pct = stage.lessons.length ? Math.round((doneCount / stage.lessons.length) * 100) : 0;

    const titleEl = document.createElement("div");
    titleEl.className = "stage-title";
    titleEl.innerHTML = `<span>${stage.title}</span><span class="stage-pct">${stage.lessons.length ? pct + "%" : "próximamente"}</span>`;
    li.appendChild(titleEl);

    const lessonUl = document.createElement("ul");
    lessonUl.className = "lesson-list";
    stage.lessons.forEach(lesson => {
      const lLi = document.createElement("li");
      const idx = FLAT_LESSONS.findIndex(f => f.lesson.id === lesson.id);
      lLi.className = "lesson-item" + (PROGRESS[lesson.id]?.done ? " done" : "");
      lLi.textContent = lesson.title;
      lLi.dataset.index = idx;
      lLi.addEventListener("click", () => loadLesson(idx));
      lessonUl.appendChild(lLi);
    });
    li.appendChild(lessonUl);
    list.appendChild(li);
  });
}

function loadLesson(index) {
  currentIndex = index;
  const { stageTitle, lesson } = FLAT_LESSONS[index];

  document.getElementById("lesson-title").textContent = lesson.title;
  document.getElementById("lesson-subtitle").textContent = `${stageTitle} · ${lesson.subtitle || ""}`;
  document.getElementById("theory-panel").innerHTML = lesson.theory;

  renderExercises(lesson);

  document.getElementById("lesson-position").textContent = `${index + 1} / ${FLAT_LESSONS.length}`;
  document.getElementById("btn-prev").disabled = index === 0;
  document.getElementById("btn-next").disabled = index === FLAT_LESSONS.length - 1;

  document.querySelectorAll(".lesson-item").forEach(el => {
    el.classList.toggle("active", Number(el.dataset.index) === index);
  });

  window.scrollTo(0, 0);
}

function renderExercises(lesson) {
  const panel = document.getElementById("exercise-panel");
  panel.innerHTML = "";

  (lesson.exercises || []).forEach(ex => {
    const div = document.createElement("div");
    div.className = "exercise";
    div.dataset.exerciseId = ex.id;

    const h4 = document.createElement("h4");
    h4.textContent = ex.question;
    div.appendChild(h4);

    if (ex.type === "multiple-choice") {
      const optsWrap = document.createElement("div");
      optsWrap.className = "exercise-options";
      ex.options.forEach((opt, i) => {
        const optDiv = document.createElement("div");
        optDiv.className = "exercise-option";
        optDiv.textContent = opt;
        optDiv.addEventListener("click", () => {
          const correct = i === ex.answerIndex;
          [...optsWrap.children].forEach(c => c.classList.remove("correct", "incorrect"));
          optDiv.classList.add(correct ? "correct" : "incorrect");
          if (!correct) optsWrap.children[ex.answerIndex].classList.add("correct");
          showFeedback(div, correct, ex.explanation);
          if (correct) markDone(lesson.id);
        });
        optsWrap.appendChild(optDiv);
      });
      div.appendChild(optsWrap);
    }

    if (ex.type === "fill-blank") {
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = "Escribe tu respuesta...";
      div.appendChild(input);

      const btn = document.createElement("button");
      btn.className = "check-btn";
      btn.textContent = "Comprobar";
      btn.addEventListener("click", () => {
        const correct = input.value.trim().toLowerCase() === String(ex.answer).toLowerCase();
        showFeedback(div, correct, ex.explanation);
        if (correct) markDone(lesson.id);
      });
      div.appendChild(btn);
    }

    panel.appendChild(div);
  });
}

function showFeedback(exerciseDiv, correct, explanation) {
  let fb = exerciseDiv.querySelector(".exercise-feedback");
  if (!fb) {
    fb = document.createElement("div");
    fb.className = "exercise-feedback";
    exerciseDiv.appendChild(fb);
  }
  fb.className = "exercise-feedback " + (correct ? "correct" : "incorrect");
  fb.textContent = (correct ? "✓ Correcto. " : "✗ Intenta de nuevo. ") + (explanation || "");
}

async function markDone(lessonId) {
  if (PROGRESS[lessonId]?.done) return;
  await SweStorage.markLessonDone(lessonId, {});
  PROGRESS[lessonId] = { done: true };
  renderSidebar();
  updateGlobalProgress();
  // re-highlight active lesson after sidebar re-render
  document.querySelectorAll(".lesson-item").forEach(el => {
    el.classList.toggle("active", Number(el.dataset.index) === currentIndex);
  });
}

function updateGlobalProgress() {
  const total = FLAT_LESSONS.length;
  const done = FLAT_LESSONS.filter(f => PROGRESS[f.lesson.id]?.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  document.getElementById("global-progress-bar").style.width = pct + "%";
  document.getElementById("global-progress-text").textContent = `${pct}% completado (${done}/${total} lecciones)`;
}

boot();
