import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!webhookSecret || request.headers.get("x-push-webhook-secret") !== webhookSecret) {
    return new Response("Unauthorized", { status: 401, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return new Response("Push service is not configured", { status: 503, headers: corsHeaders });
  }

  let event: any;
  try { event = await request.json(); } catch { return new Response("Invalid JSON", { status: 400, headers: corsHeaders }); }
  const record = event?.record;
  if (event?.type !== "INSERT" || event?.table !== "notifications" || !record?.recipient_id || !record?.id) {
    return new Response("Unsupported database event", { status: 202, headers: corsHeaders });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { data: subscriptions, error } = await admin.from("push_subscriptions")
    .select("id,endpoint,p256dh,auth").eq("user_id", record.recipient_id);
  if (error) return new Response("Could not load subscriptions", { status: 500, headers: corsHeaders });
  if (!subscriptions?.length) return new Response("No subscribed devices", { status: 200, headers: corsHeaders });

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  const actor = String(record.actor_display_name || record.actor_username || "Someone").slice(0, 60);
  const labels: Record<string, string> = {
    like: "liked your post",
    comment: "commented on your post",
    follow: "started following you",
    follow_request: "requested to follow you",
    follow_accepted: "accepted your follow request",
  };
  const body = labels[String(record.type)] || "You have a new activity notification.";
  const appUrl = new URL(Deno.env.get("APP_URL") || "https://mmhdi0991-ai.github.io/Mysocialll/");
  appUrl.searchParams.set("open", "notifications");
  const payload = JSON.stringify({
    title: "My Social",
    body: actor + " " + body,
    tag: "mysocial-" + String(record.id),
    url: appUrl.toString(),
  });

  const results = await Promise.allSettled(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, payload, { TTL: 60 * 60 * 24 });
    } catch (sendError) {
      const statusCode = Number((sendError as { statusCode?: number }).statusCode || 0);
      if (statusCode === 404 || statusCode === 410) {
        await admin.from("push_subscriptions").delete().eq("id", subscription.id);
        return;
      }
      throw sendError;
    }
  }));
  const failed = results.filter(result => result.status === "rejected").length;
  return new Response(JSON.stringify({ sent: results.length - failed, failed }), {
    status: failed ? 207 : 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
