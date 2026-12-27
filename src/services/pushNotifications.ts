import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function normalizeVapidKey(rawKey: string | undefined): string {
  if (!rawKey) return "";
  return rawKey.trim().replace(/^["']|["']$/g, "");
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = normalizeVapidKey(base64String);
  if (!cleaned) {
    throw new Error("Chave pública VAPID (VITE_VAPID_PUBLIC_KEY) não configurada.");
  }

  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  // Chave pública VAPID P-256 não comprimida possui 65 bytes e inicia com 0x04
  if (outputArray.length !== 65 || outputArray[0] !== 0x04) {
    throw new Error(
      `Chave VAPID inválida (tamanho: ${outputArray.length} bytes). Verifique VITE_VAPID_PUBLIC_KEY.`
    );
  }

  return outputArray;
}

export async function ensureServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) {
    return existing;
  }

  return await navigator.serviceWorker.register("/sw.js");
}

export async function isPushSubscribedOnDevice(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return false;
  }

  try {
    const registration =
      (await navigator.serviceWorker.getRegistration()) ||
      (await navigator.serviceWorker.ready);
    if (!registration) return false;
    const subscription = await registration.pushManager.getSubscription();
    return Boolean(subscription);
  } catch {
    return false;
  }
}

export async function subscribeDeviceToPush(
  userId?: string | null
): Promise<{ ok: boolean; subscribed?: boolean; message?: string }> {
  const normalizedKey = normalizeVapidKey(VAPID_PUBLIC_KEY);
  const keyPreview = normalizedKey
    ? `${normalizedKey.slice(0, 6)}...${normalizedKey.slice(-6)} (len:${normalizedKey.length})`
    : "vazia";

  if (!normalizedKey) {
    return {
      ok: false,
      message: `Chave pública VAPID (VITE_VAPID_PUBLIC_KEY) não configurada. | Chave: ${keyPreview}`,
    };
  }

  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return {
      ok: false,
      message: `Este navegador não suporta notificações push. No iPhone/iPad, adicione o site à Tela de Início. | Chave: ${keyPreview}`,
    };
  }

  try {
    const applicationServerKey = urlBase64ToUint8Array(normalizedKey);

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        ok: false,
        message: "Permissão de notificação negada no navegador ou aparelho.",
      };
    }

    const registration = await ensureServiceWorkerRegistration();
    if (!registration) {
      return {
        ok: false,
        message: "Não foi possível registrar o Service Worker.",
      };
    }

    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    }

    const json = subscription.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
      return {
        ok: false,
        message: "A assinatura push gerada pelo navegador veio incompleta.",
      };
    }

    const now = new Date().toISOString();
    const subId = `push_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const row: Record<string, unknown> = {
      id: subId,
      user_id: userId ?? null,
      endpoint,
      p256dh,
      auth,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
      created_at: now,
      updated_at: now,
    };

    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(row, { onConflict: "endpoint" });

    if (error) {
      return {
        ok: false,
        message: `Erro ao salvar assinatura no banco: ${error.message}`,
      };
    }

    return {
      ok: true,
      subscribed: true,
      message: "Notificações ativadas neste aparelho!",
    };
  } catch (err) {
    const rawMsg =
      err instanceof Error
        ? err.message
        : typeof err === "string"
        ? err
        : JSON.stringify(err);

    const hasPushManager =
      typeof window !== "undefined" && "PushManager" in window;
    const isStandalone =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true);

    return {
      ok: false,
      message: `${rawMsg} | Chave: ${keyPreview} | PushManager: ${
        hasPushManager ? "sim" : "não"
      } | Standalone: ${isStandalone ? "sim" : "não"}`,
    };
  }
}

export async function unsubscribeDeviceFromPush(): Promise<{
  ok: boolean;
  subscribed?: boolean;
  message?: string;
}> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return { ok: true, subscribed: false };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    const endpoint = subscription?.endpoint;

    if (subscription) {
      await subscription.unsubscribe();
    }

    if (endpoint) {
      const { error } = await supabase
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", endpoint);

      if (error) {
        return {
          ok: false,
          subscribed: true,
          message: `Erro ao remover assinatura: ${error.message}`,
        };
      }
    }

    return {
      ok: true,
      subscribed: false,
      message: "Notificações desativadas neste aparelho.",
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro ao desativar notificações neste aparelho.";
    return {
      ok: false,
      message,
    };
  }
}

export async function broadcastPushNotification(params: {
  title: string;
  body: string;
  type?: string;
  page?: string;
  url?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.functions.invoke("send-push-notifications", {
    body: {
      type: params.type ?? "general",
      title: params.title,
      body: params.body,
      page: params.page ?? "home",
      url: params.url ?? "/",
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
