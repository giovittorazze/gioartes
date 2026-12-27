import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { formatCpf } from "../services/database";
import { fetchUserReviewedOrderIds } from "../services/reviews";
import type { OrderRecord, UserAccount } from "../types/shop";
import OrderReviewModal from "./OrderReviewModal";

interface OrdersModalProps {
  isOpen: boolean;
  currentUser: UserAccount | null;
  orders: OrderRecord[];
  onClose: () => void;
  onConfirmPayment: (orderId: string) => void | Promise<void>;
  onDeleteOrder: (orderId: string) => void | Promise<void>;
}

const WHATSAPP_NUMBER = "5534998641993";

function formatCurrency(value?: number): string {
  const safeValue =
    typeof value === "number" && !Number.isNaN(value) ? value : 0;
  return safeValue.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function getOrderTotal(order: OrderRecord): number {
  if (typeof order.totalValue === "number" && !Number.isNaN(order.totalValue)) {
    return order.totalValue;
  }
  const subtotal =
    typeof order.subtotalValue === "number" && !Number.isNaN(order.subtotalValue)
      ? order.subtotalValue
      : 0;
  const shipping =
    typeof order.shippingValue === "number" && !Number.isNaN(order.shippingValue)
      ? order.shippingValue
      : 0;
  return subtotal + shipping;
}

function formatDateBr(isoString?: string): string {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function buildOrderWhatsAppUrl(
  order: OrderRecord,
  buyerName: string
): string {
  const artNames = (order.items ?? [])
    .map((item) => item.title)
    .filter(Boolean);
  const artsText =
    artNames.length > 0 ? artNames.join(", ") : "a obra comprada";

  const message =
    order.shippingOption === "uberaba"
      ? `Olá Giovanni! Sou ${buyerName}, acabei de concluir o pagamento do pedido #${order.id} e gostaria de combinar o horário da entrega da(s) obra(s): ${artsText}.`
      : `Olá Giovanni! Sou ${buyerName}, acabei de concluir o pagamento do pedido #${order.id} e gostaria de combinar o horário e dia da retirada da(s) obra(s): ${artsText}.`;

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

function isOrderDelivered(order: OrderRecord): boolean {
  return order.deliveryStatus === "entregue";
}

export function OrdersModal({
  isOpen,
  currentUser,
  orders,
  onClose,
  onConfirmPayment,
  onDeleteOrder,
}: OrdersModalProps) {
  const [payingOrder, setPayingOrder] = useState<OrderRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copiedPix, setCopiedPix] = useState(false);
  const [transferDocOrder, setTransferDocOrder] = useState<OrderRecord | null>(
    null
  );
  const [postPaymentOrder, setPostPaymentOrder] = useState<OrderRecord | null>(
    null
  );
  const [reviewedOrderIds, setReviewedOrderIds] = useState<string[]>([]);
  const [reviewTarget, setReviewTarget] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setPayingOrder(null);
      setTransferDocOrder(null);
      setPostPaymentOrder(null);
      setReviewTarget(null);
      setQrDataUrl("");
      setCopiedPix(false);
      return;
    }

    if (!currentUser?.id) return;

    let active = true;
    fetchUserReviewedOrderIds(currentUser.id)
      .then((ids) => {
        if (active) setReviewedOrderIds(ids);
      })
      .catch(() => {
        if (active) setReviewedOrderIds([]);
      });

    return () => {
      active = false;
    };
  }, [isOpen, currentUser?.id]);

  useEffect(() => {
    if (!payingOrder?.pixPayload) {
      setQrDataUrl("");
      return;
    }

    let active = true;
    QRCode.toDataURL(payingOrder.pixPayload, {
      width: 220,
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
  }, [payingOrder]);

  if (!isOpen || !currentUser) return null;

  const handleCopyPix = async () => {
    if (!payingOrder?.pixPayload) return;
    try {
      await navigator.clipboard.writeText(payingOrder.pixPayload);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      setCopiedPix(false);
    }
  };

  const handleMarkPaid = async (order: OrderRecord) => {
    await onConfirmPayment(order.id);
    setPayingOrder(null);
    setPostPaymentOrder({
      ...order,
      status: "pago",
      paidAt: order.paidAt || new Date().toISOString(),
    });
  };

  const handleDeleteOrderClick = async (orderId: string) => {
    await onDeleteOrder(orderId);
    if (payingOrder?.id === orderId) {
      setPayingOrder(null);
    }
    if (postPaymentOrder?.id === orderId) {
      setPostPaymentOrder(null);
    }
    if (transferDocOrder?.id === orderId) {
      setTransferDocOrder(null);
    }
    if (reviewTarget?.id === orderId) {
      setReviewTarget(null);
    }
  };

  const handlePrintTransferDoc = () => {
    window.print();
  };

  const handleReviewSubmitted = (orderId: string) => {
    setReviewedOrderIds((prev) =>
      prev.includes(orderId) ? prev : [...prev, orderId]
    );
    setReviewTarget(null);
  };

  const isDeliveryOrder = postPaymentOrder?.shippingOption === "uberaba";
  const postPaymentArtsLabel = (postPaymentOrder?.items ?? [])
    .map((item) => item.title)
    .join(", ");

  const firstReviewItem = reviewTarget?.items?.[0];
  const reviewArtworkTitle =
    (reviewTarget?.items ?? [])
      .map((item) => item.title)
      .filter(Boolean)
      .join(", ") || "Obra adquirida";

  return (
    <>
      <div
        className="shop-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Meus pedidos"
        onClick={onClose}
      >
        <div
          className="shop-modal-card orders-modal-card"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shop-modal-header">
            <h2>
              {postPaymentOrder
                ? isDeliveryOrder
                  ? "Combinar Horário da Entrega"
                  : "Combinar Horário e Dia da Retirada"
                : transferDocOrder
                  ? `Transferência de Posse — ${transferDocOrder.id}`
                  : payingOrder
                    ? `Pagar Pedido ${payingOrder.id}`
                    : "Meus Pedidos"}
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

          {postPaymentOrder ? (
            <div className="post-payment-box">
              <div className="post-payment-status">Pagamento confirmado!</div>
              <p className="post-payment-message">
                {isDeliveryOrder
                  ? "Combinar horário da entrega com Giovanni."
                  : "Combinar o horário e dia da retirada da arte com Giovanni."}
              </p>

              <div className="order-items-summary">
                <div className="order-item-line">
                  <span>Pedido:</span>
                  <strong>#{postPaymentOrder.id}</strong>
                </div>
                <div className="order-item-line">
                  <span>Obra(s) comprada(s):</span>
                  <strong>{postPaymentArtsLabel || "-"}</strong>
                </div>
                <div className="order-item-line">
                  <span>Modalidade:</span>
                  <strong>
                    {isDeliveryOrder ? "Entrega (Uberaba)" : "Retirada da arte"}
                  </strong>
                </div>
              </div>

              <a
                href={buildOrderWhatsAppUrl(
                  postPaymentOrder,
                  currentUser.fullName
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="whatsapp-btn post-payment-whatsapp-btn"
              >
                Chamar Giovanni no WhatsApp
              </a>

              <div className="shipping-actions-row">
                <button
                  type="button"
                  className="secondary-back-btn"
                  onClick={() => setPostPaymentOrder(null)}
                >
                  Ver pedidos
                </button>
                <button
                  type="button"
                  className="checkout-btn"
                  onClick={() => {
                    const paidRef = postPaymentOrder;
                    setPostPaymentOrder(null);
                    setTransferDocOrder(paidRef);
                  }}
                >
                  Nota de posse
                </button>
              </div>
            </div>
          ) : transferDocOrder ? (
            <div className="transfer-invoice-wrapper">
              <div
                className="transfer-invoice-box"
                id="transfer-invoice-printable"
              >
                <div className="transfer-invoice-header">
                  <span className="transfer-badge">
                    Termo de Transferência de Posse
                  </span>
                  <h3>Giovanni Vittorazze — Ateliê de Arte</h3>
                  <div className="transfer-doc-meta">
                    <span>
                      <strong>Documento nº:</strong> {transferDocOrder.id}
                    </span>
                    <span>
                      <strong>Emissão:</strong>{" "}
                      {formatDateBr(
                        transferDocOrder.paidAt || transferDocOrder.createdAt
                      )}
                    </span>
                  </div>
                </div>

                <div className="transfer-grid-2">
                  <div className="transfer-section">
                    <span className="transfer-section-title">
                      1. Cedente (Artista / Ateliê)
                    </span>
                    <span>
                      <strong>Giovanni Vittorazze</strong>
                    </span>
                    <span>Uberaba / MG</span>
                  </div>

                  <div className="transfer-section">
                    <span className="transfer-section-title">
                      2. Adquirente (Proprietário)
                    </span>
                    <span>
                      <strong>Nome:</strong> {currentUser.fullName}
                    </span>
                    <span>
                      <strong>CPF:</strong>{" "}
                      {currentUser.cpf
                        ? formatCpf(currentUser.cpf)
                        : "Não informado"}
                    </span>
                    <span>
                      <strong>Endereço:</strong> {currentUser.street},{" "}
                      {currentUser.number} — {currentUser.neighborhood},{" "}
                      {currentUser.cityState}
                    </span>
                  </div>
                </div>

                <div className="transfer-section">
                  <span className="transfer-section-title">
                    3. Obra(s) Transferida(s)
                  </span>
                  <ul className="transfer-items-list">
                    {(transferDocOrder.items ?? []).map((item) => (
                      <li key={item.artId}>
                        <strong>{item.title}</strong> ({item.measures}) —{" "}
                        {item.price}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="transfer-section">
                  <span className="transfer-section-title">
                    4. Liquidação e Posse
                  </span>
                  <div className="transfer-summary-row">
                    <span>
                      <strong>Valor total pago:</strong>{" "}
                      {formatCurrency(getOrderTotal(transferDocOrder))}
                    </span>
                    <span>
                      <strong>Situação da obra:</strong>{" "}
                      {isOrderDelivered(transferDocOrder)
                        ? "Entregue (obra em mãos)"
                        : transferDocOrder.shippingOption === "uberaba"
                          ? "Entrega em Uberaba"
                          : "Retirada / A combinar"}
                    </span>
                  </div>
                  <p className="transfer-declaration">
                    Declara-se para os devidos fins que a posse da(s) obra(s)
                    acima identificada(s) foi transferida ao adquirente após a
                    confirmação do pagamento, preservando integralmente os
                    direitos autorais do artista.
                  </p>
                </div>
              </div>

              <div className="transfer-actions-row no-print">
                <button
                  type="button"
                  className="secondary-back-btn"
                  onClick={() => setTransferDocOrder(null)}
                >
                  Voltar aos pedidos
                </button>
                <button
                  type="button"
                  className="checkout-btn"
                  onClick={handlePrintTransferDoc}
                >
                  Imprimir / Salvar PDF
                </button>
              </div>
            </div>
          ) : payingOrder ? (
            <div className="pix-payment-box">
              <p className="pix-subtitle">
                Pedido <strong>{payingOrder.id}</strong> — Total:{" "}
                <strong>{formatCurrency(getOrderTotal(payingOrder))}</strong>
              </p>

              {qrDataUrl && (
                <div className="pix-qr-wrapper">
                  <img
                    src={qrDataUrl}
                    alt={`QR Code Pix do pedido ${payingOrder.id}`}
                    className="pix-qr-image"
                  />
                </div>
              )}

              <div className="pix-summary-box">
                <div className="pix-summary-row">
                  <span>Chave Pix (CPF):</span>
                  <strong>{payingOrder.pixKey || "09938218636"}</strong>
                </div>
                <div className="pix-summary-row">
                  <span>Frete:</span>
                  <strong>
                    {formatCurrency(payingOrder.shippingValue ?? 0)}
                  </strong>
                </div>
                <div className="pix-summary-row pix-summary-total">
                  <span>Total:</span>
                  <strong>{formatCurrency(getOrderTotal(payingOrder))}</strong>
                </div>
              </div>

              <div className="pix-code-box">
                <span className="pix-code-label">Pix Copia e Cola:</span>
                <textarea
                  readOnly
                  value={payingOrder.pixPayload || ""}
                  className="pix-code-textarea"
                  rows={3}
                />
                <button
                  type="button"
                  className="copy-pix-btn"
                  onClick={handleCopyPix}
                >
                  {copiedPix ? "Código Pix copiado!" : "Copiar código Pix"}
                </button>
              </div>

              <div className="shipping-actions-row">
                <button
                  type="button"
                  className="secondary-back-btn"
                  onClick={() => setPayingOrder(null)}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  className="checkout-btn"
                  onClick={() => handleMarkPaid(payingOrder)}
                >
                  Confirmar pagamento
                </button>
              </div>

              <button
                type="button"
                className="order-delete-btn full-width-delete"
                onClick={() => handleDeleteOrderClick(payingOrder.id)}
              >
                Não vou mais pagar — Deletar pedido
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="cart-empty-state">
              <p>Você ainda não possui pedidos cadastrados.</p>
              <span>
                Adicione uma obra disponível ao carrinho e finalize a compra para
                acompanhar aqui.
              </span>
            </div>
          ) : (
            <div className="orders-list">
              {orders.map((order) => {
                const isPending = order.status !== "pago";
                const total = getOrderTotal(order);
                const delivered = isOrderDelivered(order);
                const alreadyReviewed = reviewedOrderIds.includes(order.id);
                const shippingLabel =
                  order.shippingOption === "uberaba"
                    ? "Frete (Uberaba)"
                    : delivered
                      ? "Entregue"
                      : "Retirada / Combinar";

                return (
                  <div key={order.id} className="order-card">
                    <div className="order-card-top">
                      <div>
                        <strong>Pedido #{order.id}</strong>
                        <span className="order-date">
                          {formatDateBr(order.createdAt)}
                        </span>
                      </div>
                      <span
                        className={`order-status-pill ${
                          isPending ? "order-status-pending" : "order-status-paid"
                        }`}
                      >
                        {isPending ? "Pendente" : "Pago"}
                      </span>
                    </div>

                    <div className="order-items-summary">
                      {(order.items ?? []).map((item) => (
                        <div key={item.artId} className="order-item-line">
                          <span>{item.title}</span>
                          <strong>{item.price}</strong>
                        </div>
                      ))}
                      <div className="order-item-line">
                        <span>{shippingLabel}</span>
                        <strong>
                          {formatCurrency(order.shippingValue ?? 0)}
                        </strong>
                      </div>
                    </div>

                    <div className="order-card-footer">
                      <div className="order-total-wrap">
                        <span>Total</span>
                        <strong>{formatCurrency(total)}</strong>
                      </div>

                      {isPending ? (
                        <div className="order-pending-actions">
                          <button
                            type="button"
                            className="order-delete-btn"
                            onClick={() => handleDeleteOrderClick(order.id)}
                          >
                            Deletar pedido
                          </button>
                          <button
                            type="button"
                            className="order-pay-btn"
                            onClick={() => setPayingOrder(order)}
                          >
                            Pagar
                          </button>
                        </div>
                      ) : (
                        <div className="order-pending-actions">
                          {order.shippingOption === "uberaba" ? (
                            delivered ? (
                              <span className="order-status-pill order-status-paid">
                                Entregue
                              </span>
                            ) : (
                              <a
                                href={buildOrderWhatsAppUrl(
                                  order,
                                  currentUser.fullName
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="whatsapp-btn"
                              >
                                Combinar entrega
                              </a>
                            )
                          ) : delivered ? (
                            <span className="order-status-pill order-status-paid">
                              Entregue
                            </span>
                          ) : (
                            <a
                              href={buildOrderWhatsAppUrl(
                                order,
                                currentUser.fullName
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="whatsapp-btn"
                            >
                              Combinar retirada
                            </a>
                          )}

                          {delivered &&
                            (alreadyReviewed ? (
                              <span className="order-status-pill order-status-paid">
                                Avaliado
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="order-pay-btn"
                                onClick={() => setReviewTarget(order)}
                              >
                                Avaliar obra
                              </button>
                            ))}

                          <button
                            type="button"
                            className="order-invoice-btn"
                            onClick={() => setTransferDocOrder(order)}
                          >
                            Nota de posse
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {reviewTarget && currentUser?.id && (
        <OrderReviewModal
          orderId={reviewTarget.id}
          artworkId={firstReviewItem?.artId || null}
          artworkTitle={reviewArtworkTitle}
          deliveryMethod={
            reviewTarget.shippingOption === "uberaba" ? "envio" : "retirada"
          }
          userId={currentUser.id}
          authorName={currentUser.fullName || "Cliente"}
          onClose={() => setReviewTarget(null)}
          onSubmitted={handleReviewSubmitted}
        />
      )}
    </>
  );
}
