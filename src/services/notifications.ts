import { supabase } from "./supabase";

export type StoreNotificationItem = {
    id: string;
    type: "artwork" | "atelier";
    title: string;
    message: string;
    targetPage: "gallery" | "atelier";
    artId?: number | null;
    postId?: string | null;
    createdAt: string;
};

export type UserNotificationPrefs = {
    userId: string;
    lastSeenAt: string;
    notifyArtworks: boolean;
    notifyAtelier: boolean;
};

type StoreNotificationRow = {
    id: string;
    type: "artwork" | "atelier";
    title: string;
    message: string;
    target_page: "gallery" | "atelier";
    art_id: number | null;
    post_id: string | null;
    created_at: string;
};

const LAST_SEEN_LOCAL_PREFIX = "gv_last_seen_notif_";

export function isPushSupported(): boolean {
    return (
        typeof window !== "undefined" &&
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window
    );
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
        return null;
    }
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    return await navigator.serviceWorker.register(swUrl);
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    const buffer = new ArrayBuffer(rawData.length);
    const outputArray = new Uint8Array(buffer);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

export async function getUserNotificationPrefs(
    userId: string
): Promise<UserNotificationPrefs> {
    const localLastSeen =
        typeof window !== "undefined"
            ? localStorage.getItem(`${LAST_SEEN_LOCAL_PREFIX}${userId}`)
            : null;

    const fallbackIso =
        localLastSeen || new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString();

    const { data, error } = await supabase
        .from("user_notification_states")
        .select("user_id, last_seen_at, notify_artworks, notify_atelier")
        .eq("user_id", userId)
        .maybeSingle();

    if (error || !data) {
        return {
            userId,
            lastSeenAt: fallbackIso,
            notifyArtworks: true,
            notifyAtelier: true,
        };
    }

    return {
        userId: data.user_id,
        lastSeenAt: data.last_seen_at || fallbackIso,
        notifyArtworks: data.notify_artworks ?? true,
        notifyAtelier: data.notify_atelier ?? true,
    };
}

export async function markNotificationsAsSeen(
    userId: string,
    seenAt = new Date().toISOString()
): Promise<void> {
    if (typeof window !== "undefined") {
        localStorage.setItem(`${LAST_SEEN_LOCAL_PREFIX}${userId}`, seenAt);
    }

    await supabase.from("user_notification_states").upsert(
        {
            user_id: userId,
            last_seen_at: seenAt,
            updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
    );
}

export async function fetchUnreadStoreNotifications(
    userId: string
): Promise<StoreNotificationItem[]> {
    const prefs = await getUserNotificationPrefs(userId);

    const { data, error } = await supabase
        .from("store_notifications")
        .select("id, type, title, message, target_page, art_id, post_id, created_at")
        .gt("created_at", prefs.lastSeenAt)
        .order("created_at", { ascending: false })
        .limit(15);

    if (error || !data) return [];

    const rows = data as StoreNotificationRow[];

    return rows
        .filter((row: StoreNotificationRow) => {
            if (row.type === "artwork") return prefs.notifyArtworks;
            if (row.type === "atelier") return prefs.notifyAtelier;
            return true;
        })
        .map(
            (row: StoreNotificationRow): StoreNotificationItem => ({
                id: row.id,
                type: row.type,
                title: row.title,
                message: row.message,
                targetPage: row.target_page,
                artId: row.art_id,
                postId: row.post_id,
                createdAt: row.created_at,
            })
        );
}

export async function publishStoreNotificationAndPush(input: {
    type: "artwork" | "atelier";
    title: string;
    message: string;
    targetPage: "gallery" | "atelier";
    artId?: number | null;
    postId?: string | null;
}): Promise<StoreNotificationItem | null> {
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = new Date().toISOString();

    const { error } = await supabase.from("store_notifications").insert({
        id,
        type: input.type,
        title: input.title,
        message: input.message,
        target_page: input.targetPage,
        art_id: input.artId ?? null,
        post_id: input.postId ?? null,
        created_at: createdAt,
    });

    if (error) return null;

    await supabase.functions.invoke("send-push-notifications", {
        body: {
            type: input.type,
            title: input.title,
            body: input.message,
            page: input.targetPage,
            url: input.targetPage === "atelier" ? "/?page=atelier" : "/",
        },
    });

    return {
        id,
        type: input.type,
        title: input.title,
        message: input.message,
        targetPage: input.targetPage,
        artId: input.artId ?? null,
        postId: input.postId ?? null,
        createdAt,
    };
}

export async function isPushSubscribedOnDevice(): Promise<boolean> {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
        return false;
    }
    try {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) return false;
        const subscription = await registration.pushManager.getSubscription();
        return Boolean(subscription);
    } catch {
        return false;
    }
}

export async function enablePushForRegisteredUser(
    userId: string
): Promise<{ ok: boolean; message: string }> {
    if (!isPushSupported()) {
        return {
            ok: false,
            message:
                "Este navegador não suporta notificações push. No iPhone/iPad, adicione o site à Tela de Início.",
        };
    }

    const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
    if (!vapidPublicKey) {
        return {
            ok: false,
            message: "Chave pública VAPID (VITE_VAPID_PUBLIC_KEY) não configurada.",
        };
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
        return {
            ok: false,
            message: "Permissão de notificação negada no navegador/aparelho.",
        };
    }

    const registration = await registerAppServiceWorker();
    if (!registration) {
        return {
            ok: false,
            message: "Não foi possível registrar o Service Worker.",
        };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
    }

    const json = subscription.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
        return {
            ok: false,
            message: "Chaves da inscrição push inválidas.",
        };
    }

    const subId = `push_${userId}_${btoa(endpoint).slice(-16)}`;
    const { error } = await supabase.from("push_subscriptions").upsert(
        {
            id: subId,
            user_id: userId,
            endpoint,
            p256dh,
            auth,
            user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
            updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" }
    );

    if (error) {
        return {
            ok: false,
            message: "Erro ao salvar inscrição de notificação no Supabase.",
        };
    }

    return {
        ok: true,
        message: "Notificações ativadas neste aparelho para sua conta!",
    };
}

export async function disablePushForRegisteredUser(
    userId: string
): Promise<{ ok: boolean; message: string }> {
    try {
        if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
            return { ok: false, message: "Este navegador não suporta notificações." };
        }

        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) {
            return {
                ok: true,
                message: "Notificações já estão desativadas neste aparelho.",
            };
        }

        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
            return {
                ok: true,
                message: "Notificações já estão desativadas neste aparelho.",
            };
        }

        const endpoint = subscription.endpoint;

        await supabase
            .from("push_subscriptions")
            .delete()
            .eq("user_id", userId)
            .eq("endpoint", endpoint);

        await subscription.unsubscribe();

        return {
            ok: true,
            message: "Notificações desativadas neste aparelho.",
        };
    } catch (error) {
        console.error("Erro ao desativar push:", error);
        return {
            ok: false,
            message: "Não foi possível desativar as notificações agora.",
        };
    }
}
