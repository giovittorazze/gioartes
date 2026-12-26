import { loadMercadoPago } from "@mercadopago/sdk-js";
import type { InstallmentOption } from "../types/shop";
import { supabase } from "./supabaseClient";

let mpInstancePromise: Promise<any> | null = null;

function getCleanPublicKey(): string {
  const raw = import.meta.env.VITE_MP_PUBLIC_KEY;
  return typeof raw === "string" ? raw.trim().replace(/^["']+|["']+$/g, "") : "";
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
      message: error.message || "Falha ao chamar o servidor.",
    };
  }

  const mpResult = data as {
    ok?: boolean;
    paymentId?: string;
    status?: "approved" | "in_process" | "rejected" | string;
    statusDetail?: string;
    message?: string;
  };

  if (!mpResult?.ok || mpResult.status !== "approved") {
    const detail = mpResult?.statusDetail ? ` (${mpResult.statusDetail})` : "";
    return {
      ok: false,
      paymentId: mpResult?.paymentId,
      status: mpResult?.status,
      statusDetail: mpResult?.statusDetail,
      message:
        mpResult?.message ||
        (mpResult?.status === "in_process"
          ? `Pagamento em análise${detail}.`
          : `Pagamento não aprovado pelo Mercado Pago${detail}.`),
    };
  }

  return {
    ...mpResult,
    ok: true,
  };
}
