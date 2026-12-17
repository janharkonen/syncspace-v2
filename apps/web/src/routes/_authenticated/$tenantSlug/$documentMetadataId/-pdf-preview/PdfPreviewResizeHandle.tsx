import { cn } from "@syncspace/ui/lib/utils";
import { useCallback, useRef, useState, type RefObject } from "react";

const MIN_PREVIEW_WIDTH = 320;
/** The form keeps at least this much room beside the preview. */
const MIN_FORM_WIDTH = 320;
const KEYBOARD_STEP = 32;
/** Used until the user resizes the preview. */
const DEFAULT_WIDTH = "clamp(26rem, 40vw, 42rem)";
const WIDTH_STORAGE_KEY = "pdfPreviewWidth";

/** The CSS custom property that sizes the side-by-side preview. */
export const PREVIEW_WIDTH_VARIABLE = "--pdf-preview-width";

/** The preview width the user dragged to, in pixels, or `null` for the default. Remembered across documents. */
export function usePdfPreviewWidth(): [number | null, (width: number | null) => void] {
  const [width, setWidthState] = useState<number | null>(() => {
    try {
      const stored = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
      return stored > 0 ? stored : null;
    } catch {
      return null;
    }
  });

  const setWidth = useCallback((nextWidth: number | null) => {
    setWidthState(nextWidth);
    try {
      if (nextWidth === null) localStorage.removeItem(WIDTH_STORAGE_KEY);
      else localStorage.setItem(WIDTH_STORAGE_KEY, String(nextWidth));
    } catch {
      // Storage can be unavailable (e.g. private mode); the width just isn't remembered
    }
  }, []);

  return [width, setWidth];
}

/** The value for {@link PREVIEW_WIDTH_VARIABLE}. Shrinks with the window so the form never gets squeezed out. */
export function previewWidthValue(width: number | null): string {
  return width === null ? DEFAULT_WIDTH : `min(${width}px, 100% - ${MIN_FORM_WIDTH}px)`;
}

function clampWidth(panel: HTMLElement, width: number): number {
  const containerWidth = panel.parentElement?.getBoundingClientRect().width ?? Infinity;
  const maxWidth = Math.max(MIN_PREVIEW_WIDTH, containerWidth - MIN_FORM_WIDTH);
  return Math.round(Math.min(Math.max(width, MIN_PREVIEW_WIDTH), maxWidth));
}

/**
 * Drag handle on the preview's left edge. Shown only where the preview sits beside the
 * form; double-click resets the default width.
 */
export function PdfPreviewResizeHandle({
  panelRef,
  width,
  setWidth,
}: {
  panelRef: RefObject<HTMLElement | null>;
  width: number | null;
  setWidth: (width: number | null) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const draggedWidth = useRef<number | null>(null);

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    document.documentElement.style.removeProperty("cursor");
    document.documentElement.style.removeProperty("user-select");
    setIsDragging(false);
    if (draggedWidth.current !== null) setWidth(draggedWidth.current);
    draggedWidth.current = null;
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize preview"
      aria-valuenow={width ?? undefined}
      aria-valuemin={MIN_PREVIEW_WIDTH}
      tabIndex={0}
      data-dragging={isDragging || undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        // Keep receiving moves while the pointer is over the form or the rendered pages
        event.currentTarget.setPointerCapture(event.pointerId);
        document.documentElement.style.cursor = "col-resize";
        document.documentElement.style.userSelect = "none";
        setIsDragging(true);
      }}
      onPointerMove={(event) => {
        const panel = panelRef.current;
        if (!isDragging || !panel) return;
        const nextWidth = clampWidth(panel, panel.getBoundingClientRect().right - event.clientX);
        // Resize directly instead of through state so dragging doesn't re-render the preview
        panel.style.setProperty(PREVIEW_WIDTH_VARIABLE, `${nextWidth}px`);
        draggedWidth.current = nextWidth;
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => setWidth(null)}
      onKeyDown={(event) => {
        const panel = panelRef.current;
        if (!panel) return;
        const direction = event.key === "ArrowLeft" ? 1 : event.key === "ArrowRight" ? -1 : 0;
        if (direction === 0) return;
        event.preventDefault();
        const currentWidth = panel.getBoundingClientRect().width;
        setWidth(clampWidth(panel, currentWidth + direction * KEYBOARD_STEP));
      }}
      className={cn(
        "group absolute inset-y-0 left-0 z-10 hidden w-2 cursor-col-resize touch-none outline-none lg:block",
        // A thin line along the edge, with a grip in the middle
        "after:absolute after:inset-y-0 after:left-0 after:w-px after:transition-colors hover:after:bg-primary/50 focus-visible:after:bg-primary data-dragging:after:bg-primary",
      )}
    >
      <span
        aria-hidden
        className="absolute top-1/2 left-0.5 h-8 w-1 -translate-y-1/2 rounded-full bg-border transition-colors group-hover:bg-primary/60 group-focus-visible:bg-primary group-data-dragging:bg-primary"
      />
    </div>
  );
}
