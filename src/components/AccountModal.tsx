import React, { useEffect, useState } from "react";
import {
  DEFAULT_USER_AVATAR,
  formatCpf,
  formatPhone,
  normalizeCpf,
  normalizePhone,
} from "../services/database";
import type {
  UserAccount,
  UserProfileUpdateInput,
  UserRegistrationInput,
} from "../types/shop";

type AccountModalProps = {
  isOpen: boolean;
  initialMode: "login" | "register" | "profile";
  currentUser: UserAccount | null;
  onClose: () => void;
  onLogin: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; message?: string }>;
  onRegister: (
    data: UserRegistrationInput
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateProfile: (
    data: UserProfileUpdateInput
  ) => Promise<{ ok: boolean; message?: string }>;
};

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  initialMode,
  currentUser,
  onClose,
  onLogin,
  onRegister,
  onUpdateProfile,
}) => {
  const [mode, setMode] = useState<"login" | "register" | "profile">("login");

  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [loginUsername, setLoginUsername] = useState("");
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

  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setSubmitting(false);

    if (initialMode === "profile" && currentUser) {
      setMode("profile");
      setLoginUsername(currentUser.login || "");
      setFullName(currentUser.fullName || "");
      setBirthDate(currentUser.birthDate || "");
      setCpf(formatCpf(currentUser.cpf || ""));
      setWhatsapp(formatPhone(currentUser.whatsapp || ""));
      setPassword(currentUser.password || "");
      setStreet(currentUser.street || "");
      setNumber(currentUser.number || "");
      setNeighborhood(currentUser.neighborhood || "");
      setCityState(currentUser.cityState || "");
      setAvatarUrl(currentUser.avatarUrl || DEFAULT_USER_AVATAR);
    } else if (initialMode === "register") {
      setMode("register");
      setLoginUsername("");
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
      setMode("login");
      setLoginIdentifier("");
      setLoginPassword("");
    }
  }, [isOpen, initialMode, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAvatarFileChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setFeedback({
        type: "error",
        text: "Selecione um arquivo de imagem válido.",
      });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "A foto de perfil deve ter no máximo 2 MB.",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
        setFeedback(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await onLogin(loginIdentifier, loginPassword);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.message || "Não foi possível entrar.",
        });
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await onRegister({
        login: loginUsername,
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
          text: res.message || "Não foi possível concluir o cadastro.",
        });
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await onUpdateProfile({
        login: loginUsername,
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
        setFeedback({
          type: "error",
          text: res.message || "Não foi possível salvar as alterações.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: "Dados da conta atualizados com sucesso!",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Conta do usuário"
      onClick={onClose}
    >
      <div className="shop-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="shop-modal-header">
          <h2>
            {mode === "profile"
              ? "Minha conta"
              : mode === "register"
              ? "Criar conta"
              : "Entrar na conta"}
          </h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar modal de conta"
          >
            ✕
          </button>
        </div>

        {!currentUser && (
          <div className="account-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`account-tab-btn ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setFeedback(null);
              }}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`account-tab-btn ${
                mode === "register" ? "active" : ""
              }`}
              onClick={() => {
                setMode("register");
                setFeedback(null);
              }}
            >
              Registrar
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`form-feedback ${
              feedback.type === "error"
                ? "form-feedback-error"
                : "form-feedback-success"
            }`}
            role="alert"
          >
            {feedback.text}
          </div>
        )}

        {mode === "login" && !currentUser && (
          <form onSubmit={handleLoginSubmit} className="account-form">
            <label className="form-field">
              <span>CPF ou Login</span>
              <input
                type="text"
                placeholder="Digite seu login ou CPF"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                required
              />
            </label>

            <label className="form-field">
              <span>Senha</span>
              <input
                type="password"
                placeholder="Digite sua senha"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
            </label>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting ? "Entrando..." : "Entrar"}
            </button>

            <button
              type="button"
              className="switch-to-register-btn"
              onClick={() => {
                setMode("register");
                setFeedback(null);
              }}
            >
              Não é registrado ainda? Registrar
            </button>
          </form>
        )}

        {(mode === "register" || (mode === "profile" && currentUser)) && (
          <form
            onSubmit={
              mode === "profile" ? handleProfileSubmit : handleRegisterSubmit
            }
            className="account-form"
          >
            <div className="avatar-upload-row">
              <img
                src={avatarUrl || DEFAULT_USER_AVATAR}
                alt="Prévia da foto de perfil"
                className="modal-avatar-preview"
              />
              <label className="upload-photo-label">
                <span>Escolher foto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  hidden
                />
              </label>
            </div>

            <label className="form-field">
              <span>Login *</span>
              <input
                type="text"
                placeholder="Escolha um login (ex.: maria_silva)"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                minLength={3}
                required
              />
            </label>

            <label className="form-field">
              <span>Nome completo *</span>
              <input
                type="text"
                placeholder="Seu nome completo"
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
                <span>CPF *</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(formatCpf(e.target.value))}
                  disabled={mode === "profile"}
                  required
                />
              </label>
            </div>

            <div className="form-row-2">
              <label className="form-field">
                <span>WhatsApp *</span>
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="(34) 99999-9999"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatPhone(e.target.value))}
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
                  minLength={4}
                  required
                />
              </label>
            </div>

            <p className="address-section-title">Endereço de entrega</p>

            <div className="form-row-street">
              <label className="form-field">
                <span>Rua *</span>
                <input
                  type="text"
                  placeholder="Nome da rua ou avenida"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span>Número *</span>
                <input
                  type="text"
                  placeholder="Nº"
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
                  placeholder="Seu bairro"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  required
                />
              </label>

              <label className="form-field">
                <span>Cidade / Estado *</span>
                <input
                  type="text"
                  placeholder="Ex.: Uberaba - MG"
                  value={cityState}
                  onChange={(e) => setCityState(e.target.value)}
                  required
                />
              </label>
            </div>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting
                ? "Salvando..."
                : mode === "profile"
                ? "Salvar alterações"
                : "Concluir cadastro"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
