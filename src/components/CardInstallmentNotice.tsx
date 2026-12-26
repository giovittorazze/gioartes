interface CardInstallmentNoticeProps {
  compact?: boolean;
}

export function CardInstallmentNotice({
  compact = false,
}: CardInstallmentNoticeProps) {
  return (
    <div
      className={`mp-installment-banner ${compact ? "mp-installment-compact" : ""}`}
      role="note"
      aria-label="Parcelamento no cartão via Mercado Pago"
    >
      <span className="mp-installment-icon" aria-hidden="true">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      </span>
      <div className="mp-installment-copy">
        <strong>Parcele no Cartão de crédito via Mercado Pago</strong>
        <span>
          Parcele suas obras em quantas vezes quiser pelo
          Mercado Pago no checkout.
        </span>
      </div>
    </div>
  );
}
