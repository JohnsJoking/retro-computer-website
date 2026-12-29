import "./main.css";
import WebGL from "./webgl";
import Backdrop from "./backdrop";

WebGL();
Backdrop();

const root = document.documentElement;

function onScroll() {
  if (window.scrollY > 10) root.dataset.scroll = "true";
  else root.dataset.scroll = "false";
}
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// Monitors tilt upright and light up as they scroll into view
const monitors = document.querySelectorAll<HTMLElement>(".monitor");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

function raiseMonitors() {
  const view = window.innerHeight;
  monitors.forEach((el) => {
    // 0 as the top edge enters at the bottom, 1 once it is 60% of the way up
    const seen = (view - el.getBoundingClientRect().top) / (view * 0.6);
    const rise = calm.matches ? 1 : Math.min(1, Math.max(0, seen));
    el.style.setProperty("--rise", rise.toFixed(3));
  });
}
raiseMonitors();
window.addEventListener("scroll", raiseMonitors, { passive: true });
window.addEventListener("resize", raiseMonitors, { passive: true });
calm.addEventListener("change", raiseMonitors);
