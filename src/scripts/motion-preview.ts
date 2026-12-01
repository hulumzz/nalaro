// Two side-by-side clips can run together; never animate two rows or a covered fold.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const wide = matchMedia("(min-width: 761px)");
const clips = [...document.querySelectorAll<HTMLElement>("[data-motion-src]")].flatMap(figure => {
  const control = figure.querySelector<HTMLButtonElement>("[data-motion-toggle]");
  const stage = figure.querySelector<HTMLElement>("[data-motion-stage]");
  const url = figure.dataset.motionSrc;
  return control && stage && url && /^\/motion\/[a-z-]+\.html$/.test(url)
    ? [{ figure, stage, control, url, ratio: 0, suppressed: false, frame: undefined as HTMLIFrameElement | undefined }] : [];
});
type Clip = typeof clips[number];
let manual: Clip | undefined;

function update(clip: Clip, playing: boolean) {
  clip.figure.toggleAttribute("data-playing", playing);
  clip.control.setAttribute("aria-label", `${playing ? "Hentikan" : "Putar"} ${clip.control.dataset.motionTitle}`);
}
function stop(clip: Clip) {
  if (!clip.frame) return;
  clip.frame.remove();
  clip.frame = undefined;
  update(clip, false);
}
function start(clip: Clip) {
  if (clip.frame) return;
  const iframe = document.createElement("iframe");
  iframe.title = clip.control.dataset.motionTitle ?? "Preview";
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.referrerPolicy = "no-referrer";
  iframe.tabIndex = -1;
  iframe.setAttribute("aria-hidden", "true");
  iframe.addEventListener("load", () => iframe.classList.add("is-ready"), { once: true });
  iframe.src = clip.url;
  clip.frame = iframe;
  clip.stage.append(iframe);
  update(clip, true);
}
function group(clip: Clip) {
  const row = clip.figure.dataset.motionRow;
  return wide.matches && row !== undefined ? `row-${row}` : clip.url;
}
function available(clip: Clip) {
  return !clip.suppressed && !clip.figure.closest(".fold-covered");
}
function pick() {
  if (reduce.matches || document.hidden) {
    clips.forEach(stop);
    manual = undefined;
    return;
  }
  if (manual && (!available(manual) || manual.ratio === 0)) manual = undefined;
  const candidates = clips.filter(clip => available(clip) && clip.ratio >= (clip.frame ? .35 : .55));
  // A tall viewport may contain two rows (or two stacked cards) at once.
  // Favor the row nearest the screen center rather than the first one that entered.
  const ranks = candidates.map(clip => {
    const bounds = clip.stage.getBoundingClientRect();
    return { clip, score: Math.abs(bounds.top + bounds.height / 2 - innerHeight / 2) + (1 - clip.ratio) * 45 - (clip.frame ? 12 : 0) };
  }).sort((a, b) => a.score - b.score);
  const lead = manual ?? ranks[0]?.clip;
  const wanted = lead ? new Set([...candidates.filter(clip => group(clip) === group(lead)), lead]) : new Set<Clip>();
  for (const clip of clips) if (!wanted.has(clip)) stop(clip);
  for (const clip of wanted) start(clip);
}
const byStage = new Map(clips.map(clip => [clip.stage, clip]));
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const clip = byStage.get(entry.target as HTMLElement);
    if (!clip) continue;
    clip.ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
    if (!clip.ratio) clip.suppressed = false;
  }
  pick();
}, { threshold: [0, .01, .35, .55, 1] });

for (const clip of clips) {
  clip.control.hidden = reduce.matches;
  observer.observe(clip.stage);
  clip.control.addEventListener("click", () => {
    if (reduce.matches) return;
    clip.suppressed = Boolean(clip.frame);
    manual = clip.suppressed ? undefined : clip;
    if (manual && available(clip)) {
      // A manual request also works if just the controls are visible.
      clips.forEach(other => { if (group(clip) !== group(other)) stop(other); });
      start(clip);
    } else {
      stop(clip);
      pick();
    }
  });
}
reduce.addEventListener("change", () => {
  clips.forEach(clip => { clip.control.hidden = reduce.matches; });
  pick();
});
wide.addEventListener("change", pick);
document.addEventListener("visibilitychange", pick);
document.addEventListener("foldvisibilitychange", pick);
let queued = false;
addEventListener("scroll", () => {
  if (queued || !clips.some(clip => clip.ratio > 0)) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; pick(); });
}, { passive: true });
