import { api } from "@convex/_generated/api";
import { getRouteApi } from "@tanstack/react-router";
import { Button } from "@syncspace/ui/components/button";
import { cn } from "@syncspace/ui/lib/utils";
import { useQuery } from "convex/react";
import { Download, Loader2, PanelRightClose, PanelRightOpen, TriangleAlert } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  PREVIEW_WIDTH_VARIABLE,
  PdfPreviewResizeHandle,
  previewWidthValue,
  usePdfPreviewWidth,
} from "./PdfPreviewResizeHandle";
import { usePreviewZoom, ZoomControls } from "./PreviewZoom";
import type { PdfDocument } from "./templates";
import { compileTypst } from "./typst-client";
import { TypstPages } from "./TypstPages";
import { useTypstSvg } from "./useTypstSvg";

/** Matches below Tailwind `lg` (1024px): there the preview overlays the form instead of sitting beside it. */
const OVERLAY_PREVIEW_QUERY = "(max-width: 1023px)";

function isPdfPreviewOverlayViewport() {
  return window.matchMedia(OVERLAY_PREVIEW_QUERY).matches;
}

function subscribeToOverlayViewport(onChange: () => void) {
  const query = window.matchMedia(OVERLAY_PREVIEW_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Where the preview overlays the form, renders it at the top level of the page. Inside the
 * app's scrolling layout, real mobile browsers could let other layers sit above the panel and
 * swallow taps on its buttons; at the top level nothing can.
 */
export function PdfPreviewLayer({ children }: { children: ReactNode }) {
  const isOverlay = useSyncExternalStore(subscribeToOverlayViewport, isPdfPreviewOverlayViewport);
  return isOverlay ? createPortal(children, document.body) : children;
}

const PDF_PREVIEW_ID = "pdf-preview";
const PDF_PREVIEW_OPEN_STORAGE_KEY = "pdfPreviewOpen";

const route = getRouteApi("/_authenticated/$tenantSlug/$documentMetadataId/");

/**
 * Whether the preview is open. On wide screens the choice is remembered across documents;
 * where the preview overlays the form it always starts closed.
 */
export function usePdfPreviewOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpenState] = useState(() => {
    if (isPdfPreviewOverlayViewport()) return false;
    try {
      return localStorage.getItem(PDF_PREVIEW_OPEN_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const setOpen = useCallback((nextOpen: boolean) => {
    setOpenState(nextOpen);
    if (isPdfPreviewOverlayViewport()) return;
    try {
      localStorage.setItem(PDF_PREVIEW_OPEN_STORAGE_KEY, String(nextOpen));
    } catch {
      // Storage can be unavailable (e.g. private mode); the preference just isn't remembered
    }
  }, []);

  // Close the overlay with Escape, like the sidebar
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && isPdfPreviewOverlayViewport()) {
        setOpenState(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return [open, setOpen];
}

export function PdfPreviewOpenButton({
  open,
  setOpen,
  className,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-lg"
      aria-label="Open PDF preview"
      aria-controls={PDF_PREVIEW_ID}
      aria-expanded={open}
      onClick={() => setOpen(true)}
      className={cn(
        "glass transition-opacity duration-200 ease-in-out motion-reduce:transition-none",
        open ? "pointer-events-none opacity-0" : "opacity-100",
        className,
      )}
    >
      <PanelRightOpen className="size-5" aria-hidden />
    </Button>
  );
}

export function PdfPreviewBackdrop({
  open,
  setOpen,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <div
      aria-hidden
      onClick={() => setOpen(false)}
      className={cn(
        "fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-200 ease-in-out motion-reduce:transition-none lg:hidden",
        open ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    />
  );
}

export function PdfPreviewPanel({
  open,
  setOpen,
  documents,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The PDFs the document can produce; the preview shows and downloads one at a time. */
  documents: PdfDocument[];
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selected = documents[Math.min(selectedIndex, documents.length - 1)]!;
  // Only render while open; the last render stays visible during the slide-out
  const { svg, error, isRendering } = useTypstSvg(open ? selected.job : null);
  const panelRef = useRef<HTMLElement>(null);
  const [width, setWidth] = usePdfPreviewWidth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { zoom, zoomIn, zoomOut, resetZoom, handleZoomKeys } = usePreviewZoom(scrollRef);

  return (
    <aside
      ref={panelRef}
      id={PDF_PREVIEW_ID}
      style={{ [PREVIEW_WIDTH_VARIABLE]: previewWidthValue(width) } as CSSProperties}
      aria-label="PDF preview"
      aria-hidden={!open}
      inert={!open}
      onKeyDown={handleZoomKeys}
      className={cn(
        "glass fixed inset-y-0 right-0 z-50 flex w-[min(100vw_-_2.5rem,36rem)] shrink-0 flex-col overflow-hidden border-l border-border/40 shadow-xl transition-[translate,margin] duration-200 ease-in-out motion-reduce:transition-none lg:static lg:w-(--pdf-preview-width) lg:shadow-none",
        open ? "translate-x-0" : "translate-x-full lg:-mr-(--pdf-preview-width) lg:translate-x-0",
      )}
    >
      <PdfPreviewResizeHandle panelRef={panelRef} width={width} setWidth={setWidth} />
      <div className="flex shrink-0 items-center gap-2 border-b border-border/40 px-3 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Close PDF preview"
          aria-controls={PDF_PREVIEW_ID}
          aria-expanded={open}
          onClick={() => setOpen(false)}
          className="shrink-0 text-muted-foreground"
        >
          <PanelRightClose className="size-5" aria-hidden />
        </Button>
        <span className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight">
          Preview
        </span>
        <Loader2
          aria-hidden
          className={cn(
            "size-4 shrink-0 animate-spin text-muted-foreground transition-opacity duration-200",
            // Fast renders finish before the delay, so typing doesn't make the spinner flicker
            isRendering ? "opacity-100 delay-300" : "opacity-0",
          )}
        />
        <DownloadPdfButton pdfDocument={selected} />
      </div>
      {documents.length > 1 ? (
        <PdfDocumentSwitcher
          documents={documents}
          selected={selected}
          onSelect={setSelectedIndex}
        />
      ) : null}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          // Scroll both ways once zoomed in; pinching zooms the preview, not the page
          className="h-full touch-pan-x touch-pan-y overflow-auto overscroll-contain bg-muted/60 p-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-20"
        >
          {error !== null ? (
            <div
              role="alert"
              className="mb-4 flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              <pre className="min-w-0 font-sans whitespace-pre-wrap">{error}</pre>
            </div>
          ) : null}
          {svg !== null ? (
            <TypstPages svg={svg} zoom={zoom} />
          ) : error === null ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Loading preview…
            </div>
          ) : null}
        </div>
        {svg !== null ? (
          <ZoomControls
            zoom={zoom}
            zoomIn={zoomIn}
            zoomOut={zoomOut}
            resetZoom={resetZoom}
            className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2"
          />
        ) : null}
      </div>
    </aside>
  );
}

/** Switches the preview between the document's PDFs, e.g. "Page" and "Order confirmation". */
function PdfDocumentSwitcher({
  documents,
  selected,
  onSelect,
}: {
  documents: PdfDocument[];
  selected: PdfDocument;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="shrink-0 border-b border-border/40 px-3 py-2">
      <div
        role="group"
        aria-label="Document to preview"
        className="flex w-full rounded-lg bg-muted p-0.5"
      >
        {documents.map((pdfDocument, index) => {
          const isSelected = pdfDocument === selected;
          return (
            <button
              key={pdfDocument.name}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(index)}
              className={cn(
                "min-w-0 flex-1 cursor-pointer truncate rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isSelected
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {pdfDocument.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DownloadPdfButton({ pdfDocument }: { pdfDocument: PdfDocument }) {
  const { documentMetadataId } = route.useParams();
  const metadata = useQuery(api.documentMetadata.get, { documentMetadataId });
  const [isExporting, setIsExporting] = useState(false);

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      const pdf = await compileTypst(pdfDocument.job, "pdf");
      const url = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      const fileName = metadata?.name ? `${metadata.name} - ${pdfDocument.name}` : pdfDocument.name;
      link.download = `${fileName.replace(/[\\/:*?"<>|]/g, "-")}.pdf`;
      link.click();
      // Give the browser time to start the download before releasing the file
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      toast.error("Generating the PDF failed");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      disabled={isExporting}
      onClick={() => void handleDownload()}
      className="shrink-0"
    >
      {isExporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
      Download {pdfDocument.name.toLowerCase()}
    </Button>
  );
}
