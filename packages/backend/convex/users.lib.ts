import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

type ClerkEmailAddress = {
  id: string;
  email_address: string;
};

type ClerkPhoneNumber = {
  id: string;
  phone_number: string;
};

/** Subset of Clerk's UserJSON used by the webhook upsert. */
export type ClerkUserWebhookData = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  primary_email_address_id?: string | null;
  email_addresses?: ClerkEmailAddress[];
  primary_phone_number_id?: string | null;
  phone_numbers?: ClerkPhoneNumber[];
};

export function primaryEmail(data: ClerkUserWebhookData): string {
  const emails = data.email_addresses ?? [];
  const primary = emails.find((e) => e.id === data.primary_email_address_id) ?? emails[0];
  if (!primary?.email_address) {
    throw new Error(`Clerk user ${data.id} has no email address`);
  }
  return primary.email_address;
}

export function displayName(data: ClerkUserWebhookData, email: string): string {
  const name = [data.first_name, data.last_name]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" ")
    .trim();
  return name || email;
}

export function primaryPhone(data: ClerkUserWebhookData): string | undefined {
  const phones = data.phone_numbers ?? [];
  const primary = phones.find((p) => p.id === data.primary_phone_number_id) ?? phones[0];
  return primary?.phone_number;
}

export async function findUserByClerkUserId(
  ctx: QueryCtx | MutationCtx,
  clerkUserId: string,
): Promise<Doc<"users"> | null> {
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkUserId))
    .unique();
}
