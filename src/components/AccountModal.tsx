import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { db, DEFAULT_USER_AVATAR, isValidEmail } from "../services/database";
import {
  sendPasswordResetEmail,
  updatePasswordWithRecoverySession,
} from "../services/passwordResetService";
import type {
  UserAccount,
  UserProfileUpdateInput,
  UserRegistrationInput,
} from "../types/shop";

export type AccountModalMode = "login" | "register" | "profile" | "forgot" | "reset";

const PASSWORD_RULES = [
  {
    id: "min-length",
    label: "Mínimo de 6 caracteres",
    test: (value: string) => value.length >= 6,
  },
  {
    id: "lowercase",
    label: "Pelo menos uma letra minúscula (a-z)",
    test: (value: string) => /[a-z]/.test(value),
  },
  {
    id: "uppercase",
    label: "Pelo menos uma letra maiúscula (A-Z)",
    test: (value: string) => /[A-Z]/.test(value),
  },
  {
    id: "number",
    label: "Pelo menos um número (0-9)",
    test: (value: string) => /\d/.test(value),
  },
];

export function validateStrongPassword(password: string): string | null {
  if (!password) {
    return "A senha é obrigatória.";
  }

  const unmetRules = PASSWORD_RULES.filter((rule) => !rule.test(password)).map(
    (rule) => rule.label.toLowerCase()
  );

  if (unmetRules.length > 0) {
    return `A senha deve conter: ${unmetRules.join(", ")}.`;
  }

  return null;
}

interface PasswordRequirementNoticeProps {
  password: string;
}

