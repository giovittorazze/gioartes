import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:contato@gioartes.com.br";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY em falta.");
    }
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
      throw new Error("Variáveis VAPID_PUBLIC_KEY ou VAPID_PRIVATE_KEY em falta nos secrets.");
    }

    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const bodyJson = await req.json().catch(() => ({}));
    const title = String(bodyJson?.title ?? "Gio Artes");
    const bodyText = String(bodyJson?.body ?? "Nova atualização disponível no site.");
    const url = String(bodyJson?.url ?? "/");
    const page = String(bodyJson?.page ?? "home");
    const type = String(bodyJson?.type ?? "general");

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Busca TODOS os aparelhos inscritos, independentemente de estarem logados ou não
    const { data: subscriptions, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth");

    if (error) {
      throw new Error(`Erro ao consultar push_subscriptions: ${error.message}`);
    }

    const payload = JSON.stringify({
      title,
      body: bodyText,
      url,
      page,
      type,
    });

    let sent = 0;
    let removedExpired = 0;

    for (const sub of subscriptions ?? []) {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      };

      try {
        await webpush.sendNotification(pushSubscription, payload);
        sent++;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await supabaseAdmin.from("push_subscriptions").delete().eq("id", sub.id);
          removedExpired++;
        } else {
          console.error("Falha ao enviar push para assinatura:", sub.id, err);
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        totalFound: subscriptions?.length ?? 0,
        sent,
        removedExpired,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno ao enviar notificações.";
    console.error("send-push-notifications error:", message);
    return new Response(JSON.stringify({ ok: false, error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
