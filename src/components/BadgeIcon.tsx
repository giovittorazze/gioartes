import React from "react";

interface BadgeIconProps {
  badgeId: string;
  size?: number;
}

export const BadgeIcon: React.FC<BadgeIconProps> = ({ badgeId, size = 18 }) => {
  const id = badgeId.toLowerCase();

  const renderEmblem = () => {
    switch (id) {
      case "serafim":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#451a03" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#b45309"
              stroke="#fde68a"
              strokeWidth="1.2"
            />
            <path
              d="M8.5 8.5c2 2 5 2 7 0M8.5 15.5c2-2 5-2 7 0M12 7v10"
              stroke="#fffbeb"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </>
        );

      case "querubim":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#422006" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#d97706"
              stroke="#fef08a"
              strokeWidth="1.2"
            />
            <circle cx="12" cy="11" r="3" fill="#fffbeb" />
            <path
              d="M6.5 13.5c2-1 3.5-.5 5.5.5 2-1 3.5-1.5 5.5-.5"
              stroke="#fef9c3"
              strokeWidth="1.4"
              strokeLinecap="round"
              fill="none"
            />
          </>
        );

      case "ofanim":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#3f2e04" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#ca8a04"
              stroke="#fef08a"
              strokeWidth="1.2"
            />
            <circle
              cx="12"
              cy="12"
              r="4.5"
              fill="none"
              stroke="#fffbeb"
              strokeWidth="1.5"
            />
            <circle cx="12" cy="12" r="1.6" fill="#fef08a" />
            <path
              d="M12 6v2M12 16v2M6 12h2M16 12h2"
              stroke="#fffbeb"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </>
        );

      case "dominio":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#064e3b" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#059669"
              stroke="#a7f3d0"
              strokeWidth="1.2"
            />
            <path
              d="M12 6.5L16.5 12L12 17.5L7.5 12Z"
              fill="none"
              stroke="#ecfdf5"
              strokeWidth="1.5"
            />
            <line
              x1="12"
              y1="6.5"
              x2="12"
              y2="17.5"
              stroke="#6ee7b7"
              strokeWidth="1.3"
            />
          </>
        );

      case "anjo":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#042f2e" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#0d9488"
              stroke="#99f6e4"
              strokeWidth="1.2"
            />
            <circle
              cx="12"
              cy="9.5"
              r="2.6"
              fill="none"
              stroke="#f0fdfa"
              strokeWidth="1.4"
            />
            <path
              d="M7.5 16.5c1.5-2.5 3-3.5 4.5-3.5s3 1 4.5 3.5"
              fill="none"
              stroke="#f0fdfa"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </>
        );

      case "arcanjo":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#064e3b" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#10b981"
              stroke="#d1fae5"
              strokeWidth="1.2"
            />
            <path
              d="M12 6.5v11M8 10.5h8M9.5 8l2.5 2.5L14.5 8"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        );

      case "rafael":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#082f49" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#0284c7"
              stroke="#bae6fd"
              strokeWidth="1.2"
            />
            <path
              d="M12 7.5v9M7.5 12h9"
              stroke="#f0f9ff"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </>
        );

      case "uriel":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#172554" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#2563eb"
              stroke="#bfdbfe"
              strokeWidth="1.2"
            />
            <path
              d="M12 7v10M8 10h8M8 10l-1.5 3.5h3L8 10zm8 0l-1.5 3.5h3L16 10z"
              stroke="#eff6ff"
              strokeWidth="1.3"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        );

      case "mikael":
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#1e1b4b" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#4f46e5"
              stroke="#c7d2fe"
              strokeWidth="1.2"
            />
            <circle cx="12" cy="12" r="3" fill="#eef2ff" />
            <path
              d="M12 6.5v1.5M12 16v1.5M6.5 12H8M16 12h1.5M8.2 8.2l1.1 1.1M14.7 14.7l1.1 1.1M15.8 8.2l-1.1 1.1M9.3 14.7l-1.1 1.1"
              stroke="#e0e7ff"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </>
        );

      case "metatron":
      default:
        return (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#2e1065" />
            <polygon
              points="12,4 20,12 12,20 4,12"
              fill="#9333ea"
              stroke="#f3e8ff"
              strokeWidth="1.2"
            />
            <polygon
              points="12,7.5 15.8,14.2 8.2,14.2"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.3"
            />
            <polygon
              points="12,16.5 15.8,9.8 8.2,9.8"
              fill="none"
              stroke="#f5d0fe"
              strokeWidth="1.3"
            />
            <circle cx="12" cy="12" r="1.4" fill="#ffffff" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ display: "inline-block", flexShrink: 0 }}
    >
      {renderEmblem()}
    </svg>
  );
};
