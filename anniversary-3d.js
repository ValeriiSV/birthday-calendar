const noMotion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const roots = ["#birthdayList", "#spotlight", "#yearGrid"].map(id => document.querySelector(id)).filter(Boolean);
const seen = new Set();
const tracked = new Set();

const observer = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
  let delayIndex = 0;
  for (const { target, isIntersecting } of entries) {
    if (!target.isConnected) continue;
    if (!isIntersecting) continue;
    observer.unobserve(target);
    if (noMotion.matches || seen.has(target.dataset.scene)) continue;
    seen.add(target.dataset.scene);
    target.style.setProperty("--arrival-delay", Math.min(delayIndex++, 3) * 37 + "ms");
    target.classList.add("is-arriving");
    const card = target.firstElementChild;
    const finish = event => {
      if (event && event.target !== card) return;
      target.classList.remove("is-arriving");
      card.removeEventListener("animationend", finish);
      card.removeEventListener("animationcancel", finish);
    };
    card.addEventListener("animationend", finish);
    card.addEventListener("animationcancel", finish);
    setTimeout(finish, 760);
  }
}, { threshold: 0.15 }) : null;

function syncStages() {
  for (const stage of tracked) {
    if (!stage.isConnected) {
      observer?.unobserve(stage);
      tracked.delete(stage);
    }
  }
  if (!observer || noMotion.matches) return;
  for (const root of roots) {
    for (const stage of root.querySelectorAll(".anniversary-stage")) {
      if (tracked.has(stage) || seen.has(stage.dataset.scene)) continue;
      tracked.add(stage);
      observer.observe(stage);
    }
  }
}

const watcher = new MutationObserver(syncStages);
roots.forEach(root => watcher.observe(root, { childList: true }));
noMotion.addEventListener?.("change", () => {
  if (noMotion.matches) {
    observer?.disconnect();
    tracked.clear();
    roots.forEach(root => root.querySelectorAll(".is-arriving").forEach(stage => stage.classList.remove("is-arriving")));
  } else syncStages();
});
syncStages();

let activeStage, frame;
function clearTilt() {
  if (frame) cancelAnimationFrame(frame);
  frame = null;
  if (!activeStage) return;
  activeStage.style.removeProperty("--rx");
  activeStage.style.removeProperty("--ry");
  activeStage.style.removeProperty("--glint");
  activeStage.classList.remove("is-tilting");
  activeStage = null;
}
function moveTilt(event) {
  if (!finePointer.matches || noMotion.matches || event.pointerType === "touch") return;
  const stage = event.target.closest(".anniversary-stage");
  if (!stage || stage.classList.contains("is-arriving") ||
      event.target.closest("button, a, input, select, textarea")) { clearTilt(); return; }
  if (activeStage !== stage) clearTilt();
  activeStage = stage;
  if (frame) cancelAnimationFrame(frame);
  const { clientX, clientY } = event;
  frame = requestAnimationFrame(() => {
    frame = null;
    if (!stage.isConnected) return;
    const box = stage.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
    stage.style.setProperty("--rx", (0.5-y)*10 + "deg");
    stage.style.setProperty("--ry", (x-0.5)*10 + "deg");
    stage.style.setProperty("--glint", Math.round(x*100) + "%");
    stage.classList.add("is-tilting");
  });
}
roots.forEach(root => {
  root.addEventListener("pointermove", moveTilt, { passive: true });
  root.addEventListener("pointerleave", clearTilt);
  root.addEventListener("focusin", clearTilt);
});
noMotion.addEventListener?.("change", clearTilt);
