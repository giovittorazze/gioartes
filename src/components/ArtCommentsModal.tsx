import { useState } from "react";
import type { FormEvent } from "react";
import { DEFAULT_USER_AVATAR } from "../services/database";
import type { ArtComment, ArtItem, UserAccount } from "../types/shop";

interface ArtCommentsModalProps {
  art: ArtItem | null;
  comments: ArtComment[];
  currentUser: UserAccount | null;
  isAdmin: boolean;
  onClose: () => void;
  onRequireLogin: () => void;
  onAddComment: (
    artId: number,
    content: string
  ) => Promise<{ ok: boolean; message?: string }>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

function formatCommentDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function resolveCommentAvatar(
  cmt: ArtComment,
  currentUser: UserAccount | null
): string {
  if (currentUser && cmt.userId === currentUser.id && currentUser.avatarUrl) {
    return currentUser.avatarUrl;
  }
  return cmt.authorAvatar || DEFAULT_USER_AVATAR;
}

export function ArtCommentsModal({
  art,
  comments,
  currentUser,
  isAdmin,
  onClose,
  onRequireLogin,
  onAddComment,
  onDeleteComment,
}: ArtCommentsModalProps) {
  const [text, setText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!art) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await onAddComment(art.id, text);
      if (!res.ok) {
        setErrorMsg(res.message || "Erro ao enviar comentário.");
        return;
      }
      setText("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="shop-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Comentários de ${art.title}`}
      onClick={onClose}
    >
      <div
        className="shop-modal-card art-comments-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-modal-header">
          <h2>
            Comentários ({comments.length}) — {art.title}
          </h2>
          <button
            type="button"
            className="shop-modal-close"
            onClick={onClose}
            aria-label="Fechar comentários"
          >
            ✕
          </button>
        </div>

        <div className="art-comments-list">
          {comments.length === 0 ? (
            <p className="art-comments-empty">
              Ainda não há comentários nesta obra. Seja o primeiro a comentar!
            </p>
          ) : (
            comments.map((cmt) => {
              const canDeleteOwn =
                Boolean(currentUser) && currentUser?.id === cmt.userId;
              const canDelete = canDeleteOwn || isAdmin;
              const avatarSrc = resolveCommentAvatar(cmt, currentUser);

              return (
                <div key={cmt.id} className="art-comment-item">
                  <img
                    src={avatarSrc}
                    alt={cmt.authorName}
                    className="art-comment-avatar"
                  />
                  <div className="art-comment-body">
                    <div className="art-comment-meta">
                      <strong>{cmt.authorName}</strong>
                      <span>{formatCommentDate(cmt.createdAt)}</span>
                    </div>
                    <p className="art-comment-text">{cmt.content}</p>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      className="art-comment-delete-btn"
                      onClick={() => onDeleteComment(cmt.id)}
                    >
                      {isAdmin && !canDeleteOwn ? "Remover (Admin)" : "Apagar"}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {currentUser ? (
          <form onSubmit={handleSubmit} className="art-comment-form">
            {errorMsg && (
              <div className="form-feedback form-feedback-error">{errorMsg}</div>
            )}
            <textarea
              rows={2}
              placeholder="Escreva seu comentário sobre a obra..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={submitting}
            />
            <button
              type="submit"
              className="primary-submit-btn"
              disabled={submitting}
            >
              {submitting ? "Enviando..." : "Comentar"}
            </button>
          </form>
        ) : (
          <div className="art-comment-login-prompt">
            <span>
              {isAdmin
                ? "Modo Admin: você pode remover comentários impróprios. Para escrever um comentário, entre com uma conta de usuário."
                : "Você está vendo os comentários como visitante. Faça login para curtir ou deixar um comentário."}
            </span>
            {!isAdmin && (
              <button
                type="button"
                className="primary-submit-btn"
                onClick={onRequireLogin}
              >
                Entrar para comentar
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}