import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ARTIST_PIX_KEY } from "../services/database";
import {
  calculateCorreiosShipping,
  consolidateCartPackage,
  formatCep,
  isUberabaCep,
  normalizeCep,
} from "../services/correiosShipping";
import { calculateAppliedCoupons } from "../services/couponsService";
import type {
  ArtItem,
  CartItem,
  OrderRecord,
  PaymentMethod,
  ShippingOption,
  ShippingQuoteOption,
  UserAccount,
  UserCoupon,
} from "../types/shop";
import CreditCardForm from "./CreditCardForm";

export type { ShippingQuoteOption };

export interface CheckoutShippingSelection {
  shippingOption: ShippingOption;
  shippingValue: number;
  shippingServiceName: string;
  shippingCep: string;
}

export interface CheckoutCouponSelection {
  discountCouponId?: string;
  shippingCouponId?: string;
}

interface CartDrawerModalProps {
  isOpen: boolean;
  items: CartItem[];
  currentUser: UserAccount | null;
  arts?: ArtItem[];
  availableDiscountCoupons?: UserCoupon[];
  availableShippingCoupons?: UserCoupon[];
  selectedDiscountCouponId?: string;
  selectedShippingCouponId?: string;
  hasCompletedFirstPurchase?: boolean;
  onSelectDiscountCoupon?: (couponId: string) => void;
  onSelectShippingCoupon?: (couponId: string) => void;
  onClose: () => void;
  onRemoveItem: (artId: number) => void | Promise<void>;
  onCheckout: (
    shippingDetails: CheckoutShippingSelection,
    paymentMethod?: PaymentMethod,
    couponSelection?: CheckoutCouponSelection
  ) => Promise<OrderRecord | null> | OrderRecord | null;
  onDeleteOrder: (orderId: string) => void | Promise<void>;
  onCardPaymentSuccess?: (
    orderId: string,
    paymentId: string,
    installments: number,
    installmentValue: number
  ) => void | Promise<void>;
}

const TEMPORARY_COUPON_VALIDITY_DAYS = 30;

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function isTemporaryCoupon(coupon: UserCoupon): boolean {
  const sourceKey = String(coupon.sourceKey || "").toLowerCase();
  const title = String(coupon.title || "").toLowerCase();
  const description = String(coupon.description || "").toLowerCase();

  return (
    sourceKey === "welcome_signup" ||
    title.includes("boas-vindas") ||
    description.includes("30 dias")
  );
}

function isCouponWithinValidity(
  coupon: UserCoupon,
  nowMs: number = Date.now()
): boolean {
  if (!isTemporaryCoupon(coupon)) return true;

  const raw = coupon as unknown as {
    expiresAt?: string | null;
    expires_at?: string | null;
    createdAt?: string | null;
    created_at?: string | null;
  };

  const explicitExpiry = raw.expiresAt ?? raw.expires_at;
  if (explicitExpiry) {
    const expMs = new Date(String(explicitExpiry)).getTime();
    if (!Number.isNaN(expMs)) {
      return nowMs <= expMs;
    }
  }

  const createdRaw = raw.createdAt ?? raw.created_at;
  if (!createdRaw) return true;

  const createdMs = new Date(String(createdRaw)).getTime();
  if (Number.isNaN(createdMs)) return true;

  return (
    nowMs <= createdMs + TEMPORARY_COUPON_VALIDITY_DAYS * 24 * 60 * 60 * 1000
  );
}