function PasswordRequirementNotice({ password }: PasswordRequirementNoticeProps) {
  const metCount = PASSWORD_RULES.filter((rule) => rule.test(password)).length;

  return (
    <div
      className="password-requirements-box"
      role="note"
      aria-label="Requisitos obrigatórios da senha"
    >
      <div className="password-requirements-header">
        <p className="password-requirements-title">
          Requisitos obrigatórios da senha
        </p>
        <span className="password-requirements-counter">
          {metCount}/{PASSWORD_RULES.length}
        </span>
      </div>
      <ul className="password-requirements-list">
        {PASSWORD_RULES.map((rule) => {
          const passed = rule.test(password);
          return (
            <li
              key={rule.id}
              className={passed ? "req-ok" : "req-pending"}
            >
              <span className="req-badge" aria-hidden="true">
                {passed ? "✓" : "•"}
              </span>
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type AccountWithBirthDate = UserAccount & {
  birthDate?: string | null;
  birth_date?: string | null;
};

type RegistrationWithBirthDate = UserRegistrationInput & {
  birthDate?: string;
};

type ProfileUpdateWithBirthDate = UserProfileUpdateInput & {
  birthDate?: string;
};

interface AccountModalProps {
  isOpen: boolean;
  initialMode: AccountModalMode;
  currentUser: UserAccount | null;
  onClose: () => void;
  onLogin: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; message?: string }>;
  onRegister: (
    data: RegistrationWithBirthDate
  ) => Promise<{
    ok: boolean;
    message?: string;
    needsEmailConfirmation?: boolean;
  }>;
  onUpdateProfile: (
    data: ProfileUpdateWithBirthDate
  ) => Promise<{ ok: boolean; message?: string }>;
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
  const wasOpenRef = useRef(false);

  const [mode, setMode] = useState<AccountModalMode>(initialMode);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<
    string | null
  >(null);
  const [resendingEmail, setResendingEmail] = useState(false);

  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [lockedBirthDate, setLockedBirthDate] = useState("");
  const [password, setPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(DEFAULT_USER_AVATAR);

  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [stateUf, setStateUf] = useState("");

  const hasLockedBirthDate = Boolean(lockedBirthDate.trim());
  const currentSavedEmail = (currentUser?.email ?? "").trim().toLowerCase();
  const isChangingEmailInProfile = Boolean(
    currentUser &&
      isValidEmail(email.trim().toLowerCase()) &&
      email.trim().toLowerCase() !== currentSavedEmail
  );

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }

    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setFeedback(null);
    setSubmitting(false);
    setPendingConfirmationEmail(null);
    setResendingEmail(false);

    if (initialMode === "reset") {
      setMode("reset");
      setNewPassword("");
      setConfirmNewPassword("");
    } else if (initialMode === "forgot") {
      setMode("forgot");
      setRecoveryEmail(loginIdentifier.includes("@") ? loginIdentifier : "");
    } else if (currentUser && initialMode === "profile") {
      const userWithBirth = currentUser as AccountWithBirthDate;
      const existingBirth = String(
        userWithBirth.birthDate ?? userWithBirth.birth_date ?? ""
      ).trim();

      setMode("profile");
      setFullName(currentUser.fullName ?? "");
      setEmail(currentUser.email ?? "");
      setPhone(currentUser.phone ?? "");
      setBirthDate(existingBirth);
      setLockedBirthDate(existingBirth);
      setPassword("");
      setAvatarUrl(currentUser.avatarUrl || DEFAULT_USER_AVATAR);
      setCep(currentUser.address?.cep ?? "");
      setStreet(currentUser.address?.street ?? "");
      setNumber(currentUser.address?.number ?? "");
      setComplement(currentUser.address?.complement ?? "");
      setNeighborhood(currentUser.address?.neighborhood ?? "");
      setCity(currentUser.address?.city ?? "");
      setStateUf(currentUser.address?.state ?? "");
    } else if (initialMode === "register") {
      setMode("register");
      setBirthDate("");
      setLockedBirthDate("");
      setPassword("");
    } else {
      setMode("login");
      setLoginPassword("");
    }
  }, [isOpen, initialMode, currentUser, loginIdentifier]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAvatarChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setFeedback({
        type: "error",
        text: "Selecione um arquivo de imagem válido.",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setPendingConfirmationEmail(null);

    if (!loginIdentifier.trim() || !loginPassword) {
      setFeedback({
        type: "error",
        text: "Preencha usuário/e-mail e senha para entrar.",
      });
      return;
    }

    setSubmitting(true);
    const result = await onLogin(loginIdentifier.trim(), loginPassword);
    setSubmitting(false);

    if (!result.ok) {
      setFeedback({
        type: "error",
        text: result.message || "Credenciais inválidas.",
      });
      return;
    }

    onClose();
  };

  const handleForgotSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    const cleanRecoveryEmail = recoveryEmail.trim().toLowerCase();
    if (!cleanRecoveryEmail || !isValidEmail(cleanRecoveryEmail)) {
      setFeedback({
        type: "error",
        text: "Informe um e-mail válido cadastrado para receber o link.",
      });
      return;
    }

    setSubmitting(true);
    const result = await sendPasswordResetEmail(cleanRecoveryEmail);
    setSubmitting(false);

    setFeedback({
      type: result.ok ? "success" : "error",
      text: result.message,
    });
  };

  const handleResetPasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    const passwordError = validateStrongPassword(newPassword);
    if (passwordError) {
      setFeedback({ type: "error", text: passwordError });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setFeedback({
        type: "error",
        text: "A confirmação da senha não coincide com a nova senha.",
      });
      return;
    }

    setSubmitting(true);
    const result = await updatePasswordWithRecoverySession(newPassword);
    setSubmitting(false);

    if (!result.ok) {
      setFeedback({
        type: "error",
        text: result.message,
      });
      return;
    }

    setNewPassword("");
    setConfirmNewPassword("");
    setMode("login");
    setFeedback({
      type: "success",
      text: result.message,
    });
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (pendingConfirmationEmail || email).trim().toLowerCase();
    if (!targetEmail || !isValidEmail(targetEmail)) {
      setFeedback({
        type: "error",
        text: "Informe um e-mail válido para reenviar a confirmação.",
      });
      return;
    }

    setResendingEmail(true);
    const result = await db.resendConfirmationEmail(targetEmail);
    setResendingEmail(false);

    setFeedback({
      type: result.ok ? "success" : "error",
      text: result.message,
    });
  };

  const handleRegisterSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setPendingConfirmationEmail(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setFeedback({
        type: "error",
        text: "Informe um endereço de e-mail válido (exemplo: nome@dominio.com).",
      });
      return;
    }

    const cleanBirthDate = birthDate.trim();
    if (!cleanBirthDate) {
      setFeedback({
        type: "error",
        text: "Informe sua data de nascimento.",
      });
      return;
    }

    const passwordError = validateStrongPassword(password);
    if (passwordError) {
      setFeedback({ type: "error", text: passwordError });
      return;
    }

    setSubmitting(true);
    const result = await onRegister({
      fullName: fullName.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      birthDate: cleanBirthDate,
      password,
      avatarUrl,
      address: {
        cep: cep.trim(),
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: stateUf.trim().toUpperCase(),
      },
    });
    setSubmitting(false);

    if (!result.ok) {
      setFeedback({
        type: "error",
        text: result.message || "Não foi possível concluir o cadastro.",
      });
      return;
    }

    if (result.needsEmailConfirmation) {
      setPendingConfirmationEmail(cleanEmail);
      setFeedback({
        type: "success",
        text:
          result.message ||
          `Cadastro criado! Enviamos um link de confirmação para ${cleanEmail}. Confirme seu e-mail para ativar a conta.`,
      });
      return;
    }

    onClose();
  };

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentUser) return;
    setFeedback(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setFeedback({
        type: "error",
        text: "Informe um endereço de e-mail válido (exemplo: nome@dominio.com).",
      });
      return;
    }

    const trimmedPassword = password.trim();
    if (trimmedPassword) {
      const passwordError = validateStrongPassword(trimmedPassword);
      if (passwordError) {
        setFeedback({ type: "error", text: passwordError });
        return;
      }
    }

    const effectiveBirthDate = hasLockedBirthDate
      ? lockedBirthDate.trim()
      : birthDate.trim();

    const nextAddress = {
      cep: cep.trim(),
      street: street.trim(),
      number: number.trim(),
      complement: complement.trim(),
      neighborhood: neighborhood.trim(),
      city: city.trim(),
      state: stateUf.trim().toUpperCase(),
    };

    setSubmitting(true);
    const payload: ProfileUpdateWithBirthDate = {
      fullName: fullName.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      birthDate: effectiveBirthDate,
      avatarUrl,
      address: nextAddress,
    };

    if (trimmedPassword) {
      payload.password = trimmedPassword;
    }

    const result = await onUpdateProfile(payload);
    setSubmitting(false);

    if (!result.ok) {
      setFeedback({
        type: "error",
        text: result.message || "Erro ao atualizar perfil.",
      });
      return;
    }

    if (effectiveBirthDate) {
      setBirthDate(effectiveBirthDate);
      setLockedBirthDate(effectiveBirthDate);
    }
    setCep(nextAddress.cep);
    setStreet(nextAddress.street);
    setNumber(nextAddress.number);
    setComplement(nextAddress.complement);
    setNeighborhood(nextAddress.neighborhood);
    setCity(nextAddress.city);
    setStateUf(nextAddress.state);
    setPassword("");
    setFeedback({
      type: "success",
      text: result.message || "Dados da conta atualizados com sucesso.",
    });
  };

  const modalTitle =
    mode === "profile"
      ? "Minha conta"
      : mode === "register"
      ? "Criar conta"
      : mode === "forgot"
      ? "Recuperar senha"
      : mode === "reset"
      ? "Redefinir senha"
      : "Entrar";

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
          <h2>{modalTitle}</h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar modal de conta"
          >
            ✕
          </button>
        </div>

        {!currentUser && (mode === "login" || mode === "register") && (
          <div
            className="account-tabs"
            role="tablist"
            aria-label="Alternar entre entrar e cadastrar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`account-tab-btn ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setFeedback(null);
                setPendingConfirmationEmail(null);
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
                setBirthDate("");
                setLockedBirthDate("");
                setPassword("");
                setFeedback(null);
                setPendingConfirmationEmail(null);
              }}
            >
              Cadastrar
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

        {mode === "register" && !currentUser && pendingConfirmationEmail && (
          <div className="account-form">
            <p className="address-section-title">
              Verifique sua caixa de entrada e a pasta de spam em{" "}
              <strong>{pendingConfirmationEmail}</strong> e clique no link de
              confirmação para ativar sua conta.
            </p>

            <button
              type="button"
              className="primary-submit-btn"
              disabled={resendingEmail}
              onClick={handleResendConfirmation}
            >
              {resendingEmail
                ? "Reenviando..."
                : "Reenviar e-mail de confirmação"}
            </button>

            <button
              type="button"
              className="switch-to-register-btn"
              onClick={() => {
                setPendingConfirmationEmail(null);
                setMode("login");
                setLoginIdentifier(pendingConfirmationEmail);
                setFeedback(null);
              }}
            >
              Já confirmei meu e-mail • Ir para o login
            </button>
          </div>
        )}

        {mode === "login" && !currentUser && (
          <form onSubmit={handleLoginSubmit} className="account-form">
            <label className="form-field">
              <span>E-mail ou usuário *</span>
              <input
                type="text"
                required
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                placeholder="seu@email.com ou usuário"
              />
            </label>

            <label className="form-field">
              <span>Senha *</span>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Digite sua senha"
              />
            </label>

            <button
              type="button"
              className="switch-to-register-btn"
              onClick={() => {
                setMode("forgot");
                setRecoveryEmail(
                  loginIdentifier.includes("@") ? loginIdentifier.trim() : ""
                );
                setFeedback(null);
              }}
            >
              Esqueci minha senha
            </button>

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
                setPassword("");
                setFeedback(null);
              }}
            >
              Ainda não tem conta? Cadastre-se
            </button>
          </form>
        )}

        {mode === "forgot" && !currentUser && (
          <form onSubmit={handleForgotSubmit} className="account-form">
            <p className="address-section-title">
              Enviaremos um link de redefinição para o seu e-mail cadastrado.
            </p>

            <label className="form-field">
              <span>E-mail cadastrado *</span>
              <input
                type="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="seu@email.com"
              />
            </label>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting ? "Enviando link..." : "Enviar link de recuperação"}
            </button>

            <button
              type="button"
              className="switch-to-register-btn"
              onClick={() => {
                setMode("login");
                setFeedback(null);
              }}
            >
              Voltar para o login
            </button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={handleResetPasswordSubmit} className="account-form">
            <p className="address-section-title">
              Crie uma nova senha para acessar sua conta.
            </p>

            <label className="form-field">
              <span>Nova senha *</span>
              <input
                type="password"
                required
                minLength={6}
                pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Ex.: NovaSenha2027"
              />
            </label>

            <PasswordRequirementNotice password={newPassword} />

            <label className="form-field">
              <span>Confirmar nova senha *</span>
              <input
                type="password"
                required
                minLength={6}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repita a nova senha"
              />
            </label>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting ? "Salvando senha..." : "Salvar nova senha"}
            </button>
          </form>
        )}

        {mode === "register" && !currentUser && !pendingConfirmationEmail && (
          <form onSubmit={handleRegisterSubmit} className="account-form">
            <div className="avatar-upload-row">
              <img
                src={avatarUrl || DEFAULT_USER_AVATAR}
                alt="Prévia do avatar"
                className="modal-avatar-preview"
              />
              <div className="avatar-upload-meta">
                <span className="avatar-upload-title">Foto de perfil</span>
                <label className="upload-photo-label">
                  <span>Escolher foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    hidden
                  />
                </label>
              </div>
            </div>

            <label className="form-field">
              <span>Nome completo *</span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome completo"
              />
            </label>

            <div className="form-row-2">
              <label className="form-field">
                <span>E-mail *</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                />
              </label>

              <label className="form-field">
                <span>Telefone / WhatsApp *</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(34) 99999-9999"
                />
              </label>
            </div>

            <label className="form-field">
              <span>Data de nascimento *</span>
              <input
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span>Senha *</span>
              <input
                type="password"
                required
                minLength={6}
                pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ex.: Arte2026"
              />
            </label>

            <PasswordRequirementNotice password={password} />

            <p className="address-section-title">Endereço de entrega</p>

            <div className="form-row-2">
              <label className="form-field">
                <span>CEP *</span>
                <input
                  type="text"
                  required
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  placeholder="38000-000"
                />
              </label>

              <label className="form-field">
                <span>Bairro *</span>
                <input
                  type="text"
                  required
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Bairro"
                />
              </label>
            </div>

            <div className="form-row-street">
              <label className="form-field">
                <span>Rua / Avenida *</span>
                <input
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="Rua ou Avenida"
                />
              </label>

              <label className="form-field">
                <span>Número *</span>
                <input
                  type="text"
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  placeholder="Nº"
                />
              </label>
            </div>

            <label className="form-field">
              <span>Complemento</span>
              <input
                type="text"
                value={complement}
                onChange={(e) => setComplement(e.target.value)}
                placeholder="Apto, bloco, referência (opcional)"
              />
            </label>

            <div className="form-row-2">
              <label className="form-field">
                <span>Cidade *</span>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Uberaba"
                />
              </label>

              <label className="form-field">
                <span>Estado (UF) *</span>
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                  placeholder="MG"
                />
              </label>
            </div>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting ? "Cadastrando..." : "Criar conta"}
            </button>
          </form>
        )}

        {mode === "profile" && currentUser && (
          <form onSubmit={handleProfileSubmit} className="account-form">
            <div className="avatar-upload-row">
              <img
                src={avatarUrl || DEFAULT_USER_AVATAR}
                alt={currentUser.fullName}
                className="modal-avatar-preview"
              />
              <div className="avatar-upload-meta">
                <span className="avatar-upload-title">Foto de perfil</span>
                <label className="upload-photo-label">
                  <span>Alterar foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    hidden
                  />
                </label>
              </div>
            </div>

            <label className="form-field">
              <span>Nome completo *</span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>

            <div className="form-row-2">
              <label className="form-field">
                <span>E-mail *</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                />
              </label>

              <label className="form-field">
                <span>Telefone / WhatsApp *</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
            </div>

            {isChangingEmailInProfile && (
              <p className="address-section-title">
                A alteração de e-mail exige confirmação: enviaremos
                os links de verificação para o e-mail e o endereço será
                efetivado apenas após a confirmação.
              </p>
            )}

            <label className="form-field">
              <span>
                Data de nascimento
                {hasLockedBirthDate ? " (bloqueada após o cadastro)" : ""}
              </span>
              <input
                type="date"
                disabled={hasLockedBirthDate}
                readOnly={hasLockedBirthDate}
                value={birthDate}
                onChange={(e) => {
                  if (!hasLockedBirthDate) {
                    setBirthDate(e.target.value);
                  }
                }}
              />
            </label>

            <label className="form-field">
              <span>Nova senha (deixe em branco para manter a atual)</span>
              <input
                type="password"
                minLength={6}
                pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ex.: NovaSenha2026"
              />
            </label>

            {password.length > 0 && (
              <PasswordRequirementNotice password={password} />
            )}

            <p className="address-section-title">Endereço de entrega</p>

            <div className="form-row-2">
              <label className="form-field">
                <span>CEP *</span>
                <input
                  type="text"
                  required
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                />
              </label>

              <label className="form-field">
                <span>Bairro *</span>
                <input
                  type="text"
                  required
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                />
              </label>
            </div>

            <div className="form-row-street">
              <label className="form-field">
                <span>Rua / Avenida *</span>
                <input
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                />
              </label>

              <label className="form-field">
                <span>Número *</span>
                <input
                  type="text"
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </label>
            </div>

            <label className="form-field">
              <span>Complemento</span>
              <input
                type="text"
                value={complement}
                onChange={(e) => setComplement(e.target.value)}
              />
            </label>

            <div className="form-row-2">
              <label className="form-field">
                <span>Cidade *</span>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </label>

              <label className="form-field">
                <span>Estado (UF) *</span>
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                />
              </label>
            </div>

            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting ? "Salvando..." : "Salvar alterações"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
