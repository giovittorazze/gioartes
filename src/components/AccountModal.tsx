import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  DEFAULT_USER_AVATAR,
  formatCpf,
  formatPhone,
} from "../services/database";
import type { UserAccount } from "../types/shop";

type ModalMode = "login" | "register" | "profile";

interface AccountModalProps {
  isOpen: boolean;
  initialMode: ModalMode;
  currentUser: UserAccount | null;
  onClose: () => void;
  onLogin: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
  onRegister: (data: {
    fullName: string;
    birthDate: string;
    cpf: string;
    whatsapp: string;
    password: string;
    street: string;
    number: string;
    neighborhood: string;
    cityState: string;
    avatarUrl: string;
  }) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
  onUpdateProfile: (data: {
    fullName: string;
    birthDate: string;
    whatsapp: string;
    password: string;
    street: string;
    number: string;
    neighborhood: string;
    cityState: string;
    avatarUrl: string;
  }) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
}

export function AccountModal({
  isOpen,
  initialMode,
  currentUser,
  onClose,
  onLogin,
  onRegister,
  onUpdateProfile,
}: AccountModalProps) {
  const [mode, setMode] = useState<ModalMode>(initialMode);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [cpf, setCpf] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [password, setPassword] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [cityState, setCityState] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(DEFAULT_USER_AVATAR);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setIsSubmitting(false);
    setMode(initialMode);

    if (initialMode === "profile" && currentUser) {
      setFullName(currentUser.fullName);
      setBirthDate(currentUser.birthDate);
      setCpf(formatCpf(currentUser.cpf));
      setWhatsapp(formatPhone(currentUser.whatsapp || ""));
      setPassword(currentUser.password || "");
      setStreet(currentUser.street);
      setNumber(currentUser.number);
      setNeighborhood(currentUser.neighborhood);
      setCityState(currentUser.cityState);
      setAvatarUrl(currentUser.avatarUrl || DEFAULT_USER_AVATAR);
    } else if (initialMode === "register") {
      setFullName("");
      setBirthDate("");
      setCpf("");
      setWhatsapp("");
      setPassword("");
      setStreet("");
      setNumber("");
      setNeighborhood("");
      setCityState("");
      setAvatarUrl(DEFAULT_USER_AVATAR);
    } else {
      setLoginIdentifier("");
      setLoginPassword("");
    }
  }, [isOpen, initialMode, currentUser]);

  if (!isOpen) return null;

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await onLogin(loginIdentifier, loginPassword);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message || "Falha ao entrar." });
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);
    try {
      if (mode === "profile" && currentUser) {
        const res = await onUpdateProfile({
          fullName,
          birthDate,
          whatsapp,
          password,
          street,
          number,
          neighborhood,
          cityState,
          avatarUrl,
        });
        if (!res.ok) {
          setFeedback({ type: "error", text: res.message || "Erro ao salvar." });
          return;
        }
        onClose();
        return;
      }

      const res = await onRegister({
        fullName,
        birthDate,
        cpf,
        whatsapp,
        password,
        street,
        number,
        neighborhood,
        cityState,
        avatarUrl,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.message || "Erro ao cadastrar.",
        });
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEditingProfile = mode === "profile" && Boolean(currentUser);

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditingProfile ? "Minha conta" : "Entrar na conta"}
      onClick={onClose}
    >
      <div className="shop-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="shop-modal-header">
          <h2>
            {isEditingProfile
              ? "Minha Conta — Dados Pessoais"
              : mode === "register"
                ? "Criar Cadastro"
                : "Entrar"}
          </h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar janela"
          >
            ✕
          </button>
        </div>

        {feedback && (
          <div className={`form-feedback form-feedback-${feedback.type}`}>
            {feedback.text}
          </div>
        )}

        {mode === "login" && !isEditingProfile ? (
          <form onSubmit={handleLoginSubmit} className="account-form">
            <label className="form-field">
              <span>CPF ou Login *</span>
              <input
                type="text"
                placeholder="Digite seu CPF ou login"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                required
              />
            </label>
            <label className="form-field">
              <span>Senha *</span>
              <input
                type="password"
                placeholder="Sua senha"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
            </label>
            <button
              type="submit"
              className="primary-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Entrando..." : "Entrar"}
            </button>

            <button
              type="button"
              className="switch-to-register-btn"
              onClick={() => {
                setFeedback(null);
                setMode("register");
              }}
            >
              Não é registrado ainda? Registrar
            </button>
          </form>
        ) : (
          <form onSubmit={handleSaveSubmit} className="account-form">
            <div className="avatar-upload-row">
              <img
                src={avatarUrl || DEFAULT_USER_AVATAR}
                alt="Foto do usuário"
                className="modal-avatar-preview"
              />
              <label className="upload-photo-label">
                Escolher foto de perfil
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  hidden
                />
              </label>
            </div>

            <label className="form-field">
              <span>Nome completo *</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </label>

            <div className="form-row-2">
              <label className="form-field">
                <span>Data de nascimento *</span>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span>
                  CPF {isEditingProfile ? "(bloqueado após cadastro)" : "*"}
                </span>
                <input
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  disabled={isEditingProfile}
                  required={!isEditingProfile}
                />
              </label>
            </div>

            <div className="form-row-2">
              <label className="form-field">
                <span>WhatsApp com DDD *</span>
                <input
                  type="tel"
                  placeholder="(34) 99999-9999"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span>Senha *</span>
                <input
                  type="password"
                  placeholder="Mínimo 4 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
            </div>

            <div className="address-section-title">Endereço completo *</div>

            <div className="form-row-street">
              <label className="form-field">
                <span>Rua *</span>
                <input
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span>Número *</span>
                <input
                  type="text"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  required
                />
              </label>
            </div>

            <div className="form-row-2">
              <label className="form-field">
                <span>Bairro *</span>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span>Cidade / Estado *</span>
                <input
                  type="text"
                  placeholder="Ex: Uberaba / MG"
                  value={cityState}
                  onChange={(e) => setCityState(e.target.value)}
                  required
                />
              </label>
            </div>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Salvando..."
                : isEditingProfile
                  ? "Salvar alterações"
                  : "Concluir cadastro"}
            </button>

            {!isEditingProfile && (
              <button
                type="button"
                className="switch-to-register-btn"
                onClick={() => {
                  setFeedback(null);
                  setMode("login");
                }}
              >
                Já possui conta? Entrar
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
