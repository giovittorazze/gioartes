import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const BASE64URL_REGEX = /^[A-Za-z0-9\-_]+$/;

function normalizeVapidKey(rawKey: string | undefined): string {
  if (!rawKey) return "";
  return rawKey
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\s+/g, "");
}

function inspectAndConvertVapidKey(base64String: string): {
  bytes: Uint8Array<ArrayBuffer>;
  byte0Hex: string;
} {
  const cleaned = normalizeVapidKey(base64String);
  if (!cleaned) {
    throw new Error("Chave pública VAPID (VITE_VAPID_PUBLIC_KEY) não configurada.");
  }

  if (!BASE64URL_REGEX.test(cleaned)) {
    throw new Error(
      "Chave pública VAPID contém caracteres inválidos fora do padrão base64url."
    );
  }

  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  const byte0Hex = `0x${outputArray[0]?.toString(16).padStart(2, "0") ?? "00"}`;

  // Chave pública VAPID P-256 não comprimida possui 65 bytes e inicia com 0x04
  if (outputArray.length !== 65 || outputArray[0] !== 0x04) {
    throw new Error(
      `Chave VAPID inválida (bytes:${outputArray.length}, byte0:${byte0Hex}). Esperado: 65 bytes e byte0:0x04.`
    );
  }

  return { bytes: outputArray, byte0Hex };
}

function getIosInstructionsMessage(): string {
  return (
    "No iPhone ou iPad, as notificações push funcionam pelo app na Tela de Início: " +
    "toque no botão Compartilhar (ou menu do navegador), escolha 'Adicionar à Tela de Início', " +
    "abra o site pelo novo ícone e toque em 'Receber notificações'."
  );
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

  if (!normalizedKey) {
    return {
      ok: false,
      message:
        "Não foi possível ativar as notificações agora. Tente novamente mais tarde.",
    };
  }

  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);

  const isIos =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod/.test(navigator.userAgent);

  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return {
      ok: false,
      message: isIos && !isStandalone
        ? getIosInstructionsMessage()
        : "Este navegador não suporta notificações push. Tente abrir em um navegador compatível ou adicionar o site à Tela de Início.",
    };
  }

  if (isIos && !isStandalone) {
    return {
      ok: false,
      message: getIosInstructionsMessage(),
    };
  }

  try {
    const { bytes: applicationServerKey } =
      inspectAndConvertVapidKey(normalizedKey);

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        ok: false,
        message:
          "Permissão de notificação não concedida. Para receber avisos, permita notificações nas configurações do aparelho ou do navegador.",
      };
    }

    const registration = await ensureServiceWorkerRegistration();
    if (!registration) {
      return {
        ok: false,
        message:
          "Não foi possível preparar o serviço de notificações. Recarregue a página e tente novamente.",
      };
    }

    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      try {
        await subscription.unsubscribe();
      } catch {
        // Ignora falha ao limpar subscrição antiga e tenta assinar novamente
      }
      subscription = null;
    }

    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer,
    });

    const json = subscription.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
      return {
        ok: false,
        message:
          "Não foi possível concluir a inscrição de notificações. Tente novamente.",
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
        message:
          "Não foi possível salvar sua preferência de notificações. Tente novamente em instantes.",
      };
    }

    return {
      ok: true,
      subscribed: true,
      message: "Notificações ativadas neste aparelho!",
    };
  } catch {
    return {
      ok: false,
      message: isIos
        ? getIosInstructionsMessage()
        : "Não foi possível ativar as notificações neste navegador. Verifique as permissões e tente novamente.",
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
          message:
            "Não foi possível desativar as notificações agora. Tente novamente.",
        };
      }
    }

    return {
      ok: true,
      subscribed: false,
      message: "Notificações desativadas neste aparelho.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Não foi possível desativar as notificações neste aparelho.",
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
