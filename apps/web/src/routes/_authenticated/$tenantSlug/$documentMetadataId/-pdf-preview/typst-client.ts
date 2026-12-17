import type {
  TypstJob,
  TypstOutput,
  TypstOutputFormat,
  TypstWorkerRequest,
  TypstWorkerResponse,
} from "./protocol";

type PendingRequest = {
  resolve: (response: TypstWorkerResponse) => void;
  reject: (error: Error) => void;
};

// One worker for the whole app: loading the Typst compiler is the slow part, so it
// stays warm when switching between documents.
let worker: Worker | undefined;
let nextRequestId = 0;
const pendingRequests = new Map<number, PendingRequest>();

function getWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL("./typst.worker.ts", import.meta.url), { type: "module" });
  created.addEventListener("message", (event: MessageEvent<TypstWorkerResponse>) => {
    pendingRequests.get(event.data.id)?.resolve(event.data);
    pendingRequests.delete(event.data.id);
  });
  created.addEventListener("error", (event) => {
    // A crashed worker can't answer anymore: fail its requests and start fresh next time
    for (const request of pendingRequests.values()) {
      request.reject(new Error(event.message || "Typst worker crashed"));
    }
    pendingRequests.clear();
    created.terminate();
    worker = undefined;
  });
  worker = created;
  return created;
}

/** Compiles the Typst job in the shared worker. Rejects with the Typst diagnostics on errors. */
export async function compileTypst<F extends TypstOutputFormat>(
  job: TypstJob,
  format: F,
): Promise<TypstOutput[F]> {
  const id = nextRequestId++;
  const request: TypstWorkerRequest = { id, format, ...job };
  const response = await new Promise<TypstWorkerResponse>((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject });
    getWorker().postMessage(request);
  });
  if (!response.ok) throw new Error(response.error);
  // The worker answers in the requested format
  return response.output as TypstOutput[F];
}
