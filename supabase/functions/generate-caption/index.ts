import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." });

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json(401, { error: "Authentication required." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
  if (!supabaseUrl || !supabaseAnonKey || !geminiApiKey) {
    console.error("Missing server-side function configuration.");
    return json(503, { error: "AI caption service is not configured." });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) return json(401, { error: "Your session is invalid. Please sign in again." });

    const rawBody = await req.text();
    if (rawBody.length > 4000) return json(413, { error: "Caption request is too large." });

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return json(400, { error: "Invalid request body." });
    }

    const caption = typeof body === "object" && body !== null && "caption" in body
      ? String((body as { caption: unknown }).caption ?? "").trim()
      : "";
    if (!caption || caption.length > 500) {
      return json(400, { error: "Caption topic must contain 1–500 characters." });
    }

    const { data: allowed, error: quotaError } = await supabase.rpc("consume_ai_caption_quota");
    if (quotaError) {
      console.error("AI quota check failed:", quotaError.message);
      return json(503, { error: "AI caption service is temporarily unavailable." });
    }
    if (allowed !== true) return json(429, { error: "Daily AI caption limit reached. Try again tomorrow." });

    const googleResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiApiKey,
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [{
              text: `Write one concise, original social-media caption about the following topic. Add up to three relevant hashtags. Return only the caption, without quotation marks or explanation. Topic: ${caption}`,
            }],
          }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 180 },
        }),
      },
    );

    if (!googleResponse.ok) {
      console.error("Gemini request failed with status:", googleResponse.status);
      return json(502, { error: "AI caption generation failed. Please try again." });
    }

    const result = await googleResponse.json();
    const generated = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("")
      .trim();

    if (typeof generated !== "string" || !generated) {
      return json(502, { error: "The AI returned an empty caption. Please try again." });
    }

    return json(200, { caption: generated.slice(0, 1200) });
  } catch (error) {
    console.error("Caption function error:", error);
    return json(500, { error: "Unexpected AI caption service error." });
  }
});
