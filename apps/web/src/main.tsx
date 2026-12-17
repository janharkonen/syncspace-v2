import { ClerkProvider, useAuth } from "@clerk/react";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import ReactDOM from "react-dom/client";

import Loader from "@syncspace/ui/larger_shared_components/loader";
import { ENV } from "./env";
import { clerkAppearance } from "@syncspace/ui/lib/clerk-appearance";
import { routeTree } from "./routeTree.gen";
const convex = new ConvexReactClient(ENV.VITE_CONVEX_URL, {
  // Reuse the cached auth token on load instead of immediately refreshing it.
  initialAuthTokenReuse: true,
});

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  scrollRestoration: true,
  defaultPendingComponent: () => <Loader />,
  context: {},
  Wrap: function WrapComponent({ children }: { children: React.ReactNode }) {
    return (
      <ClerkProvider
        publishableKey={ENV.VITE_CLERK_PUBLISHABLE_KEY}
        appearance={clerkAppearance}
        // Relative paths keep redirects on the current host (uusi/dev/prod).
        signInUrl="/"
        signInFallbackRedirectUrl="/"
        signUpFallbackRedirectUrl="/"
      >
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          {children}
        </ConvexProviderWithClerk>
      </ClerkProvider>
    );
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("app");

if (!rootElement) {
  throw new Error("Root element not found");
}

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(<RouterProvider router={router} />);
}
