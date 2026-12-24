import { useState } from "react";

interface ArtistFloatingCardProps {
  avatarUrl: string;
  name?: string;
  bio: string;
  craftNote?: string;
  shippingLabel?: string;
  shippingText?: string;
}

export function ArtistFloatingCard({
  avatarUrl,
  name = "Giovanni Vittorazze",
  bio,
  craftNote = "Cada obra é feita à mão, podendo apresentar sutis variações únicas de traço, cor e acabamento.",
  shippingLabel = "Entrega e envio",
  shippingText = "Envio para todo o Brasil e retirada local",
}: ArtistFloatingCardProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="floating-artist-btn"
        onClick={() => setIsOpen(true)}
        aria-label={`Abrir apresentação de ${name}`}
        title={`Sobre ${name}`}
      >
        <img
          src={avatarUrl}
          alt={name}
          className="floating-artist-avatar"
        />
      </button>

      {isOpen && (
        <div
          className="shop-modal-backdrop"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Apresentação do artista"
        >
          <div
            className="shop-modal-card floating-artist-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-modal-header">
              <h2>Apresentação</h2>
              <button
                type="button"
                className="shop-modal-close"
                onClick={() => setIsOpen(false)}
                aria-label="Fechar apresentação"
              >
                ✕
              </button>
            </div>

            <div className="artist-profile">
              <img
                src={avatarUrl}
                alt={name}
                className="artist-avatar"
              />
              <h3 className="artist-name">{name}</h3>
              <p className="artist-bio">{bio}</p>

              <div className="artist-craft-note">
                <p>{craftNote}</p>
              </div>

              <div className="artist-shipping-card">
                <span className="artist-shipping-icon" aria-hidden="true">
                  ✦
                </span>
                <div className="artist-shipping-text">
                  <span className="artist-shipping-label">{shippingLabel}</span>
                  <strong>{shippingText}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
