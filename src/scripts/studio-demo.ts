type Scenario = { id: string; name: string; lines: string[] };
type Mode = "idle" | "playing" | "paused" | "done";
const demo = document.querySelector<HTMLElement>("[data-studio-demo]");
if (demo) {
  const get = <T extends HTMLElement>(selector: string) => demo.querySelector<T>(selector)!;
  const scenarios: Scenario[] = JSON.parse(demo.dataset.scenarios!);
  const options = [...demo.querySelectorAll<HTMLButtonElement>("[data-demo-option]")];
  const rows = [...demo.querySelectorAll<HTMLElement>("[data-demo-line]")];
  const log = get<HTMLDetailsElement>("[data-demo-log]");
  const run = get<HTMLButtonElement>("[data-demo-run]");
  const pause = get<HTMLButtonElement>("[data-demo-pause]");
  const count = get("[data-demo-count]");
  const command = get("[data-demo-command]");
  const announcement = get("[data-demo-announcement]");
  const desktop = matchMedia("(min-width: 761px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let mode: Mode = "idle";
  let index = 0;
  let completed = 0;
  let timer = 0;
  const cancel = () => window.clearTimeout(timer);

  function paint() {
    demo!.dataset.current = mode;
    count.textContent = String(completed).padStart(2, "0");
    rows.forEach((row, i) => {
      row.dataset.state = i < completed ? "done" : i === completed && mode === "playing" ? "current" : "pending";
      row.querySelector("[data-demo-text]")!.textContent = scenarios[index].lines[i];
    });
    options.forEach((option, i) => option.setAttribute("aria-pressed", String(i === index)));
    command.textContent = scenarios[index].id;
    run.textContent = mode === "idle" ? "Jalankan demo" : "Ulangi";
    pause.hidden = mode !== "playing" && mode !== "paused";
    pause.textContent = mode === "paused" ? "Lanjutkan" : "Jeda";
  }

  function finish() {
    const moveFocus = document.activeElement === pause;
    completed = rows.length;
    mode = "done";
    paint();
    if (moveFocus) run.focus({ preventScroll: true });
    announcement.textContent = `Demo ${scenarios[index].name} selesai. ${completed} tahap.`;
  }

  function advance(delay = 1250) {
    cancel();
    timer = window.setTimeout(() => {
      if (mode !== "playing") return;
      completed += 1;
      if (completed >= rows.length) finish();
      else {
        paint();
        advance();
      }
    }, delay);
  }

  function setPaused() {
    cancel();
    mode = "paused";
    paint();
    announcement.textContent = "Demo dijeda.";
  }

  options.forEach((option, next) => option.addEventListener("click", () => {
    if (next === index) return;
    cancel();
    index = next;
    completed = 0;
    mode = "idle";
    paint();
    announcement.textContent = `Skenario dipilih: ${scenarios[index].name}.`;
  }));

  run.addEventListener("click", () => {
    cancel();
    completed = 0;
    log.open = true;
    if (reduced.matches) return finish();
    mode = "playing";
    paint();
    announcement.textContent = `Menjalankan demo ${scenarios[index].name}.`;
    advance(1000);
  });

  pause.addEventListener("click", () => {
    if (mode === "playing") return setPaused();
    if (mode !== "paused") return;
    if (reduced.matches) return finish();
    mode = "playing";
    log.open = true;
    paint();
    announcement.textContent = "Demo dilanjutkan.";
    advance();
  });

  if (desktop.matches) log.open = true;
  desktop.addEventListener("change", () => { if (mode === "idle") log.open = desktop.matches; });
  reduced.addEventListener("change", () => { if (reduced.matches && mode === "playing") { cancel(); finish(); } });
  document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "playing") setPaused(); });
  paint();
}
