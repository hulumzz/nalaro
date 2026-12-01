// Configured clips start on request. Removing the iframe also stops its work.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const configured = [...document.querySelectorAll<HTMLElement>("[data-motion-src]")].flatMap(frame => {
  const control = frame.querySelector<HTMLButtonElement>("[data-product-motion]");
  const value = frame.dataset.motionSrc;
  if (!control || !value || !/^\/products\/[a-z0-9][a-z0-9/_-]*\.html$/i.test(value)) return [];
  return [{ frame, control, value }];
});
type Clip = typeof configured[number];
let active: Clip | undefined;
let playback: HTMLIFrameElement | undefined;

function update(clip: Clip, isPlaying: boolean) {
  clip.control.textContent = isPlaying ? "■" : "▶";
  clip.control.setAttribute("aria-label", `${isPlaying ? "Hentikan" : "Putar"} ${clip.control.dataset.previewTitle}`);
}
function stop() {
  playback?.remove();
  playback = undefined;
  if (active) update(active, false);
  active = undefined;
}
if (configured.length) {
  const observer = new IntersectionObserver(entries => {
    if (active && entries.some(entry => entry.target === active!.frame && !entry.isIntersecting)) stop();
  });
  for (const clip of configured) {
    clip.control.hidden = reduce.matches;
    update(clip, false);
    observer.observe(clip.frame);
    clip.control.addEventListener("click", () => {
      if (reduce.matches) return;
      const wasActive = active === clip;
      stop();
      if (wasActive) return;
      const frame = document.createElement("iframe");
      frame.title = clip.control.dataset.previewTitle ?? "Preview produk";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.src = clip.value;
      frame.tabIndex = -1;
      frame.referrerPolicy = "no-referrer";
      clip.frame.append(frame);
      playback = frame;
      active = clip;
      update(clip, true);
    });
  }
  reduce.addEventListener("change", () => {
    if (reduce.matches) stop();
    configured.forEach(clip => { clip.control.hidden = reduce.matches; });
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
}
