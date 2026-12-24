import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ARTIST_PIX_KEY, UBERABA_SHIPPING_FEE } from "../services/database";
import type {
  CartItem,
  OrderRecord,
  ShippingOption,
  UserAccount,
} from "../types/shop";

interface CartDrawerModalProps {
  isOpen: boolean;
  items: CartItem[];
  currentUser: UserAccount | null;
  onClose: () => void;
  onRemoveItem: (artId: number) => void | Promise<void>;
  onCheckout: (
    shippingOption: ShippingOption
  ) => Promise<OrderRecord | null> | OrderRecord | null;
  onDeleteOrder: (orderId: string) => void | Promise<void>;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function CartDrawerModal({
  isOpen,
  items,
  currentUser,
  onClose,
  onRemoveItem,
  onCheckout,
  onDeleteOrder,
}: CartDrawerModalProps) {
  const [step, setStep] = useState<"cart" | "shipping" | "pix">("cart");
  const [shippingOption, setShippingOption] =
    useState<ShippingOption>("uberaba");
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedPix, setCopiedPix] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep("cart");
      setShippingOption("uberaba");
      setCompletedOrder(null);
      setQrDataUrl("");
      setCopiedPix(false);
      setIsGenerating(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!completedOrder?.pixPayload) return;

    let active = true;
    QRCode.toDataURL(completedOrder.pixPayload, {
      width: 240,
      margin: 2,
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });

