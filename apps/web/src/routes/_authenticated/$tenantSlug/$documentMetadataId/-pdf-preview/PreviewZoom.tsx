import { Button } from "@syncspace/ui/components/button";
import { cn } from "@syncspace/ui/lib/utils";
import { ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Zoom 1 fits the page to the preview's width. */
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
/** The levels the zoom buttons step through. */
const ZOOM_LEVELS = [0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2, 2.5, 3, 4];
/** How strongly Ctrl/⌘ + wheel zooms, per pixel scrolled. */
const WHEEL_ZOOM_SPEED = 0.002;

/** Marks the element that is scaled, so zooming can keep the point under the cursor in place. */
export const ZOOM_TARGET_ATTRIBUTE = "data-zoom-target";

type Point = { clientX: number; clientY: number };

// Safari's non-standard trackpad pinch events
type GestureEvent = UIEvent & { scale: number; clientX: number; clientY: number };

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/**
 * Zoom for the scrollable preview. Ctrl/⌘ + wheel, trackpad pinch and two-finger touch pinch
 * zoom around the pointer; `zoomIn`/`zoomOut` step around the center of the view.
 */
export function usePreviewZoom(scrollRef: RefObject<HTMLElement | null>) {
  const [zoom, setZoom] = useState(1);
  // The latest zoom for event handlers, ahead of React's render
  const zoomRef = useRef(1);
  // Where the zoom was anchored: a viewport point and the matching fraction of the zoomed content
  const anchor = useRef<(Point & { fractionX: number; fractionY: number }) | null>(null);

  const zoomTo = useCallback(
    (nextZoom: number, point?: Point) => {
      const clamped = clampZoom(nextZoom);
      if (clamped === zoomRef.current) return;
      const scroller = scrollRef.current;
      const target = scroller?.querySelector(`[${ZOOM_TARGET_ATTRIBUTE}]`);
      if (scroller && target) {
        const view = scroller.getBoundingClientRect();
        const { clientX, clientY } = point ?? {
          clientX: view.left + view.width / 2,
          clientY: view.top + view.height / 2,
        };
        const content = target.getBoundingClientRect();
        anchor.current = {
          clientX,
          clientY,
          fractionX: (clientX - content.left) / content.width,
          fractionY: (clientY - content.top) / content.height,
        };
      }
      zoomRef.current = clamped;
      setZoom(clamped);
    },
    [scrollRef],
  );

  // After zooming, scroll so the anchored point of the content is back under the anchor
  useLayoutEffect(() => {
    const point = anchor.current;
    anchor.current = null;
    const scroller = scrollRef.current;
    const target = scroller?.querySelector(`[${ZOOM_TARGET_ATTRIBUTE}]`);
    if (!point || !scroller || !target) return;
    const content = target.getBoundingClientRect();
    scroller.scrollLeft += content.left + point.fractionX * content.width - point.clientX;
    scroller.scrollTop += content.top + point.fractionY * content.height - point.clientY;
  }, [zoom, scrollRef]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    // Trackpad pinch arrives as Ctrl + wheel in Chrome and Firefox
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const pixels =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      zoomTo(zoomRef.current * Math.exp(-pixels * WHEEL_ZOOM_SPEED), event);
    };

    let pinch: { distance: number; zoom: number } | null = null;
    const touchDistance = (touches: TouchList) => {
      const [first, second] = [touches[0]!, touches[1]!];
      return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
    };
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        pinch = { distance: touchDistance(event.touches), zoom: zoomRef.current };
      }
    };
    const handleTouchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      // Keep the browser from zooming the whole page
      event.preventDefault();
      const [first, second] = [event.touches[0]!, event.touches[1]!];
      zoomTo(pinch.zoom * (touchDistance(event.touches) / pinch.distance), {
        clientX: (first.clientX + second.clientX) / 2,
        clientY: (first.clientY + second.clientY) / 2,
      });
    };
    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
    };

    // Safari reports trackpad pinch as gesture events. On iOS they accompany the touch
    // events, which already handle the pinch there.
    let gestureStartZoom = 1;
    const handleGestureStart = (event: Event) => {
      event.preventDefault();
      gestureStartZoom = zoomRef.current;
    };
    const handleGestureChange = (event: Event) => {
      event.preventDefault();
      if (pinch) return;
      const gesture = event as GestureEvent;
      zoomTo(gestureStartZoom * gesture.scale, gesture);
    };

    const active = { passive: false };
    scroller.addEventListener("wheel", handleWheel, active);
    scroller.addEventListener("touchstart", handleTouchStart, active);
    scroller.addEventListener("touchmove", handleTouchMove, active);
    scroller.addEventListener("touchend", handleTouchEnd);
    scroller.addEventListener("touchcancel", handleTouchEnd);
    scroller.addEventListener("gesturestart", handleGestureStart, active);
    scroller.addEventListener("gesturechange", handleGestureChange, active);
    return () => {
      scroller.removeEventListener("wheel", handleWheel);
      scroller.removeEventListener("touchstart", handleTouchStart);
      scroller.removeEventListener("touchmove", handleTouchMove);
      scroller.removeEventListener("touchend", handleTouchEnd);
      scroller.removeEventListener("touchcancel", handleTouchEnd);
      scroller.removeEventListener("gesturestart", handleGestureStart);
      scroller.removeEventListener("gesturechange", handleGestureChange);
    };
  }, [scrollRef, zoomTo]);

  const zoomIn = useCallback(() => {
    zoomTo(ZOOM_LEVELS.find((level) => level > zoomRef.current + 0.001) ?? MAX_ZOOM);
  }, [zoomTo]);
  const zoomOut = useCallback(() => {
    zoomTo(ZOOM_LEVELS.findLast((level) => level < zoomRef.current - 0.001) ?? MIN_ZOOM);
  }, [zoomTo]);
  const resetZoom = useCallback(() => zoomTo(1), [zoomTo]);

  /** Ctrl/⌘ + plus, minus and 0 zoom the preview instead of the page while it has focus. */
  const handleZoomKeys = useCallback(
    (event: React.KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const action =
        event.key === "+" || event.key === "="
          ? zoomIn
          : event.key === "-"
            ? zoomOut
            : event.key === "0"
              ? resetZoom
              : null;
      if (!action) return;
      event.preventDefault();
      action();
    },
    [zoomIn, zoomOut, resetZoom],
  );

  return { zoom, zoomIn, zoomOut, resetZoom, handleZoomKeys };
}

export function ZoomControls({
  zoom,
  zoomIn,
  zoomOut,
  resetZoom,
  className,
}: {
  zoom: number;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  className?: string;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Zoom"
      className={cn(
        "glass flex items-center gap-0.5 rounded-full border border-border/60 p-1 shadow-lg",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Zoom out"
        disabled={zoom <= MIN_ZOOM}
        onClick={zoomOut}
        className="rounded-full"
      >
        <ZoomOut aria-hidden />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Zoom ${Math.round(zoom * 100)}%, fit to width`}
        title="Fit to width"
        onClick={resetZoom}
        className="min-w-14 rounded-full tabular-nums"
      >
        {Math.round(zoom * 100)} %
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Zoom in"
        disabled={zoom >= MAX_ZOOM}
        onClick={zoomIn}
        className="rounded-full"
      >
        <ZoomIn aria-hidden />
      </Button>
    </div>
  );
}
