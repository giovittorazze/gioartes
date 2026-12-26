import { loadMercadoPago } from "@mercadopago/sdk-js";
import type { InstallmentOption } from "../types/shop";
import { supabase } from "./supabaseClient";

let mpInstancePromise: Promise<any> | null = null;

function getCleanPublicKey(): string {
  const raw = import.meta.env.VITE_MP_PUBLIC_KEY;
  return typeof raw === "string" ? raw.trim().replace(/^["']+|["']+\$/g, "") : "";
}

function extractMpError(error: any): string {
  if (!error) return "Erro desconhecido do Mercado Pago.";
  if (typeof error === "string") return error;
  if (error?.message) return error.message;
  if (error?.error) return error.error;

  try {
    return JSON.stringify(error);
  } catch {
    return "Erro desconhecido do Mercado Pago.";
  }
}

export function formatRejectionMessage(
  status?: string,
  statusDetail?: string,
  fallbackMessage?: string
): string {
  if (status === "in_process") {
    return "Pagamento em análise pelo Mercado Pago. Aguarde a confirmação antes de concluir o pedido.";
  }

  const messagesByDetail: Record<string, string> = {
    cc_rejected_high_risk:
      "Pagamento recusado pelos controlos de segurança do Mercado Pago. Tente outro cartão ou outro meio de pagamento.",
    cc_rejected_bad_filled_card_number:
      "Número do cartão inválido. Confira os dígitos e tente novamente.",
    cc_rejected_bad_filled_date:
      "Data de validade inválida. Confira o mês e o ano e tente novamente.",
    cc_rejected_bad_filled_security_code:
      "Código de segurança (CVV) inválido. Confira o código e tente novamente.",
    cc_rejected_bad_filled_other:
      "Alguns dados do cartão estão incorretos. Revise as informações e tente novamente.",
    cc_rejected_insufficient_amount:
      "Saldo ou limite insuficiente no cartão. Tente outro cartão ou outra forma de pagamento.",
    cc_rejected_call_for_authorize:
      "O emissor do cartão exige autorização prévia. Contacte o banco ou use outro cartão.",
    cc_rejected_card_disabled:
      "Este cartão está inativo ou bloqueado. Contacte o banco ou utilize outro cartão.",
    cc_rejected_duplicated_payment:
      "Já existe uma tentativa recente para este pedido. Aguarde alguns instantes ou verifique os seus pedidos.",
    cc_rejected_max_attempts:
      "Limite de tentativas atingido para este cartão. Tente novamente mais tarde ou use outro cartão.",
    cc_rejected_other_reason:
      "O cartão não foi autorizado pelo emissor ou pelo Mercado Pago. Tente outro cartão.",
  };

  if (statusDetail && messagesByDetail[statusDetail]) {
    return messagesByDetail[statusDetail];
  }

  if (fallbackMessage && fallbackMessage.trim()) {
    return statusDetail
      ? `${fallbackMessage.trim()} (${statusDetail})`
      : fallbackMessage.trim();
  }

  return statusDetail
    ? `Pagamento não aprovado pelo Mercado Pago (${statusDetail}).`
    : "Pagamento não aprovado pelo Mercado Pago.";
}

export async function getMercadoPagoInstance() {
  const publicKey = getCleanPublicKey();

  if (!publicKey) {
    throw new Error("Defina VITE_MP_PUBLIC_KEY no arquivo .env");
  }

  if (!mpInstancePromise) {
    mpInstancePromise = (async () => {
      try {
        await loadMercadoPago();

        const MercadoPagoCtor = (window as any).MercadoPago;
        if (!MercadoPagoCtor) {
          throw new Error("SDK do Mercado Pago não foi carregado.");
        }

        return new MercadoPagoCtor(publicKey, {
          locale: "pt-BR",
        });
      } catch (err) {
        mpInstancePromise = null;
        throw err;
      }
    })();
  }

  return mpInstancePromise;
}

export async function fetchCardInstallments(
  cardNumber: string,
  amount: number
): Promise<{
  paymentMethodId: string;
  issuerId: string;
  options: InstallmentOption[];
}> {
  const cleanDigits = cardNumber.replace(/\D/g, "");

  if (cleanDigits.length < 6) {
    return { paymentMethodId: "", issuerId: "", options: [] };
  }

  const bin = cleanDigits.slice(0, 6);
  const mp = await getMercadoPagoInstance();

  try {
    const response = await mp.getInstallments({
      amount: String(
        Number.isFinite(amount) && amount > 0 ? amount.toFixed(2) : "1.00"
      ),
      bin,
    });

    if (!Array.isArray(response) || response.length === 0) {
      return { paymentMethodId: "", issuerId: "", options: [] };
    }

    const first = response[0];

    const options: InstallmentOption[] = (first.payer_costs ?? []).map(
      (cost: any) => ({
        installments: cost.installments,
        installmentValue: cost.installment_amount,
        totalValue: cost.total_amount,
        recommendedMessage: cost.recommended_message,
      })
    );

    return {
      paymentMethodId: first.payment_method_id || "",
      issuerId: first.issuer?.id ? String(first.issuer.id) : "",
      options,
    };
  } catch (error) {
    console.error("Erro ao consultar parcelas:", error);
    throw new Error(`Erro ao buscar parcelas: ${extractMpError(error)}`);
  }
}

export async function createCardToken(params: {
  cardNumber: string;
  cardholderName: string;
  expirationMonth: string;
  expirationYear: string;
  securityCode: string;
  cpf: string;
}): Promise<string> {
  const mp = await getMercadoPagoInstance();

  const cleanCardNumber = params.cardNumber.replace(/\D/g, "");
  const cleanSecurityCode = params.securityCode.replace(/\D/g, "");
  const cleanCpf = params.cpf.replace(/\D/g, "");
  const cardholderName = params.cardholderName.trim();

  const expirationMonth = params.expirationMonth
    .replace(/\D/g, "")
    .padStart(2, "0");
  const rawYear = params.expirationYear.replace(/\D/g, "");
  const expirationYear = rawYear.length === 2 ? `20${rawYear}` : rawYear;

  try {
    const tokenResponse = await mp.createCardToken({
      cardNumber: cleanCardNumber,
      cardholderName,
      cardExpirationMonth: expirationMonth,
      cardExpirationYear: expirationYear,
      securityCode: cleanSecurityCode,
      identificationType: "CPF",
      identificationNumber: cleanCpf,
    });

    if (!tokenResponse?.id) {
      throw new Error("Não foi possível gerar o token do cartão.");
    }

    return tokenResponse.id;
  } catch (error) {
    console.error("Erro ao gerar token do cartão:", error);
    throw new Error(`Erro ao tokenizar cartão: ${extractMpError(error)}`);
  }
}

export async function processCreditCardPayment(payload: {
  orderId: string;
  token: string;
  transactionAmount: number;
  installments: number;
  paymentMethodId?: string;
  issuerId?: string;
  description: string;
  payer: {
    email: string;
    cpf: string;
    firstName?: string;
  };
}) {
  const cleanPaymentMethodId = (payload.paymentMethodId || "").trim();

  const { data, error } = await supabase.functions.invoke("create-mp-payment", {
    body: {
      ...payload,
      ...(cleanPaymentMethodId ? { paymentMethodId: cleanPaymentMethodId } : {}),
    },
  });

  if (error) {
    console.error("Erro ao chamar create-mp-payment:", error);
    return {
      ok: false,
      status: "error",
      message: error.message || "Falha ao chamar o servidor.",
    };
  }

  const mpResult = data as {
    ok?: boolean;
    paymentId?: string;
    status?: "approved" | "in_process" | "rejected" | string;
    statusDetail?: string;
    status_detail?: string;
    message?: string;
  };

  const resolvedStatus = mpResult?.status;
  const resolvedDetail = mpResult?.statusDetail || mpResult?.status_detail;

  if (!mpResult?.ok || resolvedStatus !== "approved") {
    return {
      ok: false,
      paymentId: mpResult?.paymentId,
      status: resolvedStatus,
      statusDetail: resolvedDetail,
      message: formatRejectionMessage(
        resolvedStatus,
        resolvedDetail,
        mpResult?.message
      ),
    };
  }

  return {
    ...mpResult,
    status: "approved",
    statusDetail: resolvedDetail,
    ok: true,
  };
}
