import { useEffect, useState, type FormEvent } from "react";
import {
  createCardToken,
  fetchCardInstallments,
  processCreditCardPayment,
} from "../services/mercadoPago";
import type { InstallmentOption, UserAccount } from "../types/shop";

interface CreditCardPaymentResponse {
  ok?: boolean;
  paymentId?: string;
  status?: "approved" | "in_process" | "rejected" | string;
  statusDetail?: string;
  message?: string;
}

interface CreditCardFormProps {
  orderId: string;
  totalAmount: number;
  currentUser: UserAccount;
  onSuccess: (
    paymentId: string,
    installments: number,
    installmentValue: number
  ) => void | Promise<void>;
  onBack: () => void | Promise<void>;
}

const FALLBACK_PAYER_EMAIL = "comprador.teste@gmail.com";

function resolveValidEmail(email?: string): string {
  const cleaned = (email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)
    ? cleaned
    : FALLBACK_PAYER_EMAIL;
}

function extractErrorMessage(err: unknown): string {
  console.error("ERRO DETALHADO MP:", err);

  if (Array.isArray(err)) {
    const msgs = err
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const obj = item as {
            description?: string;
            message?: string;
            code?: string;
          };
          return (
            obj.description || obj.message || obj.code || JSON.stringify(obj)
          );
        }
        return String(item);
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(" | ");
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  if (typeof err === "object" && err !== null) {
    const maybeObj = err as {
      message?: string;
      description?: string;
      cause?: Array<{ description?: string; message?: string }>;
    };
    if (Array.isArray(maybeObj.cause) && maybeObj.cause.length > 0) {
      const details = maybeObj.cause
        .map((c) => c.description || c.message)
        .filter(Boolean)
        .join(" | ");
      if (details) return details;
    }
    if (maybeObj.description) return maybeObj.description;
    if (maybeObj.message) return maybeObj.message;
    try {
      return JSON.stringify(err);
    } catch {
      return "Erro ao processar o cartão.";
    }
  }

  return "Erro ao processar o cartão.";
}

export function CreditCardForm({
  orderId,
  totalAmount,
  currentUser,
  onSuccess,
  onBack,
}: CreditCardFormProps) {
  const [cardNumber, setCardNumber] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [expiration, setExpiration] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [cpf, setCpf] = useState(currentUser.cpf ?? "");
  const [installments, setInstallments] = useState(1);

  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [issuerId, setIssuerId] = useState("");
  const [options, setOptions] = useState<InstallmentOption[]>([]);
  const [loadingInstallments, setLoadingInstallments] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const digits = cardNumber.replace(/\D/g, "");
    if (digits.length < 6) {
      setPaymentMethodId("");
      setIssuerId("");
      setOptions([]);
      setLoadingInstallments(false);
      return;
    }

    setError(null);
    setLoadingInstallments(true);

    const timer = setTimeout(async () => {
      try {
        const result = await fetchCardInstallments(digits, totalAmount);
        setPaymentMethodId(result.paymentMethodId);
        setIssuerId(result.issuerId);
        setOptions(result.options);
        if (result.options.length > 0) {
          setInstallments(result.options[0].installments);
        } else {
          setInstallments(1);
        }
        if (!result.paymentMethodId) {
          setError(
            "Bandeira não identificada para este número de cartão. Verifique a chave pública do Mercado Pago ou teste outro cartão."
          );
        }
      } catch (err) {
        setPaymentMethodId("");
        setIssuerId("");
        setOptions([]);
        setError(extractErrorMessage(err));
      } finally {
        setLoadingInstallments(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [cardNumber, totalAmount]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const [expMonth = "", expYear = ""] = expiration.split("/");
    if (!expMonth || !expYear) {
      setError("Informe a validade no formato MM/AA.");
      return;
    }

    if (!paymentMethodId) {
      setError("Não foi possível identificar a bandeira do cartão.");
      return;
    }

    try {
      setLoading(true);
      const token = await createCardToken({
        cardNumber,
        cardholderName,
        expirationMonth: expMonth.trim(),
        expirationYear: expYear.trim(),
        securityCode,
        cpf,
      });

      const response = (await processCreditCardPayment({
        orderId,
        token,
        transactionAmount: totalAmount,
        installments,
        paymentMethodId,
        issuerId,
        description: `Pedido ${orderId} - GioArtes`,
        payer: {
          email: resolveValidEmail(currentUser.email),
          cpf,
          firstName: currentUser.fullName.split(" ")[0],
        },
      })) as CreditCardPaymentResponse;

      if (!response?.ok) {
        setError(response?.message || "Pagamento recusado.");
        return;
      }

      if (response.status === "approved") {
        const selected = options.find((o) => o.installments === installments);
        await onSuccess(
          response.paymentId || "",
          installments,
          selected?.installmentValue ?? totalAmount / installments
        );
      } else {
        setError(
          `Pagamento com status: ${response.status ?? "desconhecido"} (${response.statusDetail || "verifique os dados"}).`
        );
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="account-form">
      {error && (
        <div className="form-feedback form-feedback-error" role="alert">
          {error}
        </div>
      )}

      <label className="form-field">
        <span>Número do cartão *</span>
        <input
          type="text"
          required
          inputMode="numeric"
          placeholder="0000 0000 0000 0000"
          value={cardNumber}
          onChange={(e) => setCardNumber(e.target.value)}
        />
      </label>

      <label className="form-field">
        <span>Nome impresso no cartão *</span>
        <input
          type="text"
          required
          placeholder="Ex.: APRO"
          value={cardholderName}
          onChange={(e) => setCardholderName(e.target.value.toUpperCase())}
        />
      </label>

      <div className="form-row-2">
        <label className="form-field">
          <span>Validade (MM/AA) *</span>
          <input
            type="text"
            required
            placeholder="11/30"
            maxLength={5}
            value={expiration}
            onChange={(e) => setExpiration(e.target.value)}
          />
        </label>

        <label className="form-field">
          <span>CVV *</span>
          <input
            type="text"
            required
            inputMode="numeric"
            maxLength={4}
            placeholder="123"
            value={securityCode}
            onChange={(e) => setSecurityCode(e.target.value)}
          />
        </label>
      </div>

      <label className="form-field">
        <span>CPF do titular *</span>
        <input
          type="text"
          required
          placeholder="12345678909"
          value={cpf}
          onChange={(e) => setCpf(e.target.value)}
        />
      </label>

      {loadingInstallments && (
        <span style={{ fontSize: "0.85rem" }}>
          Consultando parcelas e bandeira...
        </span>
      )}

      {options.length > 0 && (
        <label className="form-field">
          <span>Parcelamento *</span>
          <select
            value={installments}
            onChange={(e) => setInstallments(Number(e.target.value))}
            style={{
              padding: "8px 10px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle)",
              fontSize: "0.88rem",
            }}
          >
            {options.map((opt) => (
              <option key={opt.installments} value={opt.installments}>
                {opt.recommendedMessage}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="shipping-actions-row">
        <button
          type="button"
          className="secondary-back-btn"
          onClick={onBack}
          disabled={loading}
        >
          Voltar
        </button>
        <button
          type="submit"
          className="primary-submit-btn"
          disabled={loading || loadingInstallments}
        >
          {loading ? "Processando..." : "Pagar com cartão"}
        </button>
      </div>
    </form>
  );
}
