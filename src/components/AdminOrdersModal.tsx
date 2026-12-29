import { useMemo, useState } from "react";
import { db } from "../services/database";
import type { OrderRecord, UserAccount } from "../types/shop";

interface PaidOrderEntry {
  order: OrderRecord;
  buyer: UserAccount | null;
}

interface AdminOrdersModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  paidEntries: PaidOrderEntry[];
  onClose: () => void;
  onOrderUpdated: () => Promise<void> | void;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminOrdersModal({
  isOpen,
  isAdmin,
  paidEntries,
  onClose,
  onOrderUpdated,
}: AdminOrdersModalProps) {
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [selectedNoteEntry, setSelectedNoteEntry] =
    useState<PaidOrderEntry | null>(null);

  const totalRevenue = useMemo(
    () =>
      paidEntries.reduce(
        (sum, entry) => sum + Number(entry.order.totalValue || 0),
        0
      ),
    [paidEntries]
  );

  if (!isOpen || !isAdmin) return null;

  const handleMarkAsDelivered = async (orderId: string) => {
    setMarkingId(orderId);
    setFeedbackMessage(null);

    try {
      const res = await db.markOrderAsDeliveredByAdmin(orderId);
      if (!res.ok) {
        setFeedbackMessage(
          res.message || "Não foi possível atualizar a entrega."
        );
        return;
      }

      setFeedbackMessage(`Pedido #${orderId} marcado como entregue.`);
      await onOrderUpdated();
    } finally {
      setMarkingId(null);
    }
  };

  const handlePrintNote = () => {
    setTimeout(() => {
      window.print();
    }, 60);
  };

  if (selectedNoteEntry) {
    const { order, buyer } = selectedNoteEntry;
    const isDelivered = order.deliveryStatus === "entregue";
    const buyerName = buyer?.fullName || "Adquirente não identificado";
    const buyerCpf = buyer?.cpf || "Não informado";
    const buyerAddress = buyer
      ? `${buyer.street}, ${buyer.number} — ${buyer.neighborhood}, ${buyer.cityState}${
          order.shippingCep ? ` · CEP \${order.shippingCep}` : ""
        }`
      : "Endereço não informado";

    return (
      <div
        className="shop-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Nota de Posse — ${order.id}`}
        onClick={() => setSelectedNoteEntry(null)}
      >
        <div
          className="shop-modal-card possession-note-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shop-modal-header no-print">
            <h2>Nota de Posse — #{order.id}</h2>
            <button
              type="button"
              className="shop-modal-close"
              onClick={() => setSelectedNoteEntry(null)}
              aria-label="Fechar nota de posse"
            >
              ✕
            </button>
          </div>

          <div className="possession-sheets-container">
            {/* FOLHA 1 DE 2: TERMO DE TRANSFERÊNCIA DE POSSE */}
            <section
              className="possession-sheet possession-sheet-page-1"
              aria-label="Folha 1 de 2 — Termo de Transferência de Posse"
            >
              <div className="possession-sheet-header">
                <div>
                  <span className="possession-sheet-tag">
                    Folha 1 de 2 · Termo de Posse
                  </span>
                  <h3>Giovanni Vittorazze — Ateliê de Arte</h3>
                </div>
                <div className="possession-meta-box">
                  <span>
                    <strong>Doc.:</strong> #{order.id}
                  </span>
                  <span>
                    <strong>Emissão:</strong>{" "}
                    {formatDateTime(order.paidAt || order.createdAt)}
                  </span>
                </div>
              </div>

              <div className="possession-grid-2col">
                <div className="possession-info-card">
                  <span className="possession-label">1. Cedente (Artista)</span>
                  <strong>Giovanni Vittorazze</strong>
                  <span>Uberaba / MG</span>
                </div>

                <div className="possession-info-card">
                  <span className="possession-label">
                    2. Adquirente (Proprietário)
                  </span>
                  <strong>{buyerName}</strong>
                  <span>CPF: {buyerCpf}</span>
                  <span>{buyerAddress}</span>
                </div>
              </div>

              <div className="possession-section">
                <span className="possession-label">3. Obra(s) Transferida(s)</span>
                <ul className="possession-items-list">
                  {order.items.map((item, idx) => (
                    <li
                      key={`${order.id}-${item.artId}-${idx}`}
                      className="possession-item-row"
                    >
                      <div>
                        <strong>{item.title}</strong>
                        <span>
                          {item.measures} · Qtd: {item.quantity}
                        </span>
                      </div>
                      <strong>
                        {formatCurrency(item.priceValue * item.quantity)}
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="possession-section">
                <span className="possession-label">4. Liquidação e Posse</span>
                <div className="possession-summary-grid">
                  <div>
                    <span>Valor total pago</span>
                    <strong>{formatCurrency(order.totalValue)}</strong>
                  </div>
                  <div>
                    <span>Envio</span>
                    <strong>
                      {order.shippingServiceName ||
                        (order.shippingOption === "uberaba"
                          ? "Frete Grátis Uberaba"
                          : "Correios")}{" "}
                      (
                      {order.shippingValue === 0
                        ? "Grátis"
                        : formatCurrency(order.shippingValue)}
                      )
                    </strong>
                  </div>
                  <div>
                    <span>Situação da obra</span>
                    <strong>
                      {isDelivered
                        ? "Entregue (obra em mãos)"
                        : "Pagamento confirmado"}
                    </strong>
                  </div>
                </div>

                <p className="possession-legal-text">
                  Declara-se para os devidos fins que a posse da(s) obra(s)
                  acima identificada(s) foi transferida ao adquirente após a
                  confirmação do pagamento, preservando-se integralmente os
                  direitos autorais e morais do artista.
                </p>
              </div>
            </section>

            {/* FOLHA 2 DE 2: CANHOTO DE RECEBIMENTO E ASSINATURA */}
            <section
              className="possession-sheet possession-sheet-page-2"
              aria-label="Folha 2 de 2 — Canhoto de Recebimento"
            >
              <div className="possession-cut-divider" aria-hidden="true">
                <span>✂ FOLHA 2 DE 2 — CANHOTO DE RECEBIMENTO</span>
              </div>

              <div className="possession-sheet-header">
                <div>
                  <span className="possession-sheet-tag">
                    Folha 2 de 2 · Comprovante de Entrega
                  </span>
                  <h3>Canhoto de Recebimento — Pedido #{order.id}</h3>
                </div>
                <div className="possession-meta-box">
                  <span>
                    <strong>Data de referência:</strong>{" "}
                    {formatDateTime(order.deliveredAt || order.paidAt)}
                  </span>
                </div>
              </div>

              <p className="possession-receipt-statement">
                Recebi de <strong>Giovanni Vittorazze</strong> a(s) obra(s):{" "}
                <strong>
                  {order.items
                    .map((i) => `${i.title} (${i.measures})`)
                    .join(", ")}
                </strong>
                , em perfeito estado de conservação, confirmando o recebimento e
                a transferência de posse.
              </p>

              <div className="possession-signature-grid">
                <div className="possession-signature-line">
                  <div className="signature-blank" />
                  <strong>Assinatura do Adquirente ({buyerName})</strong>
                  <span>CPF: {buyerCpf}</span>
                </div>

                <div className="possession-signature-line">
                  <div className="signature-blank" />
                  <strong>Data de entrega / retirada</strong>
                  <span>Local: Uberaba / MG</span>
                </div>
              </div>
            </section>
          </div>

          <div className="possession-actions-bar no-print">
            <button
              type="button"
              className="secondary-back-btn"
              onClick={() => setSelectedNoteEntry(null)}
            >
              Voltar
            </button>
            <button
              type="button"
              className="checkout-btn"
              onClick={handlePrintNote}
            >
              Imprimir / Salvar PDF (2 folhas)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Administrador — Pedidos Pagos"
      onClick={onClose}
    >
      <div
        className="shop-modal-card admin-orders-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <div>
            <h2>Administrador — Pedidos Pagos ({paidEntries.length})</h2>
            <p className="admin-orders-subtitle">
              Total confirmado em pedidos pagos:{" "}
              <strong>{formatCurrency(totalRevenue)}</strong>
            </p>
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

        {feedbackMessage && (
          <div className="admin-feedback-banner" role="status">
            {feedbackMessage}
          </div>
        )}

        {paidEntries.length === 0 ? (
          <div className="cart-empty-state">
            <p>Nenhum pedido pago encontrado no momento.</p>
          </div>
        ) : (
          <div className="admin-orders-list">
            {paidEntries.map(({ order, buyer }) => {
              const isDelivered = order.deliveryStatus === "entregue";
              const isUpdating = markingId === order.id;

              return (
                <article key={order.id} className="admin-order-card">
                  <div className="admin-order-top">
                    <div className="admin-order-id-group">
                      <strong>Pedido #{order.id}</strong>
                      <span>
                        Pago em: {formatDateTime(order.paidAt || order.createdAt)}
                      </span>
                    </div>
                    <span
                      className={`admin-delivery-badge ${
                        isDelivered ? "delivered" : "pending"
                      }`}
                    >
                      {isDelivered ? "Entregue" : "Pendente de entrega"}
                    </span>
                  </div>

                  <div className="admin-buyer-box">
                    <div>
                      <strong>Comprador:</strong>{" "}
                      <span>
                        {buyer?.fullName || "Não informado"}
                        {buyer?.cpf ? ` · CPF ${buyer.cpf}` : ""}
                      </span>
                    </div>
                    <div>
                      <strong>WhatsApp:</strong>{" "}
                      <span>{buyer?.whatsapp || buyer?.phone || "—"}</span>
                    </div>
                    <div>
                      <strong>Endereço:</strong>{" "}
                      <span>
                        {buyer
                          ? `${buyer.street}, ${buyer.number} — ${buyer.neighborhood}, ${buyer.cityState}`
                          : "Endereço não cadastrado"}
                        {order.shippingCep ? ` · CEP ${order.shippingCep}` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="admin-order-items">
                    {order.items.map((item, idx) => (
                      <div
                        key={`${order.id}-${item.artId}-${idx}`}
                        className="admin-order-item-row"
                      >
                        <span>
                          {item.title}{" "}
                          {item.quantity > 1 ? `×${item.quantity}` : ""}
                        </span>
                        <strong>
                          {formatCurrency(item.priceValue * item.quantity)}
                        </strong>
                      </div>
                    ))}

                    <div className="admin-order-item-row">
                      <span>
                        {order.shippingServiceName ||
                          (order.shippingOption === "uberaba"
                            ? "Frete Grátis Uberaba"
                            : "Correios")}
                      </span>
                      <strong>
                        {order.shippingValue === 0
                          ? "Grátis"
                          : formatCurrency(order.shippingValue)}
                      </strong>
                    </div>
                  </div>

                  <div className="admin-order-footer">
                    <div className="admin-order-total">
                      <span>Total pago</span>
                      <strong>{formatCurrency(order.totalValue)}</strong>
                    </div>

                    <div className="admin-order-actions">
                      <button
                        type="button"
                        className="secondary-back-btn"
                        onClick={() =>
                          setSelectedNoteEntry({ order, buyer })
                        }
                      >
                        Nota de posse
                      </button>

                      {!isDelivered ? (
                        <button
                          type="button"
                          className="checkout-btn"
                          onClick={() => handleMarkAsDelivered(order.id)}
                          disabled={isUpdating}
                        >
                          {isUpdating ? "Salvando..." : "Marcar entregue"}
                        </button>
                      ) : (
                        <span className="admin-delivered-label">
                          ✓ Entregue
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
