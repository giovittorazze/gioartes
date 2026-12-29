import { useEffect, useState } from "react";
import {
  DEFAULT_SHIPPING_SPEC,
  resolveArtShippingSpec,
} from "../services/correiosShipping";
import type { ArtItem, ArtShippingSpec, ShippingPackageFormat } from "../types/shop";

interface AdminShippingSpecsModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  arts: ArtItem[];
  onClose: () => void;
  onSaveArtSpec: (
    artId: number,
    spec: ArtShippingSpec
  ) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
}

export function AdminShippingSpecsModal({
  isOpen,
  isAdmin,
  arts,
  onClose,
  onSaveArtSpec,
}: AdminShippingSpecsModalProps) {
  const [selectedArtId, setSelectedArtId] = useState<number>(
    arts[0]?.id ?? 1
  );
  const [weightKg, setWeightKg] = useState<string>(
    String(DEFAULT_SHIPPING_SPEC.weightKg)
  );
  const [widthCm, setWidthCm] = useState<string>(
    String(DEFAULT_SHIPPING_SPEC.widthCm)
  );
  const [heightCm, setHeightCm] = useState<string>(
    String(DEFAULT_SHIPPING_SPEC.heightCm)
  );
  const [lengthCm, setLengthCm] = useState<string>(
    String(DEFAULT_SHIPPING_SPEC.lengthCm)
  );
  const [format, setFormat] = useState<ShippingPackageFormat>("box");
  const [declaredValue, setDeclaredValue] = useState<boolean>(true);
  const [isFragile, setIsFragile] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || arts.length === 0) return;
    const currentId = arts.some((a) => a.id === selectedArtId)
      ? selectedArtId
      : arts[0].id;
    setSelectedArtId(currentId);
  }, [isOpen, arts]);

  useEffect(() => {
    const art = arts.find((a) => a.id === selectedArtId);
    if (!art) return;
    const spec = resolveArtShippingSpec(art.shippingSpec);
    setWeightKg(String(spec.weightKg));
    setWidthCm(String(spec.widthCm));
    setHeightCm(String(spec.heightCm));
    setLengthCm(String(spec.lengthCm));
    setFormat(spec.format ?? "box");
    setDeclaredValue(Boolean(spec.declaredValue));
    setIsFragile(Boolean(spec.isFragile));
    setFeedback(null);
  }, [selectedArtId, arts, isOpen]);

  if (!isOpen || !isAdmin) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedWeight = Number(String(weightKg).replace(",", "."));
    const parsedWidth = Number(String(widthCm).replace(",", "."));
    const parsedHeight = Number(String(heightCm).replace(",", "."));
    const parsedLength = Number(String(lengthCm).replace(",", "."));

    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      setFeedback({ type: "err", text: "Informe um peso válido em kg (maior que 0)." });
      return;
    }
    if (!Number.isFinite(parsedWidth) || parsedWidth < 11) {
      setFeedback({ type: "err", text: "A largura mínima para envios dos Correios é 11 cm." });
      return;
    }
    if (!Number.isFinite(parsedHeight) || parsedHeight < 2) {
      setFeedback({ type: "err", text: "A altura mínima para envios dos Correios é 2 cm." });
      return;
    }
    if (!Number.isFinite(parsedLength) || parsedLength < 16) {
      setFeedback({ type: "err", text: "O comprimento mínimo para envios dos Correios é 16 cm." });
      return;
    }

    setSaving(true);
    try {
      const res = await onSaveArtSpec(selectedArtId, {
        weightKg: Number(parsedWeight.toFixed(3)),
        widthCm: Math.round(parsedWidth),
        heightCm: Math.round(parsedHeight),
        lengthCm: Math.round(parsedLength),
        format,
        declaredValue,
        isFragile,
      });

      if (res.ok) {
        setFeedback({
          type: "ok",
          text: "Medidas e peso salvos no banco para esta obra!",
        });
      } else {
        setFeedback({
          type: "err",
          text: res.message || "Não foi possível salvar os dados de envio.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Configurar medidas e peso das obras para os Correios"
      onClick={onClose}
    >
      <div
        className="shop-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <h2>Medidas dos Correios por Obra</h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="shipping-step-box">
          <label className="cart-section-label" htmlFor="admin-art-select">
            Selecione a obra
          </label>
          <select
            id="admin-art-select"
            value={selectedArtId}
            onChange={(e) => setSelectedArtId(Number(e.target.value))}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              fontSize: "0.9rem",
            }}
          >
            {arts.map((art) => (
              <option key={art.id} value={art.id}>
                #{art.id} — {art.title} ({art.measures})
              </option>
            ))}
          </select>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "12px",
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span className="cart-section-label">Peso (kg) *</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span className="cart-section-label">Formato da embalagem</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ShippingPackageFormat)}
              >
                <option value="box">Caixa / Pacote</option>
                <option value="roll">Rolo / Cilindro</option>
                <option value="envelope">Envelope</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span className="cart-section-label">Largura (cm) *</span>
              <input
                type="number"
                min="11"
                step="1"
                value={widthCm}
                onChange={(e) => setWidthCm(e.target.value)}
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span className="cart-section-label">Altura (cm) *</span>
              <input
                type="number"
                min="2"
                step="1"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                required
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <span className="cart-section-label">Comprimento (cm) *</span>
              <input
                type="number"
                min="16"
                step="1"
                value={lengthCm}
                onChange={(e) => setLengthCm(e.target.value)}
                required
              />
            </label>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <input
                type="checkbox"
                checked={declaredValue}
                onChange={(e) => setDeclaredValue(e.target.checked)}
              />
              <span>Considerar valor declarado / seguro no envio</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <input
                type="checkbox"
                checked={isFragile}
                onChange={(e) => setIsFragile(e.target.checked)}
              />
              <span>Obra frágil (ex.: vidro, mandala, móbile)</span>
            </label>
          </div>

          {feedback && (
            <p
              style={{
                margin: 0,
                fontSize: "0.85rem",
                fontWeight: 600,
                color: feedback.type === "ok" ? "#15803d" : "#b91c1c",
              }}
            >
              {feedback.text}
            </p>
          )}

          <div className="shipping-actions-row">
            <button
              type="button"
              className="secondary-back-btn"
              onClick={onClose}
            >
              Fechar
            </button>
            <button
              type="submit"
              className="checkout-btn"
              disabled={saving}
            >
              {saving ? "Salvando..." : "Salvar medidas da obra"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
