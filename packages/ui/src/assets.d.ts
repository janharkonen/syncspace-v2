// Apps provide these via vite/client; this lets the ui package typecheck on its own.
declare module "*.png" {
  const src: string;
  export default src;
}
