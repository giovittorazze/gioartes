import { supabase } from "./supabase";

export interface ResetResult {
  ok: boolean;
  message: string;
}

export async function sendPasswordResetEmail(
  email: string
): Promise<ResetResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, message: "Informe o seu e-mail cadastrado." };
  }

  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}/?mode=reset-password`
      : undefined;

  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });

  if (error) {
    return {
      ok: false,
      message: "Não foi possível enviar o e-mail de recuperação. Tente novamente.",
    };
  }

  return {
    ok: true,
    message:
      "Se este e-mail estiver cadastrado, enviamos um link para redefinir sua senha. Confira sua caixa de entrada e o spam.",
  };
}

export async function updatePasswordWithRecoverySession(
  newPassword: string
): Promise<ResetResult> {
  if (!newPassword || newPassword.length < 6) {
    return {
      ok: false,
      message: "A nova senha precisa ter pelo menos 6 caracteres.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    return {
      ok: false,
      message:
        "Não foi possível atualizar a senha. O link pode ter expirado — solicite um novo.",
    };
  }

  return {
    ok: true,
    message: "Senha atualizada com sucesso! Você já pode fazer login.",
  };
}
