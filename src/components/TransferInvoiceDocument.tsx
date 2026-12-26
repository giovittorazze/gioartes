import { formatCpf } from "../services/database";
import type { OrderRecord, UserAccount } from "../types/shop";

interface TransferInvoiceDocumentProps {
  order: OrderRecord;
  buyer?: UserAccount | null;
  onBack: () => void;
  onPrint?: () => void;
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

function isOrderDelivered(order: OrderRecord): boolean {
  const status = order.deliveryStatus as string | undefined;
  return status === "entregue" || status === "delivered";
}

export function TransferInvoiceDocument({
  order,
  buyer,
  onBack,
  onPrint,
}: TransferInvoiceDocumentProps) {
  const buyerName = buyer?.fullName || "Comprador não identificado";
  const buyerCpf = buyer?.cpf ? formatCpf(buyer.cpf) : "Não informado";
  const buyerAddress = buyer
    ? `${buyer.street || ""}, ${buyer.number || ""} — ${buyer.neighborhood || ""}, ${buyer.cityState || ""}`
    : "Endereço não informado";

  const artSummary =
    (order.items ?? [])
      .map((item) => `${item.title} (${item.measures})`)
      .join(", ") || "Obra identificada no pedido";

  const handlePrintClick = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  return (
    <div className="transfer-invoice-wrapper">
      <div className="transfer-invoice-box" id="transfer-invoice-printable">
        <div className="transfer-invoice-header">
          <span className="transfer-badge">Termo de Transferência de Posse</span>
          <h3>Giovanni Vittorazze — Ateliê de Arte</h3>
          <div className="transfer-doc-meta">
            <span>
              <strong>Documento nº:</strong> {order.id}
            </span>
            <span>
              <strong>Emissão:</strong>{" "}
              {formatDateBr(order.paidAt || order.createdAt)}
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
              <strong>Nome:</strong> {buyerName}
            </span>
            <span>
              <strong>CPF:</strong> {buyerCpf}
            </span>
            <span>
              <strong>Endereço:</strong> {buyerAddress}
            </span>
          </div>
        </div>

        <div className="transfer-section">
          <span className="transfer-section-title">
            3. Obra(s) Transferida(s)
          </span>
          <ul className="transfer-items-list">
            {(order.items ?? []).map((item) => (
              <li key={item.artId}>
                <strong>{item.title}</strong> ({item.measures}) — {item.price}
              </li>
            ))}
          </ul>
        </div>

        <div className="transfer-section">
          <span className="transfer-section-title">4. Liquidação e Posse</span>
          <div className="transfer-summary-row">
            <span>
              <strong>Valor total pago:</strong>{" "}
              {formatCurrency(getOrderTotal(order))}
            </span>
            <span>
              <strong>Situação da obra:</strong>{" "}
              {isOrderDelivered(order)
                ? "Entregue (obra em mãos)"
                : order.shippingOption === "uberaba"
                  ? "Entrega em Uberaba"
                  : "Retirada / A combinar"}
            </span>
          </div>
          <p className="transfer-declaration">
            Declara-se para os devidos fins que a posse da(s) obra(s) acima
            identificada(s) foi transferida ao adquirente após a confirmação do
            pagamento, preservando integralmente os direitos autorais do artista.
          </p>
        </div>

        <div className="transfer-stub-divider" aria-hidden="true">
          <span>✂ DESTACAR CANHOTO DE RECEBIMENTO</span>
        </div>

        <div className="transfer-stub-box">
          <div className="transfer-stub-header">
            <strong>CANHOTO DE RECEBIMENTO — PEDIDO #{order.id}</strong>
            <span>{formatDateBr(order.deliveredAt || new Date().toISOString())}</span>
          </div>
          <p className="transfer-stub-text">
            Recebi de <strong>Giovanni Vittorazze</strong> a(s) obra(s):{" "}
            <strong>{artSummary}</strong>, em perfeito estado, confirmando a
            transferência de posse.
          </p>
          <div className="transfer-signature-grid">
            <div className="transfer-signature-line">
              <span>Assinatura do Adquirente ({buyerName})</span>
            </div>
            <div className="transfer-signature-line">
              <span>CPF / Data de retirada</span>
            </div>
          </div>
        </div>
      </div>

      <div className="transfer-actions-row no-print">
        <button
          type="button"
          className="secondary-back-btn"
          onClick={onBack}
        >
          Voltar
        </button>
        <button
          type="button"
          className="checkout-btn"
          onClick={handlePrintClick}
        >
          Imprimir / Salvar PDF
        </button>
      </div>
    </div>
  );
}
