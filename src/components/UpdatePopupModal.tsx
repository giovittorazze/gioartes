import { useState } from "react";
import type { StoreNotificationItem } from "../services/notifications";

interface UpdatePopupModalProps {
  isOpen: boolean;
  items: StoreNotificationItem[];
  isPushEnabled: boolean;
  pushStatusMessage: string | null;
  onEnablePush: () => void;
  onDisablePush: () => void;
  onNavigate: (item: StoreNotificationItem) => void;
  onDismiss: () => void;
}

const primaryBtnStyle = {
  padding: "10px 14px",
  borderRadius: 10,
  border: "none",
  background: "#1b4332",
  color: "#ffffff",
  fontWeight: 600,
  fontSize: 13,
  cursor: "pointer",
};

const isIphoneOrIpadNotice = (msg: string | null) =>
  Boolean(msg && msg.toLowerCase().includes("tela de início"));

const isErrorNotice = (msg: string | null) => {
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes("erro") ||
    lower.includes("negada") ||
    lower.includes("inválida") ||
    lower.includes("não foi possível") ||
    lower.includes("não configurada") ||
    lower.includes("não suporta") ||
    lower.includes("incompleta") ||
    lower.includes("p-256")
  );
};

const iphoneGuideImageSrc = `${import.meta.env.BASE_URL}instrucoes-iphone-tela-inicio.png`;

export function UpdatePopupModal({
  isOpen,
  items,
  isPushEnabled,
  pushStatusMessage,
  onEnablePush,
  onDisablePush,
  onNavigate,
  onDismiss,
}: UpdatePopupModalProps) {
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (!isOpen) return null;

  const showGuideButton =
    showIosGuide || isIphoneOrIpadNotice(pushStatusMessage);

  const isIos = isIphoneOrIpadNotice(pushStatusMessage);
  const isErr = !isIos && isErrorNotice(pushStatusMessage);

  const statusBg = isIos ? "#fffbeb" : isErr ? "#fef2f2" : "#ecfdf5";
  const statusColor = isIos ? "#92400e" : isErr ? "#991b1b" : "#065f46";
  const statusBorder = isIos
    ? "1px solid #fcd34d"
    : isErr
    ? "1px solid #fecaca"
    : "1px solid #a7f3d0";

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Notificações e novidades"
      onClick={onDismiss}
    >
      <div
        className="shop-modal-card"
        style={{ maxWidth: 460 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <h2>{items.length > 0 ? "Novidades para você" : "Notificações"}</h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onDismiss}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        {items.length > 0 ? (
          <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
            <p style={{ margin: 0, fontSize: 14, color: "#555" }}>
              Novas publicações desde sua última visita na galeria e no atelier:
            </p>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: "1px solid #e4dfd5",
                  borderRadius: 12,
                  padding: 12,
                  display: "grid",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: 999,
                      background: "#f3efe6",
                      color: "#1b4332",
                    }}
                  >
                    {item.type === "atelier" ? "Novo no atelier" : "Nova obra"}
                  </span>
                  <strong style={{ fontSize: 14 }}>{item.title}</strong>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "#444" }}>
                  {item.message}
                </p>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 4,
                  }}
                >
                  <span style={{ fontSize: 12, color: "#777" }}>
                    {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                  </span>
                  <button
                    type="button"
                    style={{ ...primaryBtnStyle, padding: "6px 12px", fontSize: 12 }}
                    onClick={() => onNavigate(item)}
                  >
                    {item.type === "atelier" ? "Abrir atelier" : "Ver na galeria"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ margin: "0 0 14px", fontSize: 14, color: "#555" }}>
            {isPushEnabled
              ? "As notificações estão ativadas neste aparelho para sua conta."
              : "Ative as notificações para ser avisado quando novas obras ou registros do atelier forem publicados."}
          </p>
        )}

        {pushStatusMessage && (
          <div
            role="status"
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              marginBottom: 12,
              background: statusBg,
              color: statusColor,
              border: statusBorder,
              fontSize: 13,
              lineHeight: 1.45,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              display: "grid",
              gap: 8,
            }}
          >
            <span>{pushStatusMessage}</span>

            {showGuideButton && (
              <button
                type="button"
                onClick={() => setShowIosGuide((prev) => !prev)}
                style={{
                  justifySelf: "start",
                  padding: "7px 12px",
                  borderRadius: 8,
                  border: "1px solid #b45309",
                  background: "#ffffff",
                  color: "#92400e",
                  fontWeight: 600,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {showIosGuide
                  ? "Ocultar instruções com foto"
                  : "Ver instruções com foto"}
              </button>
            )}
          </div>
        )}

        {showIosGuide && (
          <div
            style={{
              border: "1px solid #e4dfd5",
              borderRadius: 12,
              padding: 12,
              marginBottom: 14,
              background: "#faf8f4",
              display: "grid",
              gap: 10,
            }}
          >
            <strong style={{ fontSize: 14, color: "#1b4332" }}>
              Como adicionar à Tela de Início (iPhone / iPad)
            </strong>

            <ol
              style={{
                margin: 0,
                paddingLeft: 18,
                fontSize: 13,
                color: "#333",
                display: "grid",
                gap: 6,
              }}
            >
              <li>
                <strong>Passo 1:</strong> No Safari, toque no botão da barra
                inferior esquerda indicado na imagem.
              </li>
              <li>
                <strong>Passo 2:</strong> Toque em <strong>Compartilhar</strong>.
              </li>
              <li>
                <strong>Passo 3:</strong> Role e toque em{" "}
                <strong>Adicionar à Tela de Início</strong>.
              </li>
              <li>
                <strong>Passo 4:</strong> Toque em <strong>Adicionar</strong> no
                canto superior direito e abra o site pelo novo ícone na Tela
                de Início para ativar as notificações.
              </li>
            </ol>

            <img
              src={iphoneGuideImageSrc}
              alt="Passo a passo para adicionar à Tela de Início no iPhone"
              style={{
                width: "100%",
                maxHeight: 240,
                objectFit: "contain",
                borderRadius: 8,
                border: "1px solid #e4dfd5",
                background: "#ffffff",
              }}
            />

            <a
              href={iphoneGuideImageSrc}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                justifySelf: "start",
                fontSize: 12,
                fontWeight: 600,
                color: "#1b4332",
                textDecoration: "underline",
              }}
            >
              Abrir imagem em tamanho ampliado
            </a>
          </div>
        )}

        <div style={{ display: "grid", gap: 8 }}>
          {isPushEnabled ? (
            <button
              type="button"
              onClick={onDisablePush}
              style={{
                width: "100%",
                padding: "11px 16px",
                borderRadius: 10,
                border: "1px solid #b91c1c",
                background: "#fff",
                color: "#b91c1c",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Desativar notificações neste aparelho
            </button>
          ) : (
            <button
              type="button"
              onClick={onEnablePush}
              style={{
                width: "100%",
                padding: "11px 16px",
                borderRadius: 10,
                border: "1px solid #14532d",
                background: "#fff",
                color: "#14532d",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Receber notificações no celular / computador
            </button>
          )}

          <button
            type="button"
            style={{ ...primaryBtnStyle, width: "100%", padding: "11px 16px" }}
            onClick={onDismiss}
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
