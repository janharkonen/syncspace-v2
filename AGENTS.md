# Agent notes

## How to make changes (required workflow)

Whenever I make changes to the project, before making changes, make sure you have pulled the latest version of the master branch. Make the changes directly on the main branch and create one or more commits as sensible units. Do not push directly to GitHub unless told to do so.

# Structure of the project

- The main app is in apps/web. This is usable by the customer behind auth.
- The superadmin dashboard is in apps/superadmin. This is only used by me and colleagues to control stuff in the background with rights to all data.

# Stack

- The frontend is a React SPA and is deployed in Railway.
- The database is Convex and is deployed in Convex cloud.
- CI/CD is in Github Actions
- Any AI / LLM operations in the backend should be done Convex AI gateway.
- Authentication is done through Clerk.
- Any basic UI primitives are shared between both the app. We use ShadCN components and are saved in packages/ui/src/components
- Any larger UI component (like a header, sidebar, card) that is shared between multiple apps, should be implemented in packages/ui/src/larger_shared_components

# Important things

- All tech stack and architechture decisions and customer data related issues should be GDPR compliant.
- Don't make separate functions for very small logic

# Formatting

- A git pre-commit hook (`.githooks/pre-commit`, enabled by `pnpm install`) formats staged files with oxfmt. Never bypass it with `--no-verify`.
