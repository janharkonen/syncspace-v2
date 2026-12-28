import { createKilpi, Grant, Deny } from "@kilpi/core";
import type { QueryCtx, MutationCtx } from "../convex/_generated/server";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { findUserByClerkUserId } from "../convex/users.lib";

export const Kilpi = createKilpi({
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
    if (user.type === "superadmin") {
      const impersonateId = user.impersonateId;
      if (impersonateId) {
        const impersonatedUser = await ctx.db.get("users", impersonateId);
        if (!impersonatedUser) {
          throw new Error("Impersonated user not found");
        }
        user = impersonatedUser;
      }
    }
    // Embed `ctx` into the subject so policies can access the database without
    // requiring callers to also pass `ctx` in every policy's resource object.
    const userStripped = user as Omit<
      Doc<"users">,
      "impersonateId" | "type" | "clerkId" | "_creationTime"
    >;
    return { ...userStripped, ctx };
  },

  policies: {
    tenant: {
      async access(subject, args: { tenantId: Id<"tenants"> } | { tenantSlug: string }) {
        let tenantId: Id<"tenants">;
        if ("tenantId" in args) {
          tenantId = args.tenantId;
        } else {
          const tenant = await subject.ctx.db
            .query("tenants")
            .withIndex("by_slug", (q) => q.eq("slug", args.tenantSlug))
            .unique();
          if (!tenant)
            return Deny({
              reason: "TENANT_NOT_FOUND",
              message: "Tenant not found",
            });
          tenantId = tenant._id;
        }
        const linkUserTenant = await subject.ctx.db
          .query("linksUsersTenants")
          .withIndex("by_userId_tenantId", (q) =>
            q.eq("userId", subject._id).eq("tenantId", tenantId),
          )
          .unique();
        if (!linkUserTenant)
          return Deny({
            reason: "USER_NOT_LINKED_TO_TENANT",
            message: "User not linked to tenant",
          });
        return Grant({ ...subject, tenantId });
      },
    },
    document: {
      /** For members of the document's tenant. Public documents: see findAccessibleDocument. */
      async access(
        subject,
        { documentMetadataId }: { documentMetadataId: Id<"documentMetadata"> },
      ) {
        const documentMetadata = await subject.ctx.db.get("documentMetadata", documentMetadataId);
        if (!documentMetadata) {
          return Deny({
            reason: "DOCUMENT_NOT_FOUND",
            message: "Document not found",
          });
        }
        const linkUserTenant = await subject.ctx.db
          .query("linksUsersTenants")
          .withIndex("by_userId_tenantId", (q) =>
            q.eq("userId", subject._id).eq("tenantId", documentMetadata.tenantId),
          )
          .unique();
        if (!linkUserTenant) {
          return Deny({
            reason: "USER_NOT_LINKED_TO_TENANT",
            message: "User not linked to tenant",
          });
        }
        return Grant({ ...subject, documentMetadata });
      },
    },
  },
});

/**
 * Type of the server-side Kilpi instance. Import this with `import type` from the
 * client so the policy types are available without bundling any server code.
 */
export type KilpiInstance = typeof Kilpi;
