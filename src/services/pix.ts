interface PixPayloadParams {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txId: string;
}

function sanitizeAscii(text: string, maxLength: number): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .\-]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, maxLength);
}

function formatTlv(id: string, value: string): string {
  const byteLength = new TextEncoder().encode(value).length;
  return `${id}${String(byteLength).padStart(2, "0")}${value}`;
}

function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  const bytes = new TextEncoder().encode(payload);

  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildPixPayload({
  pixKey,
  merchantName,
  merchantCity,
  amount,
  txId,
}: PixPayloadParams): string {
  const cleanKey = pixKey.replace(/\D/g, "") || pixKey.trim();
  const safeName = sanitizeAscii(merchantName, 25) || "GIOVANNI VITTORAZZE";
  const safeCity = sanitizeAscii(merchantCity, 15) || "UBERABA";
  const safeTxId = sanitizeAscii(txId, 25) || "PEDIDO";

  const payloadFormatIndicator = formatTlv("00", "01");
  const merchantAccountInfo = formatTlv(
    "26",
    formatTlv("00", "BR.GOV.BCB.PIX") + formatTlv("01", cleanKey)
  );
  const merchantCategoryCode = formatTlv("52", "0000");
  const transactionCurrency = formatTlv("53", "986");
  const transactionAmount =
    amount > 0 ? formatTlv("54", amount.toFixed(2)) : "";
  const countryCode = formatTlv("58", "BR");
  const merchantNameField = formatTlv("59", safeName);
  const merchantCityField = formatTlv("60", safeCity);
  const additionalDataField = formatTlv("62", formatTlv("05", safeTxId));

  const partialPayload =
    payloadFormatIndicator +
    merchantAccountInfo +
    merchantCategoryCode +
    transactionCurrency +
    transactionAmount +
    countryCode +
    merchantNameField +
    merchantCityField +
    additionalDataField +
    "6304";

  const crc = computeCrc16Ccitt(partialPayload);
  return `${partialPayload}${crc}`;
}
