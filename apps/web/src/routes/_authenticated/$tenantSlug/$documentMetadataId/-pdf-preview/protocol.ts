/** A Typst document to compile: the template source and the JSON it reads from `/data.json`. */
export type TypstJob = {
  source: string;
  data: string;
};

export type TypstOutputFormat = "svg" | "pdf";

export type TypstOutput = {
  svg: string;
  pdf: Uint8Array<ArrayBuffer>;
};

export type TypstWorkerRequest = TypstJob & {
  id: number;
  format: TypstOutputFormat;
};

export type TypstWorkerResponse =
  | { id: number; ok: true; format: "svg"; output: string }
  | { id: number; ok: true; format: "pdf"; output: Uint8Array<ArrayBuffer> }
  | { id: number; ok: false; error: string };
