import { useEffect, useState } from "react";
import {
  createCardToken,
  fetchCardInstallments,
  processCreditCardPayment,
} from "../services/mercadoPago";
import type { InstallmentOption } from "../types/shop";

type CreditCardFormProps = {
  orderId: string;
  totalAmount: number;
  currentUser: {
    email?: string;
    first_name?: string;
    firstName?: string;
    name?: string;
    cpf?: string;
  } | null;
  onSuccess: (
    paymentId: string,
    installments: number,
    installmentValue: number
  ) => Promise<void> | void;
  onBack: () => Promise<void> | void;
};

function getPayerEmail(currentUser: CreditCardFormProps["currentUser"]) {
  const email = (currentUser?.email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : "comprador.teste@gmail.com";
}

function getPayerName(currentUser: CreditCardFormProps["currentUser"]) {
  return (
    currentUser?.first_name ||
    currentUser?.firstName ||
    currentUser?.name ||
    "Cliente"
  ).trim() || "Cliente";
}

function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export default function CreditCardForm({
  orderId,
  totalAmount,
  currentUser,
  onSuccess,
  onBack,
}: CreditCardFormProps) {
  const numericAmount = Number(totalAmount);

  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [cardholderName, setCardholderName] = useState(
    currentUser?.name || currentUser?.first_name || currentUser?.firstName || ""
  );
  const [cpf, setCpf] = useState(
    currentUser?.cpf ? formatCpf(currentUser.cpf) : ""
  );
  const [payerEmail, setPayerEmail] = useState(getPayerEmail(currentUser));

  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [issuerId, setIssuerId] = useState("");
  const [installmentOptions, setInstallmentOptions] = useState<
    InstallmentOption[]
  >([]);
  const [selectedInstallments, setSelectedInstallments] = useState<number>(1);

  const [loadingInstallments, setLoadingInstallments] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setPayerEmail(getPayerEmail(currentUser));
  }, [currentUser]);

  useEffect(() => {
    const cleanDigits = cardNumber.replace(/\D/g, "");
    if (cleanDigits.length < 6) {
      setPaymentMethodId("");
      setIssuerId("");
      setInstallmentOptions([]);
      setSelectedInstallments(1);
      return;
    }

    let cancelled = false;

    async function loadInstallments() {
      try {
        setLoadingInstallments(true);
        const result = await fetchCardInstallments(cardNumber, numericAmount);
        if (cancelled) return;

        setPaymentMethodId(result.paymentMethodId);
        setIssuerId(result.issuerId);
        setInstallmentOptions(result.options);

        if (result.options.length > 0) {
          setSelectedInstallments((prev) =>
            result.options.some((opt) => opt.installments === prev)
              ? prev
              : result.options[0].installments
          );
        } else {
          setSelectedInstallments(1);
        }
      } catch {
        if (!cancelled) {
          setPaymentMethodId("");
          setIssuerId("");
          setInstallmentOptions([]);
          setSelectedInstallments(1);
        }
      } finally {
        if (!cancelled) {
          setLoadingInstallments(false);
        }
      }
    }

    loadInstallments();

    return () => {
      cancelled = true;
    };
  }, [cardNumber, numericAmount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setMessage("Valor do pedido inválido.");
      return;
    }

    const cleanCardNumber = cardNumber.replace(/\D/g, "");
    const cleanExpiry = expiry.replace(/\D/g, "");
    const expirationMonth = cleanExpiry.slice(0, 2);
    const expirationYear = cleanExpiry.slice(2, 4);
    const cleanCvv = securityCode.replace(/\D/g, "");
    const cleanCpf = cpf.replace(/\D/g, "");
    const cleanName = cardholderName.trim() || getPayerName(currentUser);

    if (cleanCardNumber.length < 13) {
      setMessage("Informe um número de cartão válido.");
      return;
    }

    if (expirationMonth.length !== 2 || expirationYear.length < 2) {
      setMessage("Informe a data de vencimento (MM/AA).");
      return;
    }

    if (cleanCvv.length < 3) {
      setMessage("Informe o código de segurança (CVV).");
      return;
    }

    if (!cleanName) {
      setMessage("Informe o nome do titular como aparece no cartão.");
      return;
    }

    if (cleanCpf.length !== 11) {
      setMessage("Informe um CPF válido com 11 dígitos.");
      return;
    }

    try {
      setSubmitting(true);

      const token = await createCardToken({
        cardNumber: cleanCardNumber,
        cardholderName: cleanName,
        expirationMonth,
        expirationYear,
        securityCode: cleanCvv,
        cpf: cleanCpf,
      });

      const response = await processCreditCardPayment({
        orderId,
        token,
        transactionAmount: numericAmount,
        installments: Number(selectedInstallments || 1),
        ...(paymentMethodId ? { paymentMethodId } : {}),
        ...(issuerId ? { issuerId } : {}),
        description: `Pedido ${orderId}`,
        payer: {
          email: payerEmail.trim() || getPayerEmail(currentUser),
          cpf: cleanCpf,
          firstName: cleanName,
        },
      });

      if (!response?.ok || (response as any)?.status !== "approved") {
        throw new Error(
          response?.message || "Pagamento não aprovado pelo Mercado Pago."
        );
      }

      const finalInstallments = Number(
        (response as any).installments || selectedInstallments || 1
      );
      const installmentValue = numericAmount / finalInstallments;

      const paymentId = String((response as any).paymentId || "");

      await onSuccess(
        paymentId,
        finalInstallments,
        installmentValue
      );
    } catch (err: any) {
      console.error("Erro no pagamento com cartão:", err);
      setMessage(err?.message || "Erro ao processar pagamento.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="credit-card-modal" onSubmit={handleSubmit}>
      <div className="pix-summary-box" style={{ marginBottom: 12 }}>
        <div className="pix-summary-row">
          <span>Pedido:</span>
          <strong>{orderId}</strong>
        </div>

        <div className="pix-summary-row pix-summary-total">
          <span>Total a pagar:</span>
          <strong>R$ {numericAmount.toFixed(2)}</strong>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div>
          <label
            htmlFor="mp-card-number"
            style={{ display: "block", fontSize: 13, marginBottom: 4 }}
          >
            Número do cartão
          </label>
          <input
            id="mp-card-number"
            type="text"
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            value={cardNumber}
            onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
            disabled={submitting}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #ccc",
            }}
          />
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1 }}>
            <label
              htmlFor="mp-card-expiry"
              style={{ display: "block", fontSize: 13, marginBottom: 4 }}
            >
              Validade (MM/AA)
            </label>
            <input
              id="mp-card-expiry"
              type="text"
              inputMode="numeric"
              autoComplete="cc-exp"
              placeholder="MM/AA"
              value={expiry}
              onChange={(e) => setExpiry(formatExpiry(e.target.value))}
              disabled={submitting}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid #ccc",
              }}
            />
          </div>

          <div style={{ flex: 1 }}>
            <label
              htmlFor="mp-card-cvv"
              style={{ display: "block", fontSize: 13, marginBottom: 4 }}
            >
              Código de segurança
            </label>
            <input
              id="mp-card-cvv"
              type="text"
              inputMode="numeric"
              autoComplete="cc-csc"
              placeholder="CVV"
              maxLength={4}
              value={securityCode}
              onChange={(e) =>
                setSecurityCode(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              disabled={submitting}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid #ccc",
              }}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="mp-card-holder"
            style={{ display: "block", fontSize: 13, marginBottom: 4 }}
          >
            Nome do titular como aparece no cartão
          </label>
          <input
            id="mp-card-holder"
            type="text"
            autoComplete="cc-name"
            placeholder="APRO"
            value={cardholderName}
            onChange={(e) => setCardholderName(e.target.value)}
            disabled={submitting}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #ccc",
            }}
          />
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1 }}>
            <label
              htmlFor="mp-card-cpf"
              style={{ display: "block", fontSize: 13, marginBottom: 4 }}
            >
              CPF do titular
            </label>
            <input
              id="mp-card-cpf"
              type="text"
              inputMode="numeric"
              placeholder="000.000.000-00"
              value={cpf}
              onChange={(e) => setCpf(formatCpf(e.target.value))}
              disabled={submitting}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid #ccc",
              }}
            />
          </div>

          <div style={{ flex: 1 }}>
            <label
              htmlFor="mp-card-installments"
              style={{ display: "block", fontSize: 13, marginBottom: 4 }}
            >
              Parcelamento
            </label>
            <select
              id="mp-card-installments"
              value={selectedInstallments}
              onChange={(e) => setSelectedInstallments(Number(e.target.value))}
              disabled={submitting || loadingInstallments}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid #ccc",
                background: "#fff",
              }}
            >
              {installmentOptions.length > 0 ? (
                installmentOptions.map((opt) => (
                  <option key={opt.installments} value={opt.installments}>
                    {opt.recommendedMessage ||
                      `${opt.installments}x de R$ ${Number(
                        opt.installmentValue
                      ).toFixed(2)}`}
                  </option>
                ))
              ) : (
                <option value={1}>1x à vista</option>
              )}
            </select>
          </div>
        </div>
      </div>

      {submitting && (
        <div
          style={{
            background: "#eef6ff",
            color: "#175cd3",
            padding: 10,
            borderRadius: 8,
            marginTop: 12,
            fontSize: 13,
          }}
        >
          Processando pagamento...
        </div>
      )}

      {!!message && (
        <div
          style={{
            background: "#fff6df",
            color: "#8a5a00",
            padding: 10,
            borderRadius: 8,
            marginTop: 12,
            fontSize: 13,
          }}
        >
          {message}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button
          type="button"
          onClick={() => onBack()}
          disabled={submitting}
          style={{
            flex: 1,
            padding: "12px 16px",
            borderRadius: 8,
            border: "1px solid #ccc",
            background: "#fff",
            cursor: "pointer",
          }}
        >
          Voltar
        </button>

        <button
          type="submit"
          disabled={submitting}
          style={{
            flex: 2,
            padding: "12px 16px",
            borderRadius: 8,
            border: "none",
            background: "#009ee3",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {submitting ? "A processar..." : "Pagar"}
        </button>
      </div>
    </form>
  );
}
