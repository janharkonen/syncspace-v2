import { createKilpi, Grant, Deny } from "@kilpi/core";
import type { QueryCtx, MutationCtx } from "../convex/_generated/server";
import type { Doc } from "../convex/_generated/dataModel";
import { findUserByClerkUserId } from "../convex/users.lib";

export const KilpiSuperadmin = createKilpi({
  // (1) Your subject adapter with optional `ctx` param.
  async getSubject(ctx: QueryCtx | MutationCtx) {
    const userIdentity = await ctx.auth.getUserIdentity();
    if (!userIdentity) {
      throw new Error("userIdentity not found");
    }
    const emailVerified = userIdentity.emailVerified;
    if (emailVerified === undefined) {
      throw new Error("emailVerified not found");
    }
    if (!emailVerified) {
      throw new Error("emailVerified is false");
    }
    let user: Doc<"users"> | null = await findUserByClerkUserId(
      ctx,
      // `subject` is the Clerk user id, which the webhook stores as `clerkId`.
      userIdentity.subject,
    );
    if (!user) {
      throw new Error("User not found");
    }
    const userStripped = user as Omit<Doc<"users">, "impersonateId" | "clerkId" | "_creationTime">;
    return { ...userStripped, ctx };
  },
  policies: {
    superadmin: {
      async doAnythingAsSuperadmin(subject) {
        if (!subject) return Deny();
        if (subject.type !== "superadmin") {
          return Deny({ reason: "NOT_SUPERADMIN" });
        }
        return Grant(subject);
      },
    },
  },
});

/**
 * Type of the server-side Kilpi instance. Import this with `import type` from the
 * client so the policy types are available without bundling any server code.
 */
export type KilpiSuperadminInstance = typeof KilpiSuperadmin;
