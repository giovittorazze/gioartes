declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const FALLBACK_PAYER_EMAIL = "comprador.teste@gmail.com";

function resolveValidEmail(email?: string): string {
  const cleaned = (email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)
    ? cleaned
    : FALLBACK_PAYER_EMAIL;
}

function normalizeAccessToken(raw?: string): string {
  if (!raw) return "";
  return raw.trim().replace(/^["']+|["']+$/g, "").trim();
}

interface PaymentRequestBody {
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
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const accessToken = normalizeAccessToken(Deno.env.get("MP_ACCESS_TOKEN"));
    if (!accessToken) {
      return new Response(
        JSON.stringify({
          ok: false,
          message: "MP_ACCESS_TOKEN não configurado nas Secrets do Supabase.",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const tokenPreview =
      accessToken.length > 14
        ? `${accessToken.slice(0, 12)}...${accessToken.slice(-4)} (len=${accessToken.length})`
        : `short_token (len=${accessToken.length})`;

    const body = (await req.json()) as PaymentRequestBody;
    const cleanCpf = (body.payer?.cpf || "").replace(/\D/g, "");
    const payerEmail = resolveValidEmail(body.payer?.email);
    const firstName = (body.payer?.firstName || "Cliente").trim() || "Cliente";

    const payload = {
      transaction_amount: Number(Number(body.transactionAmount).toFixed(2)),
      token: body.token,
      description: body.description,
      installments: Number(body.installments),
      payment_method_id: body.paymentMethodId,
      issuer_id: body.issuerId || undefined,
      external_reference: body.orderId,
      payer: {
        email: payerEmail,
        first_name: firstName,
        identification: {
          type: "CPF",
          number: cleanCpf,
        },
      },
    };

    console.log("Enviando pagamento ao MP com token:", tokenPreview);

    const mpResponse = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `${body.orderId}-${Date.now()}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await mpResponse.json();

    if (!mpResponse.ok) {
      console.error("Erro retornado pelo Mercado Pago:", {
        httpStatus: mpResponse.status,
        tokenPreview,
        data,
      });

      return new Response(
        JSON.stringify({
          ok: false,
          message:
            data?.message || "Erro ao processar pagamento no Mercado Pago.",
          details: data,
        }),
        {
          status: mpResponse.status >= 400 && mpResponse.status < 500 ? mpResponse.status : 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        paymentId: String(data.id),
        status: data.status, // "approved" | "in_process" | "rejected"
        statusDetail: data.status_detail,
        installments: data.installments,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Erro interno na Edge Function create-mp-payment:", error);
    return new Response(
      JSON.stringify({
        ok: false,
        message:
          error instanceof Error ? error.message : "Erro interno no servidor.",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
