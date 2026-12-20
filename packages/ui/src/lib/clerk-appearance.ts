import type { ClerkProvider } from "@clerk/react";
import type { ComponentProps } from "react";

// Clerk's components read the same CSS variables as the rest of the UI (globals.css),
// so they follow the light/dark theme without any extra wiring.
export const clerkAppearance = {
  // "simple" drops Clerk's own gradients and shadows so ours apply cleanly.
  theme: "simple",
  // Keeps Clerk's styles below Tailwind's utilities layer (see index.css), so the
  // classes in `elements` win over Clerk's defaults.
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorDanger: "var(--destructive)",
    colorNeutral: "var(--foreground)",
    colorForeground: "var(--foreground)",
    colorMuted: "var(--muted)",
    colorMutedForeground: "var(--muted-foreground)",
    colorBackground: "var(--popover)",
    colorInput: "var(--input-background)",
    colorInputForeground: "var(--foreground)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    colorModalBackdrop: "var(--background)",
    fontFamily: "inherit",
    borderRadius: "0.625rem",
  },
  elements: {
    cardBox: "glass glass-border w-full rounded-2xl border-0 dark:ring-1 dark:ring-white/10",
    card: "bg-transparent shadow-none border-0 px-7 py-7 gap-6",
    footer: "bg-none bg-transparent",
    logoImage: "rounded-lg",
    headerTitle: "text-[22px] leading-tight font-bold tracking-tight",
    headerSubtitle: "text-muted-foreground",
    socialButtonsBlockButton:
      "h-10 rounded-lg bg-card backdrop-blur-sm hover:bg-muted dark:bg-background/60 dark:hover:bg-background/80",
    dividerLine: "bg-border",
    dividerText: "text-muted-foreground",
    formFieldLabel: "text-sm font-medium",
    formFieldInput:
      "h-10 rounded-lg bg-card px-3 text-base backdrop-blur-sm md:text-sm dark:bg-background/60",
    formButtonPrimary:
      "h-10 rounded-lg font-semibold shadow-elevated transition-all hover:bg-primary/90 hover:shadow-glow active:scale-[0.98]",
    footerActionLink: "font-medium text-primary hover:text-primary/80",
  },
} satisfies ComponentProps<typeof ClerkProvider>["appearance"];
