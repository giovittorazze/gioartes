interface AdminBadgeProps {
  compact?: boolean;
}

export function AdminBadge({ compact = false }: AdminBadgeProps) {
  return (
    <span
      className={compact ? "admin-badge-pill compact" : "admin-badge-pill"}
      title="Administrador do Atelier"
    >
      <span className="admin-badge-crown" aria-hidden="true">
        ♛
      </span>
      <span>Administrador</span>
    </span>
  );
}
