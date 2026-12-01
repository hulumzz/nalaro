const root = document.querySelector<HTMLElement>("[data-case-demo]");
if (root) {
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const channels = [...root.querySelectorAll<HTMLButtonElement>("[data-case-channel]")];
  const stages = [...root.querySelectorAll<HTMLButtonElement>("[data-case-stage]")];
  const scenes = [...root.querySelectorAll<HTMLElement>("[data-case-scene]")];
  const examples: string[] = JSON.parse(root.dataset.examples!);
  const source = get("[data-case-source]");
  const message = get("[data-case-message]");
  const run = get<HTMLButtonElement>("[data-case-run]");
  const pause = get<HTMLButtonElement>("[data-case-pause]");
  const status = get("[data-case-status]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let mode: "idle" | "playing" | "paused" | "done" = "idle";
  let index = 0;
  let timer = 0;
  const clear = () => clearTimeout(timer);

  function paint(next: number, announce = true) {
    root!.dataset.caseMode = mode;
    scenes.forEach((scene, i) => { scene.hidden = i !== next; });
    stages.forEach((stage, i) => stage.setAttribute("aria-pressed", String(i === next)));
    index = next;
    pause.hidden = mode !== "playing" && mode !== "paused";
    pause.textContent = mode === "paused" ? "Lanjutkan" : "Jeda";
    run.textContent = mode === "idle" ? "Putar contoh" : "Ulangi contoh";
    if (announce) status.textContent = stages[index].textContent;
  }

  function tick() {
    clear();
    timer = window.setTimeout(() => {
      if (mode !== "playing") return;
      if (index + 1 >= scenes.length - 1) {
        const moveFocus = document.activeElement === pause;
        mode = "done";
        paint(scenes.length - 1);
        if (moveFocus) run.focus({ preventScroll: true });
        return;
      }
      paint(index + 1);
      tick();
    }, 3200);
  }

  channels.forEach((button, i) => button.addEventListener("click", () => {
    channels.forEach((channel, j) => channel.setAttribute("aria-pressed", String(i === j)));
    source.textContent = button.textContent;
    message.textContent = examples[i];
    clear();
    mode = "idle";
    paint(0);
  }));
  stages.forEach((button, i) => button.addEventListener("click", () => {
    clear();
    mode = "idle";
    paint(i);
  }));
  run.addEventListener("click", () => {
    clear();
    mode = reduced.matches ? "idle" : "playing";
    paint(0);
    if (mode === "playing") tick();
  });
  const stop = () => { if (mode === "playing") { clear(); mode = "paused"; paint(index, false); } };
  pause.addEventListener("click", () => {
    if (mode === "playing") return stop();
    if (mode === "paused") { mode = "playing"; paint(index, false); tick(); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  reduced.addEventListener("change", () => { if (reduced.matches) { clear(); mode = "idle"; paint(index, false); } run.hidden = reduced.matches; });
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stop(); }).observe(root);
  get("[data-case-controls]").hidden = false;
  get("[data-case-stages]").hidden = false;
  run.hidden = reduced.matches;
  paint(0, false);
}
