let activeDragCount = 0;

export function isAnyPanelDragging(): boolean {
  return activeDragCount > 0;
}

export function restorePanelPosition(el: HTMLElement, storageKey: string): void {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const pos = JSON.parse(raw) as { left?: number; top?: number };
    if (typeof pos.left === "number" && typeof pos.top === "number") {
      const maxX = Math.max(8, window.innerWidth - 160);
      const maxY = Math.max(8, window.innerHeight - 60);
      const left = Math.max(8, Math.min(maxX, pos.left));
      const top = Math.max(8, Math.min(maxY, pos.top));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      el.style.right = "auto";
      el.style.bottom = "auto";
    }
  } catch {
    /* ignore */
  }
}

/**
 * Attaches drag-to-move on a panel's `.panel-header` element.
 * Safe to call repeatedly after innerHTML re-renders because it binds directly
 * to the newly rendered header node.
 */
export function bindPanelDrag(
  el: HTMLElement,
  storageKey: string,
  onDragStateChange: () => void
): void {
  const header = el.querySelector(".panel-header") as HTMLElement | null;
  if (!header) return;

  header.style.cursor = "move";
  header.title = "Keo thanh tieu de de di chuyen bang";

  header.addEventListener("pointerdown", (e: PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest("button, input, select, textarea")) return;

    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;

    // Switch from right/bottom anchoring to explicit left/top pixels
    el.style.left = `${Math.round(rect.left)}px`;
    el.style.top = `${Math.round(rect.top)}px`;
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.classList.add("panel-dragging");

    activeDragCount++;
    onDragStateChange();

    const onMove = (mv: PointerEvent) => {
      const w = el.offsetWidth || rect.width;
      const h = el.offsetHeight || rect.height;
      const maxX = Math.max(8, window.innerWidth - Math.min(w, 120));
      const maxY = Math.max(8, window.innerHeight - Math.min(h, 48));
      const nextLeft = Math.max(8, Math.min(maxX, mv.clientX - offsetX));
      const nextTop = Math.max(8, Math.min(maxY, mv.clientY - offsetY));
      el.style.left = `${Math.round(nextLeft)}px`;
      el.style.top = `${Math.round(nextTop)}px`;
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.classList.remove("panel-dragging");
      activeDragCount = Math.max(0, activeDragCount - 1);

      const finalRect = el.getBoundingClientRect();
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ left: Math.round(finalRect.left), top: Math.round(finalRect.top) })
        );
      } catch {
        /* ignore */
      }
      onDragStateChange();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
}
