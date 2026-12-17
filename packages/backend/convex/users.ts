import { query, internalMutation, mutation } from "./_generated/server";
import { Kilpi } from "../kilpi/kilpi";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import type { ClerkUserWebhookData } from "./users.lib";
import { primaryEmail, displayName, primaryPhone, findUserByClerkUserId } from "./users.lib";

export const myUser = query({
  handler: async (ctx) => {
    try {
      // The Kilpi subject embeds `ctx` (functions aren't serializable), so
      // return only the public profile fields.
      const subject = await Kilpi.$getSubject({ ctx });
      const user: Pick<Doc<"users">, "_id" | "email" | "name" | "phone"> = {
        _id: subject._id,
        email: subject.email,
        name: subject.name,
        phone: subject.phone,
      };
      return user;
    } catch {
      return "USER_NOT_FOUND" as const;
    }
  },
});

export const createMyUser = mutation({
  handler: async (ctx) => {
    const userIdentity = await ctx.auth.getUserIdentity();
    if (!userIdentity) {
      throw new Error("userIdentity not found");
    }
    // The client may call this several times before `myUser` updates, so
    // return the existing user instead of inserting a duplicate.
    const existing = await findUserByClerkUserId(ctx, userIdentity.subject);
    if (existing) {
      return existing._id;
    }

    const email = userIdentity.email ?? "";
    await ctx.db.insert("users", {
      clerkId: userIdentity.subject,
      email,
      name: displayName(
        {
          id: userIdentity.subject,
          first_name: userIdentity.givenName,
          last_name: userIdentity.familyName,
        },
        email,
      ),
      phone: userIdentity.phoneNumber,
      type: "user",
    });
  },
});

export const upsertFromClerk = internalMutation({
  args: {
    data: v.any(),
  },
  handler: async (ctx, { data }) => {
    const clerkData = data as ClerkUserWebhookData;
    if (!clerkData?.id) {
      throw new Error("Clerk webhook user payload missing id");
    }

    const email = primaryEmail(clerkData);
    const name = displayName(clerkData, email);
    const phone = primaryPhone(clerkData);
    const existing = await findUserByClerkUserId(ctx, clerkData.id);

    if (existing) {
      // Update profile fields only — never touch `type` (preserves superadmin).
      await ctx.db.patch(existing._id, {
        clerkId: clerkData.id,
        email,
        name,
        phone,
      });
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId: clerkData.id,
      email,
      name,
      phone,
      type: "user",
    });
  },
});

export const deleteFromClerk = internalMutation({
  args: { clerkUserId: v.string() },
  handler: async (ctx, args) => {
    const user = await findUserByClerkUserId(ctx, args.clerkUserId);
    if (!user) {
      // Already missing — webhook is idempotent.
      return { deleted: false as const };
    }

    const links = await ctx.db
      .query("linksUsersTenants")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();
    for (const link of links) {
      await ctx.db.delete("linksUsersTenants", link._id);
    }
    await ctx.db.delete("users", user._id);
    return { deleted: true as const };
  },
});
