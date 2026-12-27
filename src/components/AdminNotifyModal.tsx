import { useState, type FormEvent } from "react";
import { publishStoreNotificationAndPush } from "../services/notifications";

interface AdminNotifyModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function AdminNotifyModal({ isOpen, onClose }: AdminNotifyModalProps) {
    const [type, setType] = useState<"artwork" | "atelier">("artwork");
    const [title, setTitle] = useState("");
    const [message, setMessage] = useState("");
    const [artId, setArtId] = useState("");
    const [sending, setSending] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    if (!isOpen) return null;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !message.trim()) {
            setFeedback("Preencha o título e a mensagem.");
            return;
        }

        setSending(true);
        setFeedback(null);

        try {
            await publishStoreNotificationAndPush({
                type,
                title: title.trim(),
                message: message.trim(),
                targetPage: type === "atelier" ? "atelier" : "gallery",
                artId: type === "artwork" && artId.trim() ? Number(artId) : null,
            });

            setFeedback("Notificação enviada para todos os usuários cadastrados!");
            setTitle("");
            setMessage("");
            setArtId("");
        } catch (error) {
            console.error(error);
            setFeedback("Erro ao enviar notificação. Verifique o console.");
        } finally {
            setSending(false);
        }
    };

    return (
        <div
            className="shop-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Enviar notificação para usuários"
            onClick={onClose}
        >
            <div
                className="shop-modal-card"
                style={{ maxWidth: 460 }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="shop-modal-header">
                    <h2>Enviar Notificação</h2>
                    <button
                        type="button"
                        className="shop-modal-close"
                        onClick={onClose}
                        aria-label="Fechar"
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
                    <label style={{ display: "grid", gap: 4, fontSize: 14 }}>
                        <strong>Destino</strong>
                        <select
                            value={type}
                            onChange={(e) => setType(e.target.value as "artwork" | "atelier")}
                            style={{
                                padding: "10px 12px",
                                borderRadius: 10,
                                border: "1px solid #d7d2c8",
                            }}
                        >
                            <option value="artwork">Nova Obra (Galeria)</option>
                            <option value="atelier">Novo Post (Dia-a-dia no Atelier)</option>
                        </select>
                    </label>

                    <label style={{ display: "grid", gap: 4, fontSize: 14 }}>
                        <strong>Título</strong>
                        <input
                            type="text"
                            placeholder="Ex.: Nova mandala disponível!"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            style={{
                                padding: "10px 12px",
                                borderRadius: 10,
                                border: "1px solid #d7d2c8",
                            }}
                            required
                        />
                    </label>

                    <label style={{ display: "grid", gap: 4, fontSize: 14 }}>
                        <strong>Mensagem</strong>
                        <textarea
                            rows={3}
                            placeholder="Ex.: Confira os detalhes da nova peça na galeria."
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            style={{
                                padding: "10px 12px",
                                borderRadius: 10,
                                border: "1px solid #d7d2c8",
                                resize: "vertical",
                            }}
                            required
                        />
                    </label>

                    {type === "artwork" && (
                        <label style={{ display: "grid", gap: 4, fontSize: 14 }}>
                            <strong>ID da Obra (opcional)</strong>
                            <input
                                type="number"
                                placeholder="Ex.: 14 (para abrir direto a obra)"
                                value={artId}
                                onChange={(e) => setArtId(e.target.value)}
                                style={{
                                    padding: "10px 12px",
                                    borderRadius: 10,
                                    border: "1px solid #d7d2c8",
                                }}
                            />
                        </label>
                    )}

                    {feedback && (
                        <div
                            style={{
                                padding: "10px 12px",
                                borderRadius: 10,
                                background: feedback.includes("Erro") ? "#fef2f2" : "#ecfdf5",
                                color: feedback.includes("Erro") ? "#991b1b" : "#065f46",
                                fontSize: 13,
                            }}
                        >
                            {feedback}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={sending}
                        style={{
                            width: "100%",
                            padding: "12px 16px",
                            borderRadius: 10,
                            border: "none",
                            background: "#1b4332",
                            color: "#ffffff",
                            fontWeight: 600,
                            fontSize: 14,
                            cursor: sending ? "not-allowed" : "pointer",
                            opacity: sending ? 0.7 : 1,
                        }}
                    >
                        {sending ? "Enviando..." : "Enviar para todos os cadastrados"}
                    </button>

                </form>
            </div>
        </div>
    );
}
