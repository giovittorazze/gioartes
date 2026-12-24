import { formatCpf, formatPhone } from "../services/database";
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

export function AdminOrdersModal({
  isOpen,
  isAdmin,
  paidEntries,
  onClose,
}: AdminOrdersModalProps) {
  if (!isOpen || !isAdmin) return null;

  const totalRevenue = paidEntries.reduce(
    (sum, entry) => sum + (entry.order.totalValue ?? 0),
    0
  );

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
          <h2>Administrador — Pedidos Pagos ({paidEntries.length})</h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela"
          >
            ✕
          </button>
        </div>

        <div className="admin-summary-banner">
          <span>Total confirmado em pedidos pagos:</span>
          <strong>{formatCurrency(totalRevenue)}</strong>
        </div>

        {paidEntries.length === 0 ? (
          <div className="cart-empty-state">
            <p>Nenhum pedido pago registrado até o momento.</p>
          </div>
        ) : (
          <div className="orders-list">
            {paidEntries.map(({ order, buyer }) => (
              <div key={order.id} className="order-card">
                <div className="order-card-top">
                  <div>
                    <strong>Pedido #{order.id}</strong>
                    <span className="order-date">
                      Pago em: {formatDateBr(order.paidAt || order.createdAt)}
                    </span>
                  </div>
                  <span className="order-status-pill order-status-paid">
                    Pago
                  </span>
                </div>

                <div className="admin-buyer-box">
                  <strong>Comprador:</strong>{" "}
                  {buyer ? buyer.fullName : "Usuário não encontrado"}
                  {buyer && (
                    <>
                      {" "}
                      • <strong>CPF:</strong> {formatCpf(buyer.cpf)} •{" "}
                      <strong>WhatsApp:</strong>{" "}
                      {formatPhone(buyer.whatsapp || "") || "-"}
                      <div className="admin-buyer-address">
                        <strong>Endereço:</strong> {buyer.street}, {buyer.number}{" "}
                        — {buyer.neighborhood}, {buyer.cityState}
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
                    <span>
                      {order.shippingOption === "uberaba"
                        ? "Frete (Uberaba)"
                        : "Retirada / Combinar"}
                    </span>
                    <strong>{formatCurrency(order.shippingValue ?? 0)}</strong>
                  </div>
                </div>

                <div className="order-card-footer">
                  <div className="order-total-wrap">
                    <span>Total pago</span>
                    <strong>{formatCurrency(order.totalValue)}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
