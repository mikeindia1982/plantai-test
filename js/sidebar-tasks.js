(() => {
  const STORAGE_PLANTS = "abwasser-plants-v07";
  function renderCount() {
    const nav = document.querySelector('#sidebar [data-global-view="tasks-global"]');
    if (!nav) return;
    let count = nav.querySelector(".sidebar-task-count");
    if (!count) {
      count = document.createElement("span");
      count.className = "sidebar-task-count";
      nav.append(count);
    }
    try {
      const plants = (globalThis.PlantAIPlantView?globalThis.PlantAIPlantView.read():JSON.parse(localStorage.getItem(STORAGE_PLANTS)||"[]"));
      if (!Array.isArray(plants)) throw new Error("Ungültiger Anlagenbestand");
      const total = plants.reduce((sum, plant) => sum + (Array.isArray(plant?.actions) ? plant.actions.filter(action => action?.status !== "done").length : 0), 0);
      count.textContent = String(total);
      count.hidden = total === 0;
      count.setAttribute("aria-label", `${total} offene Aufgaben`);
    } catch (error) {
      console.warn("Aufgabenzahl konnte nicht gelesen werden", error);
      count.hidden = true;
    }
  }
  function start() {
    renderCount();
    let queued = false;
    const main = document.querySelector("#mainContent");
    if (main) new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; renderCount(); });
    }).observe(main, { childList: true, subtree: true });
    window.addEventListener("storage", event => { if (event.key === STORAGE_PLANTS) renderCount(); });
    window.addEventListener("vta:cloud-tasks-updated", renderCount);
    window.addEventListener("pageshow", renderCount);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) renderCount(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