export function CartDrawerModal({
  isOpen,
  items,
  currentUser,
  arts = [],
  availableDiscountCoupons = [],
  availableShippingCoupons = [],
  selectedDiscountCouponId = "",
  selectedShippingCouponId = "",
  hasCompletedFirstPurchase = false,
  onSelectDiscountCoupon,
  onSelectShippingCoupon,
  onClose,
  onRemoveItem,
  onCheckout,
  onDeleteOrder,
  onCardPaymentSuccess,
}: CartDrawerModalProps) {
  const [step, setStep] = useState<
    "cart" | "shipping" | "pix" | "card" | "card_success"
  >("cart");
  const [destinationCep, setDestinationCep] = useState<string>("");
  const [quotes, setQuotes] = useState<ShippingQuoteOption[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>("");
  const [isCalculatingShipping, setIsCalculatingShipping] =
    useState<boolean>(false);
  const [shippingError, setShippingError] = useState<string | null>(null);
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
      const initialCep = normalizeCep(
        currentUser?.address?.cep ||
          (isUberabaCep(currentUser?.address?.cep) ? "" : "38010000")
      );
      setStep("cart");
      setDestinationCep(formatCep(initialCep));
      setQuotes([]);
      setSelectedQuoteId("");
      setIsCalculatingShipping(false);
      setShippingError(null);
      setPaymentMethod("pix");
      setCompletedOrder(null);
      setQrDataUrl("");
      setCopiedPix(false);
      setIsGenerating(false);
      setCardResult(null);
    }
  }, [isOpen, currentUser]);

  const runShippingQuote = async (cepInput: string) => {
    const clean = normalizeCep(cepInput);
    if (clean.length !== 8) {
      setQuotes([]);
      setSelectedQuoteId("");
      setShippingError(
        "Digite um CEP válido com 8 dígitos para calcular o frete."
      );
      return;
    }

    setIsCalculatingShipping(true);
    setShippingError(null);
    try {
      const options = await calculateCorreiosShipping({
        destinationCep: clean,
        items,
      });
      setQuotes(options);
      setSelectedQuoteId((prev) =>
        options.some((opt) => opt.id === prev) ? prev : options[0]?.id || ""
      );
    } catch (err) {
      setQuotes([]);
      setSelectedQuoteId("");
      setShippingError(
        err instanceof Error
          ? err.message
          : "Não foi possível calcular o frete dos Correios."
      );
    } finally {
      setIsCalculatingShipping(false);
    }
  };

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

  const consolidatedPkg = consolidateCartPackage(items);
  const cleanCep = normalizeCep(destinationCep);
  const isLocalFreeUberaba = isUberabaCep(cleanCep);

  const selectedQuote =
    quotes.find((opt) => opt.id === selectedQuoteId) ?? quotes[0] ?? null;

  const rawShippingValue = isLocalFreeUberaba
    ? 0
    : selectedQuote
      ? Number(selectedQuote.price)
      : 0;

  const nowMs = Date.now();

  const selectableDiscountCoupons = availableDiscountCoupons.filter((c) => {
    if (c.status !== "available") return false;
    if (!isCouponWithinValidity(c, nowMs)) return false;
    return true;
  });

  const selectableShippingCoupons = availableShippingCoupons.filter((c) => {
    if (c.status !== "available") return false;
    if (!isCouponWithinValidity(c, nowMs)) return false;
    return true;
  });

  const selectedDiscountCoupon =
    selectableDiscountCoupons.find((c) => c.id === selectedDiscountCouponId) ??
    availableDiscountCoupons.find((c) => c.id === selectedDiscountCouponId) ??
    null;
  const selectedShippingCoupon =
    selectableShippingCoupons.find((c) => c.id === selectedShippingCouponId) ??
    availableShippingCoupons.find((c) => c.id === selectedShippingCouponId) ??
    null;

  const couponCalc = calculateAppliedCoupons({
    items,
    arts,
    shippingValue: rawShippingValue,
    selectedDiscountCoupon,
    selectedShippingCoupon,
    hasCompletedFirstPurchase,
  });

  const totalWithShipping = couponCalc.finalTotal;

  const handleGoToShipping = async () => {
    if (items.length === 0) return;
    setStep("shipping");
    const defaultCep = normalizeCep(destinationCep) || "38010000";
    setDestinationCep(formatCep(defaultCep));
    await runShippingQuote(defaultCep);
  };

  const handleProceedPayment = async () => {
    if (cleanCep.length !== 8) {
      setShippingError("Informe um CEP válido com 8 dígitos.");
      return;
    }

    if (!isLocalFreeUberaba && !selectedQuote) {
      setShippingError("Calcule e selecione uma opção de envio dos Correios.");
      return;
    }

    const shippingSelection: CheckoutShippingSelection = isLocalFreeUberaba
      ? {
          shippingOption: "uberaba",
          shippingValue: rawShippingValue,
          shippingServiceName: "Frete Grátis Uberaba",
          shippingCep: formatCep(cleanCep),
        }
      : {
          shippingOption: "correios",
          shippingValue: rawShippingValue,
          shippingServiceName: selectedQuote!.serviceName,
          shippingCep: formatCep(cleanCep),
        };

    setIsGenerating(true);
    try {
      const order = await onCheckout(shippingSelection, paymentMethod, {
        discountCouponId: selectedDiscountCouponId || undefined,
        shippingCouponId: selectedShippingCouponId || undefined,
      });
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
              {(completedOrder.discountCouponAmount ?? 0) > 0 && (
                <div className="pix-summary-row">
                  <span>Desconto cupom (Mandalas/Desenhos):</span>
                  <strong>
                    -{formatCurrency(completedOrder.discountCouponAmount ?? 0)}
                  </strong>
                </div>
              )}
              <div className="pix-summary-row">
                <span>
                  {completedOrder.shippingServiceName ||
                    (completedOrder.shippingOption === "uberaba"
                      ? "Frete Grátis Uberaba"
                      : "Correios")}
                  :
                </span>
                <strong>
                  {completedOrder.shippingValue === 0
                    ? "Grátis"
                    : formatCurrency(completedOrder.shippingValue)}
                </strong>
              </div>
              {(completedOrder.shippingCouponAmount ?? 0) > 0 && (
                <div className="pix-summary-row">
                  <span>Desconto cupom de frete:</span>
                  <strong>
                    -{formatCurrency(completedOrder.shippingCouponAmount ?? 0)}
                  </strong>
                </div>
              )}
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
                <strong>Endereço cadastrado:</strong>
                <span>
                  {currentUser.street}, {currentUser.number} —{" "}
                  {currentUser.neighborhood}
                </span>
                <span>{currentUser.cityState}</span>
              </div>
            )}

            <div className="shipping-options-list">
              <span className="cart-section-label">CEP de entrega</span>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="00000-000"
                  value={destinationCep}
                  onChange={(e) => setDestinationCep(formatCep(e.target.value))}
                  style={{
                    flex: 1,
                    padding: "10px 12px",
                    borderRadius: "10px",
                    border: "1px solid #cbd5e1",
                  }}
                />
                <button
                  type="button"
                  className="secondary-back-btn"
                  onClick={() => runShippingQuote(destinationCep)}
                  disabled={isCalculatingShipping}
                >
                  {isCalculatingShipping ? "Calculando..." : "Calcular frete"}
                </button>
              </div>

              <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
                Pacote consolidado: {consolidatedPkg.totalWeightKg} kg ·{" "}
                {consolidatedPkg.widthCm}x{consolidatedPkg.heightCm}x
                {consolidatedPkg.lengthCm} cm
              </span>

              {shippingError && (
                <span
                  style={{
                    fontSize: "0.82rem",
                    color: "#b91c1c",
                    fontWeight: 600,
                  }}
                >
                  {shippingError}
                </span>
              )}

              {quotes.map((quote) => {
                const isSelected = selectedQuote?.id === quote.id;
                return (
                  <label
                    key={quote.id}
                    className={`shipping-option-card ${isSelected ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="shippingQuote"
                      checked={isSelected}
                      onChange={() => setSelectedQuoteId(quote.id)}
                    />
                    <div className="shipping-option-texts">
                      <strong>
                        {quote.serviceName}
                        {quote.isEstimated ? " (estimativa)" : ""}
                      </strong>
                      <span>
                        Prazo estimado: {quote.deliveryDays}{" "}
                        {quote.deliveryDays === 1 ? "dia útil" : "dias úteis"}
                      </span>
                    </div>
                    <strong className="shipping-option-price">
                      {quote.price === 0 ? "Grátis" : formatCurrency(quote.price)}
                    </strong>
                  </label>
                );
              })}
            </div>

            <div className="shipping-options-list">
              <span className="cart-section-label">
                Cupons combináveis (Desconto + Frete)
              </span>

              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label
                  htmlFor="coupon-discount-select"
                  style={{ fontSize: "0.8rem", fontWeight: 600 }}
                >
                  Cupom de Desconto (apenas mandalas e desenhos)
                </label>
                <select
                  id="coupon-discount-select"
                  value={selectedDiscountCouponId}
                  onChange={(e) => onSelectDiscountCoupon?.(e.target.value)}
                  style={{
                    padding: "9px 12px",
                    borderRadius: "10px",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  <option value="">Sem cupom de desconto</option>
                  {selectableDiscountCoupons.map((coupon) => {
                    const tempSuffix = isTemporaryCoupon(coupon)
                      ? " • Temporário"
                      : "";
                    return (
                      <option key={coupon.id} value={coupon.id}>
                        {coupon.title} ({formatCurrency(coupon.amount)})
                        {tempSuffix}
                      </option>
                    );
                  })}
                </select>
                {couponCalc.discountCouponError && (
                  <span style={{ fontSize: "0.78rem", color: "#b91c1c" }}>
                    {couponCalc.discountCouponError}
                  </span>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <label
                  htmlFor="coupon-shipping-select"
                  style={{ fontSize: "0.8rem", fontWeight: 600 }}
                >
                  Cupom de Frete (qualquer compra)
                </label>
                <select
                  id="coupon-shipping-select"
                  value={selectedShippingCouponId}
                  onChange={(e) => onSelectShippingCoupon?.(e.target.value)}
                  style={{
                    padding: "9px 12px",
                    borderRadius: "10px",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  <option value="">Sem cupom de frete</option>
                  {selectableShippingCoupons.map((coupon) => {
                    const tempSuffix = isTemporaryCoupon(coupon)
                      ? " • Temporário"
                      : "";
                    return (
                      <option key={coupon.id} value={coupon.id}>
                        {coupon.title} ({formatCurrency(coupon.amount)})
                        {tempSuffix}
                      </option>
                    );
                  })}
                </select>
                {couponCalc.shippingCouponError && (
                  <span style={{ fontSize: "0.78rem", color: "#b91c1c" }}>
                    {couponCalc.shippingCouponError}
                  </span>
                )}
              </div>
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
              {couponCalc.discountCouponAppliedAmount > 0 && (
                <div className="pix-summary-row">
                  <span>
                    Desconto cupom (Mandalas/Desenhos)
                    {selectedDiscountCoupon &&
                    isTemporaryCoupon(selectedDiscountCoupon)
                      ? " • Temporário"
                      : ""}
                    :
                  </span>
                  <span>
                    -{formatCurrency(couponCalc.discountCouponAppliedAmount)}
                  </span>
                </div>
              )}
              <div className="pix-summary-row">
                <span>
                  {isLocalFreeUberaba
                    ? "Frete (Uberaba):"
                    : selectedQuote
                      ? `Frete (${selectedQuote.serviceName}):`
                      : "Frete:"}
                </span>
                <span>
                  {rawShippingValue === 0
                    ? "Grátis"
                    : formatCurrency(rawShippingValue)}
                </span>
              </div>
              {couponCalc.shippingCouponAppliedAmount > 0 && (
                <div className="pix-summary-row">
                  <span>Desconto cupom de frete:</span>
                  <span>
                    -{formatCurrency(couponCalc.shippingCouponAppliedAmount)}
                  </span>
                </div>
              )}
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
                  disabled={
                    isGenerating ||
                    isCalculatingShipping ||
                    (!isLocalFreeUberaba && !selectedQuote)
                  }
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
