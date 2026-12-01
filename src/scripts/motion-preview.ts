// Only one motion runs at a time. Posters stay available without JS or animation.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const clips = [...document.querySelectorAll<HTMLElement>("[data-motion-src]")].flatMap(figure => {
  const control = figure.querySelector<HTMLButtonElement>("[data-motion-toggle]");
  const stage = figure.querySelector<HTMLElement>("[data-motion-stage]");
  const url = figure.dataset.motionSrc;
  return control && stage && url && /^\/motion\/[a-z-]+\.html$/.test(url)
    ? [{ figure, stage, control, url, ratio: 0, suppressed: false }] : [];
});
type Clip = typeof clips[number];
let active: Clip | undefined;
let playback: HTMLIFrameElement | undefined;
let manual = false;

function stop() {
  playback?.remove();
  if (active) {
    delete active.figure.dataset.playing;
    active.control.setAttribute("aria-label", `Putar ${active.control.dataset.motionTitle}`);
  }
  playback = active = undefined;
}

function start(clip: Clip, clicked = false) {
  if (active === clip) return;
  stop();
  const iframe = document.createElement("iframe");
  iframe.title = clip.control.dataset.motionTitle ?? "Preview";
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.referrerPolicy = "no-referrer";
  iframe.tabIndex = -1;
  iframe.setAttribute("aria-hidden", "true"); // The display is illustrative; its caption and full-size link are outside it.
  iframe.addEventListener("load", () => iframe.classList.add("is-ready"), { once: true });
  iframe.src = clip.url;
  clip.stage.append(iframe);
  playback = iframe;
  active = clip;
  manual = clicked;
  clip.figure.dataset.playing = "";
  clip.control.setAttribute("aria-label", `Hentikan ${clip.control.dataset.motionTitle}`);
}

function covered(clip: Clip) {
  return Boolean(clip.figure.closest(".fold-covered"));
}

function pick() {
  if (reduce.matches || document.hidden) { stop(); return; }
  if (active && !covered(active) && (manual ? active.ratio > 0 : active.ratio >= .45)) return;
  const next = clips.filter(clip => clip.ratio >= .6 && !clip.suppressed && !covered(clip)).sort((a, b) => b.ratio - a.ratio)[0];
  if (next) start(next);
  else stop();
}

const byFigure = new Map(clips.map(clip => [clip.figure, clip]));
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const clip = byFigure.get(entry.target as HTMLElement);
    if (!clip) continue;
    clip.ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
    if (!clip.ratio) clip.suppressed = false;
  }
  pick();
}, { threshold: [0, .01, .45, .6, 1] });

for (const clip of clips) {
  clip.control.hidden = reduce.matches;
  observer.observe(clip.figure);
  clip.control.addEventListener("click", () => {
    if (reduce.matches) return;
    if (active === clip) { clip.suppressed = true; stop(); return; }
    clip.suppressed = false;
    start(clip, true);
  });
}
reduce.addEventListener("change", () => {
  clips.forEach(clip => { clip.control.hidden = reduce.matches; });
  pick();
});
document.addEventListener("visibilitychange", pick);
document.addEventListener("foldvisibilitychange", pick);
