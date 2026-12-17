import { useLayoutEffect, useRef } from "react";
import { ZOOM_TARGET_ATTRIBUTE } from "./PreviewZoom";

/** Gap between pages, in the document's points. */
const PAGE_GAP = 16;

// The rendered SVG ships global styles (e.g. `svg { fill: none }`), so it lives in a
// shadow root where they can't leak into the app.
const PAGES_STYLES = `
  :host { display: block; }
  svg.typst-doc { display: block; width: 100%; height: auto; }
  .typst-page { filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.18)); }
`;

/** Page width at zoom 1, unless the preview is narrower. */
const FIT_WIDTH = "min(100%, 52rem)";

/** Shows the pages of a document rendered by `useTypstSvg`, scaled by `zoom`. */
export function TypstPages({ svg, zoom }: { svg: string; zoom: number }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${PAGES_STYLES}</style>${svg}`;
    const documentSvg = root.querySelector<SVGSVGElement>("svg.typst-doc");
    if (documentSvg) spreadPages(documentSvg);
  }, [svg]);

  // The pages are vector graphics, so zooming only resizes them and they stay sharp
  return (
    <div
      ref={hostRef}
      {...{ [ZOOM_TARGET_ATTRIBUTE]: "" }}
      className="mx-auto"
      style={{ width: `calc(${FIT_WIDTH} * ${zoom})` }}
    />
  );
}

/** Typst renders the pages flush against each other; move them apart so each reads as a sheet. */
function spreadPages(documentSvg: SVGSVGElement) {
  const pages = documentSvg.querySelectorAll<SVGGElement>(".typst-page");
  let top = 0;
  pages.forEach((page, index) => {
    page.setAttribute("transform", `translate(0, ${top})`);
    top += Number(page.dataset.pageHeight) + (index < pages.length - 1 ? PAGE_GAP : 0);
  });
  const width = Number(documentSvg.dataset.width);
  if (!Number.isFinite(top) || !Number.isFinite(width)) return;
  documentSvg.setAttribute("viewBox", `0 0 ${width} ${top}`);
  documentSvg.setAttribute("height", String(top));
}