    return () => {
      active = false;
    };
  }, [completedOrder]);

  if (!isOpen) return null;

  const subtotalValue = items.reduce(
    (sum, item) => sum + item.priceValue * item.quantity,
    0
  );
  const shippingValue =
    shippingOption === "uberaba" ? UBERABA_SHIPPING_FEE : 0;
  const totalWithShipping = subtotalValue + shippingValue;

  const handleGoToShipping = () => {
    if (items.length === 0) return;
    setStep("shipping");
  };

  const handleGeneratePix = async () => {
    setIsGenerating(true);
    try {
      const order = await onCheckout(shippingOption);
      if (order) {
        setCompletedOrder(order);
        setStep("pix");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyPixCode = async () => {
    if (!completedOrder?.pixPayload) return;
    try {
      await navigator.clipboard.writeText(completedOrder.pixPayload);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      setCopiedPix(false);
    }
  };

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Seu carrinho de compras"
      onClick={onClose}
    >
      <div
        className="shop-modal-card cart-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <h2>
            {step === "shipping"
              ? "Entrega e Frete"
              : step === "pix"
                ? "Pagamento via Pix"
                : "Carrinho de Compras"}
          </h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela"
          >
            ✕
          </button>
        </div>

        {step === "pix" && completedOrder ? (
          <div className="pix-payment-box">
            <p className="pix-subtitle">
              Escaneie o QR Code com o aplicativo do seu banco para pagar a{" "}
              <strong>Giovanni Vittorazze</strong>:
            </p>

            {qrDataUrl && (
              <div className="pix-qr-wrapper">
                <img
                  src={qrDataUrl}
                  alt="QR Code Pix para pagamento"
                  className="pix-qr-image"
                />
              </div>
            )}

            <div className="pix-summary-box">
              <div className="pix-summary-row">
                <span>Obras:</span>
                <strong>{formatCurrency(completedOrder.subtotalValue)}</strong>
              </div>
              <div className="pix-summary-row">
                <span>
                  {completedOrder.shippingOption === "uberaba"
                    ? "Frete (Uberaba):"
                    : "Retirada / Combinar:"}
                </span>
                <strong>{formatCurrency(completedOrder.shippingValue)}</strong>
              </div>
              <div className="pix-summary-row pix-summary-total">
                <span>Total a pagar:</span>
                <strong>{formatCurrency(completedOrder.totalValue)}</strong>
              </div>
              <div className="pix-summary-row">
                <span>Chave Pix (CPF):</span>
                <strong>{completedOrder.pixKey}</strong>
              </div>
            </div>

            <div className="pix-code-box">
              <span className="pix-code-label">Pix Copia e Cola:</span>
              <textarea
                readOnly
                value={completedOrder.pixPayload}
                className="pix-code-textarea"
                rows={3}
              />
              <button
                type="button"
                className="copy-pix-btn"
                onClick={handleCopyPixCode}
              >
                {copiedPix ? "Código Pix copiado!" : "Copiar código Pix"}
              </button>
            </div>

            <button
              type="button"
              className="primary-submit-btn"
              onClick={onClose}
            >
              Concluir
            </button>

            <button
              type="button"
              className="order-delete-btn full-width-delete"
              onClick={async () => {
                await onDeleteOrder(completedOrder.id);
                onClose();
              }}
            >
              Não vou mais concluir — Deletar pedido
            </button>
          </div>
        ) : step === "shipping" ? (
          <div className="shipping-step-box">
            {currentUser && (
              <div className="shipping-address-card">
                <strong>Endereço cadastrado:</strong>
                <span>
                  {currentUser.street}, {currentUser.number} —{" "}
                  {currentUser.neighborhood}
                </span>
                <span>{currentUser.cityState}</span>
              </div>
            )}

            <div className="shipping-options-list">
              <label
                className={`shipping-option-card ${
                  shippingOption === "uberaba" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="shippingOption"
                  checked={shippingOption === "uberaba"}
                  onChange={() => setShippingOption("uberaba")}
                />
                <div className="shipping-option-texts">
                  <strong>Frete para qualquer lugar de Uberaba</strong>
                  <span>Entrega em domicílio em Uberaba</span>
                </div>
                <strong className="shipping-option-price">
                  + {formatCurrency(UBERABA_SHIPPING_FEE)}
                </strong>
              </label>

              <label
                className={`shipping-option-card ${
                  shippingOption === "retirada" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="shippingOption"
                  checked={shippingOption === "retirada"}
                  onChange={() => setShippingOption("retirada")}
                />
                <div className="shipping-option-texts">
                  <strong>Retirada / Combinar envio</strong>
                  <span>Sem taxa de frete de Uberaba neste passo</span>
                </div>
                <strong className="shipping-option-price">Grátis</strong>
              </label>
            </div>

            <div className="cart-footer-box">
              <div className="pix-summary-row">
                <span>Subtotal das obras:</span>
                <span>{formatCurrency(subtotalValue)}</span>
              </div>
              <div className="pix-summary-row">
                <span>Frete:</span>
                <span>{formatCurrency(shippingValue)}</span>
              </div>
              <div className="cart-total-line">
                <span>Total no Pix ({ARTIST_PIX_KEY}):</span>
                <strong>{formatCurrency(totalWithShipping)}</strong>
              </div>

              <div className="shipping-actions-row">
                <button
                  type="button"
                  className="secondary-back-btn"
                  onClick={() => setStep("cart")}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  className="checkout-btn"
                  onClick={handleGeneratePix}
                  disabled={isGenerating}
                >
                  {isGenerating ? "Gerando..." : "Gerar QR Code Pix"}
                </button>
              </div>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="cart-empty-state">
            <p>Seu carrinho está vazio no momento.</p>
            <span>
              Clique no botão verde de carrinho ao lado do preço de qualquer obra
              disponível para adicioná-la.
            </span>
          </div>
        ) : (
          <>
            <div className="cart-items-list">
              {items.map((item) => (
                <div key={item.artId} className="cart-item-row">
                  <img
                    src={item.cover}
                    alt={item.title}
                    className="cart-item-thumb"
                  />
                  <div className="cart-item-info">
                    <strong>{item.title}</strong>
                    <span>{item.measures}</span>
                    <span className="cart-item-price">{item.price}</span>
                  </div>
                  <button
                    type="button"
                    className="cart-remove-btn"
                    onClick={() => onRemoveItem(item.artId)}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>

            <div className="cart-footer-box">
              <div className="cart-total-line">
                <span>Subtotal:</span>
                <strong>{formatCurrency(subtotalValue)}</strong>
              </div>
              <button
                type="button"
                className="checkout-btn"
                onClick={handleGoToShipping}
              >
                Finalizar compra
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
