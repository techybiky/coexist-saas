import { NextResponse } from "next/server";
import { validateMessage, FREE_DAILY_LIMIT, MAX_BATCH_SIZE, MAX_MESSAGE_LENGTH } from "@/lib/validators";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

// Per-IP request cap, independent of the per-user daily tier limit below — this is what actually
// stops an anonymous script from hammering the endpoint, since the tier limit only applies to
// signed-in users.
const IP_RATE_LIMIT = 30;
const IP_RATE_WINDOW_MS = 60_000;

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`validate:${ip}`, IP_RATE_LIMIT, IP_RATE_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests — please slow down and try again shortly." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((rate.resetAt - Date.now()) / 1000)) } }
    );
  }

  let body: {
    message?: string;
    messageType?: string;
    messages?: { label?: string; message: string; messageType?: string }[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { message, messageType, messages } = body;
  const isBatch = Array.isArray(messages);

  if (!isBatch && (!message || typeof message !== "string")) {
    return NextResponse.json({ error: "No message content provided" }, { status: 400 });
  }
  if (!isBatch && message!.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json({ error: `Message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters` }, { status: 413 });
  }
  if (isBatch && messages!.length === 0) {
    return NextResponse.json({ error: "No messages provided in batch" }, { status: 400 });
  }
  if (isBatch && messages!.length > MAX_BATCH_SIZE) {
    return NextResponse.json({ error: `Batch limited to ${MAX_BATCH_SIZE} messages per request` }, { status: 400 });
  }
  if (isBatch) {
    const oversized = messages!.find((m) => typeof m.message === "string" && m.message.length > MAX_MESSAGE_LENGTH);
    if (oversized) {
      return NextResponse.json({ error: `Each message must be under ${MAX_MESSAGE_LENGTH} characters` }, { status: 413 });
    }
  }

  let tier: "free" | "pro" = "free";
  let userId: string | null = null;

  // Only touch Supabase if it's actually configured — lets the validator work
  // out of the box before you've wired up auth/billing.
  if (supabaseConfigured()) {
    try {
      const { createClient, createServiceClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        userId = user.id;
        const service = createServiceClient();
        const { data: profile } = await service.from("profiles").select("tier").eq("id", user.id).single();
        tier = (profile?.tier as "free" | "pro") || "free";
      }
    } catch (err) {
      console.error("Supabase auth/profile check failed:", err);
      // Fail closed: if we can't verify who's asking or what tier they're on, don't silently
      // treat them as an anonymous free user — that would let a Supabase outage turn into
      // unlimited/ungated access.
      return NextResponse.json({ error: "Service temporarily unavailable — please try again shortly." }, { status: 503 });
    }
  }

  // Batch is a Pro feature — but only enforced once billing is actually live (Supabase configured).
  // Before that, there's no way to be Pro yet, so gating it would just block all local testing.
  if (isBatch && supabaseConfigured() && tier !== "pro") {
    return NextResponse.json({ error: "Batch validation is a Pro feature. Upgrade to validate multiple messages at once." }, { status: 403 });
  }

  // Free-tier daily usage limit — only enforced for signed-in users with Supabase configured, single-message mode.
  if (!isBatch && tier === "free" && userId && supabaseConfigured()) {
    try {
      const { createServiceClient } = await import("@/lib/supabase/server");
      const service = createServiceClient();
      const today = new Date().toISOString().slice(0, 10);
      const { data: usage } = await service.from("usage").select("count").eq("user_id", userId).eq("day", today).single();
      const count = usage?.count || 0;
      if (count >= FREE_DAILY_LIMIT) {
        return NextResponse.json({ error: `Free tier limit reached (${FREE_DAILY_LIMIT}/day). Upgrade to Pro for unlimited validations.` }, { status: 429 });
      }
      await service.from("usage").upsert({ user_id: userId, day: today, count: count + 1 });
    } catch (err) {
      console.error("Usage tracking failed:", err);
      // Fail closed: if we can't record/verify usage, don't let the request through unmetered.
      return NextResponse.json({ error: "Service temporarily unavailable — please try again shortly." }, { status: 503 });
    }
  }

  if (isBatch) {
    const results = messages!.map((m, i) => ({
      index: i,
      label: m.label || `Message ${i + 1}`,
      ...validateMessage(m.message, m.messageType),
    }));
    return NextResponse.json({ batch: true, results });
  }

  const result = validateMessage(message!, messageType);
  return NextResponse.json(result);
}
