import { useEffect, useState } from "react";
import { TransferInvoiceDocument } from "./TransferInvoiceDocument";
import { db, formatCpf, formatPhone } from "../services/database";
import type { OrderRecord, UserAccount } from "../types/shop";

interface AdminOrdersEntry {
  order: OrderRecord;
  buyer: UserAccount | null;
}

interface AdminOrdersModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  paidEntries: AdminOrdersEntry[];
  onClose: () => void;
  onOrderUpdated?: () => void | Promise<void>;
}

function formatCurrency(value?: number): string {
  const safeValue =
    typeof value === "number" && !Number.isNaN(value) ? value : 0;
  return safeValue.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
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

function isOrderDelivered(order: OrderRecord): boolean {
  const status = order.deliveryStatus as string | undefined;
  return status === "entregue" || status === "delivered";
}

export function AdminOrdersModal({
  isOpen,
  isAdmin,
  paidEntries,
  onClose,
  onOrderUpdated,
}: AdminOrdersModalProps) {
  const [deliveredIds, setDeliveredIds] = useState<string[]>([]);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [selectedInvoiceEntry, setSelectedInvoiceEntry] =
    useState<AdminOrdersEntry | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setUpdatingOrderId(null);
      setFeedbackError(null);
      setSelectedInvoiceEntry(null);
    }
  }, [isOpen]);

  if (!isOpen || !isAdmin) return null;

  const totalRevenue = paidEntries.reduce(
    (sum, entry) => sum + (entry.order.totalValue ?? 0),
    0
  );

  const handleMarkAsDelivered = async (orderId: string) => {
    setFeedbackError(null);
    setUpdatingOrderId(orderId);

    try {
      const result = await db.markOrderAsDeliveredByAdmin(orderId);
      if (!result.ok) {
        setFeedbackError(
          result.message || "Não foi possível marcar o pedido como entregue."
        );
        return;
      }

      setDeliveredIds((prev) =>
        prev.includes(orderId) ? prev : [...prev, orderId]
      );
      await onOrderUpdated?.();
    } catch {
      setFeedbackError("Erro inesperado ao atualizar o status de entrega.");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Pedidos pagos — Administrador"
      onClick={onClose}
    >
      <div
        className="shop-modal-card orders-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <h2>
            {selectedInvoiceEntry
              ? `Nota de Posse — ${selectedInvoiceEntry.order.id}`
              : `Administrador — Pedidos Pagos (${paidEntries.length})`}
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

        {selectedInvoiceEntry ? (
          <TransferInvoiceDocument
            order={
              deliveredIds.includes(selectedInvoiceEntry.order.id)
                ? {
                    ...selectedInvoiceEntry.order,
                    deliveryStatus: "entregue",
                  }
                : selectedInvoiceEntry.order
            }
            buyer={selectedInvoiceEntry.buyer}
            onBack={() => setSelectedInvoiceEntry(null)}
            onPrint={() => window.print()}
          />
        ) : (
          <>
            <div className="admin-summary-banner">
              <span>Total confirmado em pedidos pagos:</span>
              <strong>{formatCurrency(totalRevenue)}</strong>
            </div>

            {feedbackError && (
              <div className="form-feedback form-feedback-error">
                {feedbackError}
              </div>
            )}

            {paidEntries.length === 0 ? (
              <div className="cart-empty-state">
                <p>Nenhum pedido pago registrado até o momento.</p>
              </div>
            ) : (
              <div className="orders-list">
                {paidEntries.map(({ order, buyer }) => {
                  const isPickup = order.shippingOption === "retirada";
                  const delivered =
                    isOrderDelivered(order) || deliveredIds.includes(order.id);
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
                            Pago em:{" "}
                            {formatDateBr(order.paidAt || order.createdAt)}
                          </span>
                        </div>
                        <span className="order-status-pill order-status-paid">
                          {delivered ? "Entregue" : "Pago"}
                        </span>
                      </div>

                      <div className="admin-buyer-box">
                        <strong>Comprador:</strong>{" "}
                        {buyer ? buyer.fullName : "Usuário não encontrado"}
                        {buyer && (
                          <>
                            {" "}
                            {buyer.cpf
                              ? formatCpf(buyer.cpf)
                              : "Não informado"}{" "}
                            <strong>WhatsApp:</strong>{" "}
                            {formatPhone(buyer.whatsapp || "") || "-"}
                            <div className="admin-buyer-address">
                              <strong>Endereço:</strong> {buyer.street},{" "}
                              {buyer.number} — {buyer.neighborhood},{" "}
                              {buyer.cityState}
                            </div>
                          </>
                        )}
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
                          <span>Total pago</span>
                          <strong>{formatCurrency(order.totalValue)}</strong>
                        </div>

                        <div className="order-pending-actions">
                          <button
                            type="button"
                            className="order-invoice-btn"
                            onClick={() =>
                              setSelectedInvoiceEntry({ order, buyer })
                            }
                          >
                            Nota de posse
                          </button>

                          {isPickup &&
                            (delivered ? (
                              <span className="order-status-pill order-status-paid">
                                Entregue
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="checkout-btn"
                                disabled={updatingOrderId === order.id}
                                onClick={() => handleMarkAsDelivered(order.id)}
                              >
                                {updatingOrderId === order.id
                                  ? "Atualizando..."
                                  : "Marcar como entregue"}
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
