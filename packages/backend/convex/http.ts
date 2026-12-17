import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Webhook } from "svix";

const http = httpRouter();

type ClerkWebhookEvent = {
  type: string;
  data: Record<string, unknown> & { id?: string };
};

type ValidationResult =
  | { ok: true; event: ClerkWebhookEvent }
  | { ok: false; status: 400 | 401; message: string };

http.route({
  path: "/clerk-users-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const validated = await validateClerkWebhook(request);
    if (!validated.ok) {
      return new Response(validated.message, { status: validated.status });
    }

    const { event } = validated;
    switch (event.type) {
      case "user.created":
      case "user.updated":
        await ctx.runMutation(internal.users.upsertFromClerk, {
          data: event.data,
        });
        break;
      case "user.deleted": {
        const clerkUserId = event.data.id;
        if (!clerkUserId) {
          return new Response("Missing user id", { status: 400 });
        }
        await ctx.runMutation(internal.users.deleteFromClerk, {
          clerkUserId,
        });
        break;
      }
      default:
        console.log("Ignored Clerk webhook event", event.type);
    }

    return new Response(null, { status: 200 });
  }),
});

async function validateClerkWebhook(req: Request): Promise<ValidationResult> {
  // Read secrets inside the handler so deploys succeed before the env var is set.
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    console.error("CLERK_WEBHOOK_SECRET is not set");
    return { ok: false, status: 401, message: "Webhook secret not configured" };
  }

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    console.error("Missing Svix signature headers");
    return { ok: false, status: 401, message: "Missing webhook signature" };
  }

  const payloadString = await req.text();
  const wh = new Webhook(secret);
  try {
    // svix v2's verify() only throws on a bad signature and returns undefined,
    // so parse the (now trusted) payload ourselves.
    wh.verify(payloadString, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
    const event = JSON.parse(payloadString) as ClerkWebhookEvent;
    return { ok: true, event };
  } catch (error) {
    console.error("Error verifying Clerk webhook", error);
    return { ok: false, status: 400, message: "Invalid webhook signature" };
  }
}

export default http;
