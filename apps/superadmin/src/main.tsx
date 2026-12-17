import { ClerkProvider, useAuth } from "@clerk/react";
import { clerkAppearance } from "@syncspace/ui/lib/clerk-appearance";
import { Toaster } from "@syncspace/ui/components/sonner";
import { ThemeProvider } from "@syncspace/ui/larger_shared_components/theme-provider";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import ReactDOM from "react-dom/client";

import { App } from "./App";
import { ENV } from "./env";

import "./index.css";

// Same Clerk instance and Convex deployment as the web app.
const convex = new ConvexReactClient(ENV.VITE_CONVEX_URL, {
  // Reuse the cached auth token on load instead of immediately refreshing it.
  initialAuthTokenReuse: true,
});

const rootElement = document.getElementById("app");

if (!rootElement) {
  throw new Error("Root element not found");
}

ReactDOM.createRoot(rootElement).render(
  <ClerkProvider
    publishableKey={ENV.VITE_CLERK_PUBLISHABLE_KEY}
    appearance={clerkAppearance}
    // Relative paths keep redirects on the current host (superadmin/dev/prod).
    signInUrl="/"
    signInFallbackRedirectUrl="/"
    signUpFallbackRedirectUrl="/"
  >
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem={false}
        themes={["light", "dark"]}
        disableTransitionOnChange
        storageKey="vite-ui-theme"
      >
        <App />
        <Toaster richColors />
      </ThemeProvider>
    </ConvexProviderWithClerk>
  </ClerkProvider>,
);
