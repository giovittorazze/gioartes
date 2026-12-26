import { loadMercadoPago } from "@mercadopago/sdk-js";
import type { InstallmentOption } from "../types/shop";
import { supabase } from "./supabaseClient";

const PUBLIC_KEY = import.meta.env.VITE_MP_PUBLIC_KEY as string;

let mpInstancePromise: Promise<any> | null = null;

export async function getMercadoPagoInstance() {
  if (!PUBLIC_KEY) {
    throw new Error("Defina VITE_MP_PUBLIC_KEY no arquivo .env");
  }
  if (!mpInstancePromise) {
    mpInstancePromise = (async () => {
      await loadMercadoPago();
      return new (window as any).MercadoPago(PUBLIC_KEY, {
        locale: "pt-BR",
      });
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
  const response = await mp.getInstallments({
    amount: String(amount.toFixed(2)),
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
    paymentMethodId: first.payment_method_id,
    issuerId: first.issuer?.id ? String(first.issuer.id) : "",
    options,
  };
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
  const tokenResponse = await mp.createCardToken({
    cardNumber: params.cardNumber.replace(/\D/g, ""),
    cardholderName: params.cardholderName.trim(),
    cardExpirationMonth: params.expirationMonth.padStart(2, "0"),
    cardExpirationYear:
      params.expirationYear.length === 2
        ? `20${params.expirationYear}`
        : params.expirationYear,
    securityCode: params.securityCode.replace(/\D/g, ""),
    identificationType: "CPF",
    identificationNumber: params.cpf.replace(/\D/g, ""),
  });

  if (!tokenResponse?.id) {
    throw new Error("Não foi possível validar os dados do cartão.");
  }

  return tokenResponse.id;
}

export async function processCreditCardPayment(payload: {
  orderId: string;
  token: string;
  transactionAmount: number;
  installments: number;
  paymentMethodId: string;
  issuerId?: string;
  description: string;
  payer: {
    email: string;
    cpf: string;
    firstName?: string;
  };
}) {
  const { data, error } = await supabase.functions.invoke("create-mp-payment", {
    body: payload,
  });

  if (error) {
    return { ok: false, message: error.message || "Falha ao chamar o servidor." };
  }

  return data as {
    ok: boolean;
    paymentId?: string;
    status?: "approved" | "in_process" | "rejected";
    statusDetail?: string;
    message?: string;
  };
}
