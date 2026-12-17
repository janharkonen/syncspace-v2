import { useEffect, useRef, useState } from "react";
import type { TypstJob } from "./protocol";
import { compileTypst } from "./typst-client";

export type TypstSvgState = {
  /** The latest successfully rendered document, kept while a newer render is running or failed. */
  svg: string | null;
  /** The error of the latest render, if it failed. */
  error: string | null;
  isRendering: boolean;
};

/**
 * Renders the job to SVG whenever it changes. At most one render runs at a time:
 * edits made meanwhile collapse into a single follow-up render of the newest job,
 * so the preview keeps up with typing without queueing stale renders.
 */
export function useTypstSvg(job: TypstJob | null): TypstSvgState {
  const [state, setState] = useState<TypstSvgState>({
    svg: null,
    error: null,
    isRendering: false,
  });
  const isRunning = useRef(false);
  const queuedJob = useRef<TypstJob | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const source = job?.source;
  const data = job?.data;

  useEffect(() => {
    if (source === undefined || data === undefined) return;
    queuedJob.current = { source, data };

    const runNext = () => {
      const next = queuedJob.current;
      if (isRunning.current || next === null || !isMounted.current) return;
      queuedJob.current = null;
      isRunning.current = true;
      setState((previous) => ({ ...previous, isRendering: true }));

      compileTypst(next, "svg")
        .then(
          (svg) => isMounted.current && setState({ svg, error: null, isRendering: false }),
          (error: unknown) =>
            isMounted.current &&
            setState((previous) => ({
              svg: previous.svg,
              error: error instanceof Error ? error.message : String(error),
              isRendering: false,
            })),
        )
        .finally(() => {
          isRunning.current = false;
          runNext();
        });
    };
    runNext();
  }, [source, data]);

  return state;
}
