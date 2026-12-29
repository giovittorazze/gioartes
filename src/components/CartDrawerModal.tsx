import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ARTIST_PIX_KEY, UBERABA_SHIPPING_FEE } from "../services/database";
import type {
  CartItem,
  OrderRecord,
  PaymentMethod,
  ShippingOption,
  UserAccount,
} from "../types/shop";
import CreditCardForm from "./CreditCardForm";

interface CartDrawerModalProps {
  isOpen: boolean;
  items: CartItem[];
  currentUser: UserAccount | null;
  onClose: () => void;
  onRemoveItem: (artId: number) => void | Promise<void>;
  onCheckout: (
    shippingOption: ShippingOption,
    paymentMethod?: PaymentMethod
  ) => Promise<OrderRecord | null> | OrderRecord | null;
  onDeleteOrder: (orderId: string) => void | Promise<void>;
  onCardPaymentSuccess?: (
    orderId: string,
    paymentId: string,
    installments: number,
    installmentValue: number
  ) => void | Promise<void>;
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
  onCardPaymentSuccess,
}: CartDrawerModalProps) {
  const [step, setStep] = useState<
    "cart" | "shipping" | "pix" | "card" | "card_success"
  >("cart");
  const [shippingOption, setShippingOption] =
    useState<ShippingOption>("uberaba");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedPix, setCopiedPix] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [cardResult, setCardResult] = useState<{
    paymentId: string;
    installments: number;
    installmentValue: number;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep("cart");
      setShippingOption("uberaba");
      setPaymentMethod("pix");
      setCompletedOrder(null);
      setQrDataUrl("");
      setCopiedPix(false);
      setIsGenerating(false);
      setCardResult(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!completedOrder?.pixPayload || step !== "pix") return;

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
  }, [completedOrder, step]);

  if (!isOpen) return null;

  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);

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

  const handleProceedPayment = async () => {
    setIsGenerating(true);
    try {
      const order = await onCheckout(shippingOption, paymentMethod);
      if (order) {
        setCompletedOrder(order);
        setStep(paymentMethod === "credit_card" ? "card" : "pix");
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

  const handleCardSuccess = async (
    paymentId: string,
    installments: number,
    installmentValue: number
  ) => {
    if (!completedOrder) return;

    setCardResult({ paymentId, installments, installmentValue });

    if (onCardPaymentSuccess) {
      await onCardPaymentSuccess(
        completedOrder.id,
        paymentId,
        installments,
        installmentValue
      );
    }

    setStep("card_success");
  };

  const headerTitle =
    step === "shipping"
      ? "Entrega e Pagamento"
      : step === "pix"
        ? "Pagamento via Pix"
        : step === "card"
          ? "Cartão de Crédito"
          : step === "card_success"
            ? "Pagamento Aprovado"
            : "Carrinho de Compras";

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
          <div className="cart-header-title-group">
            <h2>{headerTitle}</h2>
            {step === "cart" && totalUnits > 0 && (
              <span className="cart-count-pill">
                {totalUnits} {totalUnits === 1 ? "obra" : "obras"}
              </span>
            )}
          </div>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela"
          >
            ✕
          </button>
        </div>

        {step === "cart" && items.length > 0 && (
          <div className="cart-stepper-bar" aria-label="Etapas da compra">
            <span className="cart-step-chip active">1. Sacola</span>
            <span className="cart-step-divider" aria-hidden="true">
              →
            </span>
            <span className="cart-step-chip">2. Entrega</span>
            <span className="cart-step-divider" aria-hidden="true">
              →
            </span>
            <span className="cart-step-chip">3. Pagamento</span>
          </div>
        )}

        {step === "shipping" && (
          <div className="cart-stepper-bar" aria-label="Etapas da compra">
            <span className="cart-step-chip done">1. Sacola</span>
            <span className="cart-step-divider" aria-hidden="true">
              →
            </span>
            <span className="cart-step-chip active">2. Entrega</span>
            <span className="cart-step-divider" aria-hidden="true">
              →
            </span>
            <span className="cart-step-chip">3. Pagamento</span>
          </div>
        )}

        {(step === "pix" || step === "card" || step === "card_success") && (
          <div className="cart-stepper-bar" aria-label="Etapas da compra">
            <span className="cart-step-chip done">1. Sacola</span>
            <span className="cart-step-divider" aria-hidden="true">
              →
            </span>
            <span className="cart-step-chip done">2. Entrega</span>
            <span className="cart-step-divider" aria-hidden="true">
              →
            </span>
            <span className="cart-step-chip active">3. Pagamento</span>
          </div>
        )}

        {step === "card_success" && completedOrder && cardResult ? (
          <div className="pix-payment-box">
            <div className="cart-success-banner">
              <span className="cart-success-badge">✓ Aprovado</span>
              <p className="pix-subtitle">
                Pagamento confirmado para o pedido{" "}
                <strong>{completedOrder.id}</strong>!
              </p>
            </div>

            <div className="pix-summary-box">
              <div className="pix-summary-row">
                <span>Forma de pagamento:</span>
                <strong>Cartão de Crédito</strong>
              </div>
              <div className="pix-summary-row">
                <span>Parcelamento:</span>
                <strong>
                  {cardResult.installments}x de{" "}
                  {formatCurrency(cardResult.installmentValue)}
                </strong>
              </div>
              <div className="pix-summary-row pix-summary-total">
                <span>Total pago:</span>
                <strong>{formatCurrency(completedOrder.totalValue)}</strong>
              </div>
              {cardResult.paymentId && (
                <div className="pix-summary-row">
                  <span>ID do pagamento:</span>
                  <strong>{cardResult.paymentId}</strong>
                </div>
              )}
            </div>

            <button
              type="button"
              className="primary-submit-btn"
              onClick={onClose}
            >
              Concluir
            </button>
          </div>
        ) : step === "card" && completedOrder && currentUser ? (
          <div className="shipping-step-box">
            <CreditCardForm
              orderId={String(completedOrder.id)}
              totalAmount={Number(completedOrder.totalValue)}
              currentUser={currentUser}
              onSuccess={handleCardSuccess}
              onBack={async () => {
                await onDeleteOrder(completedOrder.id);
                setCompletedOrder(null);
                setStep("shipping");
              }}
            />
          </div>
        ) : step === "pix" && completedOrder ? (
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
                {copiedPix ? "✓ Código Pix copiado!" : "Copiar código Pix"}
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
                <strong>Endereço de entrega cadastrado:</strong>
                <span>
                  {currentUser.street}, {currentUser.number} —{" "}
                  {currentUser.neighborhood}
                </span>
                <span>{currentUser.cityState}</span>
              </div>
            )}

            <div className="shipping-options-list">
              <span className="cart-section-label">Forma de entrega</span>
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

            <div className="shipping-options-list">
              <span className="cart-section-label">Forma de pagamento</span>
              <label
                className={`shipping-option-card ${
                  paymentMethod === "pix" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "pix"}
                  onChange={() => setPaymentMethod("pix")}
                />
                <div className="shipping-option-texts">
                  <strong>Pix (À vista)</strong>
                  <span>QR Code gerado na hora ({ARTIST_PIX_KEY})</span>
                </div>
                <span className="cart-payment-tag">Instantâneo</span>
              </label>

              <label
                className={`shipping-option-card ${
                  paymentMethod === "credit_card" ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "credit_card"}
                  onChange={() => setPaymentMethod("credit_card")}
                />
                <div className="shipping-option-texts">
                  <strong>Cartão de Crédito</strong>
                  <span>Parcele com segurança via Mercado Pago</span>
                </div>
                <span className="cart-payment-tag">Parcelado</span>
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
                <span>
                  {paymentMethod === "pix"
                    ? `Total no Pix (${ARTIST_PIX_KEY}):`
                    : "Total no Cartão:"}
                </span>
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
                  onClick={handleProceedPayment}
                  disabled={isGenerating}
                >
                  {isGenerating
                    ? "Gerando..."
                    : paymentMethod === "credit_card"
                      ? "Continuar para Cartão"
                      : "Gerar QR Code Pix"}
                </button>
              </div>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="cart-empty-state">
            <div className="cart-empty-icon" aria-hidden="true">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="9" cy="21" r="1.5" />
                <circle cx="20" cy="21" r="1.5" />
                <path d="M2.5 3h3l2.2 11.2a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
              </svg>
            </div>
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
                    <div className="cart-item-meta-line">
                      <span className="cart-item-price">{item.price}</span>
                      {item.quantity > 1 && (
                        <span className="cart-item-qty">
                          Qtd: {item.quantity}
                        </span>
                      )}
                    </div>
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
              <div className="pix-summary-row">
                <span>Obras selecionadas:</span>
                <strong>
                  {totalUnits} {totalUnits === 1 ? "peça" : "peças"}
                </strong>
              </div>
              <div className="cart-total-line">
                <span>Subtotal:</span>
                <strong>{formatCurrency(subtotalValue)}</strong>
              </div>
              <button
                type="button"
                className="checkout-btn"
                onClick={handleGoToShipping}
              >
                Finalizar compra →
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
