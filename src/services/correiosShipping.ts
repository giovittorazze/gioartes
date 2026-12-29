import type {
  ArtShippingSpec,
  CartItem,
  ShippingQuoteOption,
} from "../types/shop";

export interface ShippingQuoteOption {
  id: string;
  serviceName: string;
  price: number;
  deliveryDays: number;
  isEstimated?: boolean;
}

export const DEFAULT_SHIPPING_SPEC: ArtShippingSpec = {
  weightKg: 1.0,
  widthCm: 35,
  heightCm: 10,
  lengthCm: 45,
  format: "box",
  declaredValue: true,
  isFragile: true,
};

export function normalizeCep(cep?: string | null): string {
  return String(cep || "").replace(/\D/g, "").slice(0, 8);
}

export function formatCep(cep?: string | null): string {
  const digits = normalizeCep(cep);
  if (digits.length !== 8) return String(cep || "");
  return digits.replace(/(\d{5})(\d{3})/, "$1-$2");
}

export function isUberabaCep(cep?: string | null): boolean {
  const digits = normalizeCep(cep);
  if (digits.length !== 8) return false;
  const num = Number(digits);
  return num >= 38000000 && num <= 38109999;
}

export function resolveArtShippingSpec(
  spec?: Partial<ArtShippingSpec> | null
): ArtShippingSpec {
  const weightKg = Number(spec?.weightKg);
  const widthCm = Number(spec?.widthCm);
  const heightCm = Number(spec?.heightCm);
  const lengthCm = Number(spec?.lengthCm);

  return {
    weightKg: Number.isFinite(weightKg) && weightKg > 0 ? weightKg : DEFAULT_SHIPPING_SPEC.weightKg,
    widthCm: Number.isFinite(widthCm) && widthCm > 0 ? widthCm : DEFAULT_SHIPPING_SPEC.widthCm,
    heightCm: Number.isFinite(heightCm) && heightCm > 0 ? heightCm : DEFAULT_SHIPPING_SPEC.heightCm,
    lengthCm: Number.isFinite(lengthCm) && lengthCm > 0 ? lengthCm : DEFAULT_SHIPPING_SPEC.lengthCm,
    format: spec?.format ?? DEFAULT_SHIPPING_SPEC.format,
    declaredValue: spec?.declaredValue ?? DEFAULT_SHIPPING_SPEC.declaredValue,
    isFragile: spec?.isFragile ?? DEFAULT_SHIPPING_SPEC.isFragile,
  };
}

export interface ConsolidatedPackage {
  totalWeightKg: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  totalDeclaredValue: number;
}

export function consolidateCartPackage(items: CartItem[]): ConsolidatedPackage {
  let totalWeightKg = 0;
  let maxWidthCm = 0;
  let stackedHeightCm = 0;
  let maxLengthCm = 0;
  let totalDeclaredValue = 0;

  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity || 1));
    const spec = resolveArtShippingSpec(item.shippingSpec);

    totalWeightKg += spec.weightKg * qty;
    maxWidthCm = Math.max(maxWidthCm, spec.widthCm);
    stackedHeightCm += spec.heightCm * qty;
    maxLengthCm = Math.max(maxLengthCm, spec.lengthCm);
    totalDeclaredValue += Number(item.priceValue || 0) * qty;
  }

  const widthCm = Math.max(11, Math.round(maxWidthCm || DEFAULT_SHIPPING_SPEC.widthCm));
  const heightCm = Math.max(2, Math.round(stackedHeightCm || DEFAULT_SHIPPING_SPEC.heightCm));
  const lengthCm = Math.max(16, Math.round(maxLengthCm || DEFAULT_SHIPPING_SPEC.lengthCm));
  const roundedWeight = Number(Math.max(0.1, totalWeightKg).toFixed(3));
  const volumetricWeightKg = Number(((widthCm * heightCm * lengthCm) / 6000).toFixed(3));
  const chargeableWeightKg = Math.max(roundedWeight, volumetricWeightKg);

  return {
    totalWeightKg: roundedWeight,
    widthCm,
    heightCm,
    lengthCm,
    volumetricWeightKg,
    chargeableWeightKg,
    totalDeclaredValue,
  };
}

function estimateRegionFactorByCep(cleanCep: string): {
  factor: number;
  pacDays: number;
  sedexDays: number;
} {
  const firstDigit = Number(cleanCep[0] || "3");
  const prefix2 = Number(cleanCep.slice(0, 2) || "38");

  // Mesmo estado (MG: 30 a 39)
  if (prefix2 >= 30 && prefix2 <= 39) {
    return { factor: 1.0, pacDays: 4, sedexDays: 2 };
  }
  // Sudeste / Centro-Oeste / Sul
  if (firstDigit === 0 || firstDigit === 1 || firstDigit === 2 || firstDigit === 7 || firstDigit === 8 || firstDigit === 9) {
    return { factor: 1.28, pacDays: 7, sedexDays: 3 };
  }
  // Nordeste / Norte
  return { factor: 1.62, pacDays: 11, sedexDays: 5 };
}

export async function calculateCorreiosShipping(params: {
  destinationCep: string;
  items: CartItem[];
}): Promise<ShippingQuoteOption[]> {
  const cleanCep = normalizeCep(params.destinationCep);
  if (cleanCep.length !== 8) {
    throw new Error("Informe um CEP válido com 8 dígitos.");
  }

  if (isUberabaCep(cleanCep)) {
    return [
      {
        id: "uberaba-free",
        serviceName: "Frete Grátis Uberaba",
        price: 0,
        deliveryDays: 1,
        isEstimated: false,
      },
    ];
  }

  const pkg = consolidateCartPackage(params.items);
  const originCep = normalizeCep(import.meta.env.VITE_CORREIOS_ORIGIN_CEP) || "38010000";
  const quoteEndpoint = String(import.meta.env.VITE_CORREIOS_QUOTE_URL || "").trim();

  if (quoteEndpoint) {
    const response = await fetch(quoteEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        originCep,
        destinationCep: cleanCep,
        package: pkg,
        items: params.items.map((item) => ({
          artId: item.artId,
          title: item.title,
          quantity: item.quantity,
          priceValue: item.priceValue,
          shippingSpec: resolveArtShippingSpec(item.shippingSpec),
        })),
      }),
    });

    if (!response.ok) {
      throw new Error("Não foi possível consultar a cotação dos Correios.");
    }

    const data = await response.json();
    if (Array.isArray(data?.options) && data.options.length > 0) {
      return data.options as ShippingQuoteOption[];
    }
  }

  // Fallback local baseado no peso/dimensões da embalagem caso não haja endpoint externo configurado
  const region = estimateRegionFactorByCep(cleanCep);
  const extraKg = Math.max(0, pkg.chargeableWeightKg - 0.5);
  const dimFactor = 1 + Math.max(0, (pkg.widthCm + pkg.heightCm + pkg.lengthCm - 60) / 220);

  const pacPrice = Number(
    ((22 + extraKg * 11.5) * region.factor * dimFactor).toFixed(2)
  );
  const sedexPrice = Number(
    ((36 + extraKg * 17.0) * region.factor * dimFactor).toFixed(2)
  );

  return [
    {
      id: "correios-pac",
      serviceName: "Correios PAC",
      price: pacPrice,
      deliveryDays: region.pacDays,
      isEstimated: true,
    },
    {
      id: "correios-sedex",
      serviceName: "Correios SEDEX",
      price: sedexPrice,
      deliveryDays: region.sedexDays,
      isEstimated: true,
    },
  ];
}
