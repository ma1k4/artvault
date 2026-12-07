import type { ArtworkVisualStyle } from "@/types/artwork";

interface ArtworkCanvasProps {
  style: ArtworkVisualStyle;
  palette: [string, string, string];
  title: string;
  className?: string;
}

export function ArtworkCanvas({
  style,
  palette,
  title,
  className = "",
}: ArtworkCanvasProps) {
  const [primary, secondary, highlight] = palette;

  return (
    <div
      className={`relative overflow-hidden bg-[#EAE4DA] p-4 sm:p-5 shadow-inner ${className}`}
      role="img"
      aria-label={`Representación visual de ${title}`}
    >
      <div className="relative h-full w-full overflow-hidden border border-[#171614]/10 bg-white shadow-md">
        <svg
          viewBox="0 0 400 300"
          className="h-full w-full block"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id={`bg-${style}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={highlight} />
              <stop offset="100%" stopColor={secondary} stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id={`wash-${style}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primary} stopOpacity="0.92" />
              <stop offset="100%" stopColor={secondary} stopOpacity="0.88" />
            </linearGradient>
          </defs>

          <rect width="400" height="300" fill={`url(#bg-${style})`} />

          {style === "horizon" && (
            <>
              <rect x="0" y="0" width="400" height="175" fill={highlight} />
              <circle
                cx="275"
                cy="92"
                r="42"
                fill={primary}
                fillOpacity="0.85"
              />
              <path
                d="M0 165 Q120 142 220 162 T400 154 L400 300 L0 300 Z"
                fill={secondary}
              />
              <path
                d="M0 198 Q160 184 285 204 T400 194 L400 300 L0 300 Z"
                fill={primary}
                fillOpacity="0.72"
              />
              <line
                x1="28"
                y1="168"
                x2="372"
                y2="168"
                stroke={highlight}
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
            </>
          )}

          {style === "geometry" && (
            <>
              <rect x="0" y="0" width="400" height="300" fill={primary} fillOpacity="0.32" />
              <rect x="38" y="34" width="150" height="232" fill={secondary} />
              <circle cx="255" cy="145" r="78" fill={highlight} />
              <polygon
                points="170,266 285,78 368,266"
                fill={primary}
                fillOpacity="0.9"
              />
              <rect
                x="115"
                y="120"
                width="140"
                height="16"
                fill={secondary}
                fillOpacity="0.85"
              />
            </>
          )}

          {style === "botanical" && (
            <>
              <rect width="400" height="300" fill={highlight} />
              <path
                d="M88 290 C130 210 175 150 250 48"
                stroke={secondary}
                strokeWidth="4"
                fill="none"
                strokeLinecap="round"
              />
              <ellipse
                cx="162"
                cy="176"
                rx="34"
                ry="13"
                transform="rotate(-32 162 176)"
                fill={primary}
                fillOpacity="0.85"
              />
              <ellipse
                cx="215"
                cy="145"
                rx="38"
                ry="14"
                transform="rotate(24 215 145)"
                fill={primary}
                fillOpacity="0.72"
              />
              <ellipse
                cx="198"
                cy="98"
                rx="29"
                ry="11"
                transform="rotate(-40 198 98)"
                fill={secondary}
                fillOpacity="0.85"
              />
              <ellipse
                cx="260"
                cy="86"
                rx="30"
                ry="12"
                transform="rotate(15 260 86)"
                fill={primary}
                fillOpacity="0.9"
              />
              <circle cx="290" cy="215" r="46" fill={primary} fillOpacity="0.16" />
            </>
          )}

          {style === "nocturne" && (
            <>
              <rect width="400" height="300" fill={primary} />
              <path
                d="M0 195 Q110 175 215 190 T400 182 L400 300 L0 300 Z"
                fill={secondary}
                fillOpacity="0.35"
              />
              <circle cx="304" cy="74" r="24" fill={highlight} fillOpacity="0.9" />
              <ellipse
                cx="304"
                cy="232"
                rx="64"
                ry="8"
                fill={highlight}
                fillOpacity="0.35"
              />
              <path
                d="M40 245 L140 185 L220 245 Z"
                fill="#0D1117"
                fillOpacity="0.65"
              />
            </>
          )}

          {style === "terracotta" && (
            <>
              <rect width="400" height="300" fill={secondary} />
              <path
                d="M52 250 C52 110 195 55 280 95 C352 128 360 220 320 262 Z"
                fill={primary}
                fillOpacity="0.92"
              />
              <circle
                cx="152"
                cy="152"
                r="52"
                fill={highlight}
                fillOpacity="0.75"
              />
              <rect
                x="230"
                y="142"
                width="98"
                height="98"
                fill={highlight}
                fillOpacity="0.32"
              />
            </>
          )}

          {style === "coastal" && (
            <>
              <rect width="400" height="145" fill={highlight} />
              <rect y="145" width="400" height="68" fill={primary} />
              <rect y="213" width="400" height="87" fill={secondary} fillOpacity="0.85" />
              <path
                d="M0 192 Q95 182 195 194 T400 186"
                stroke="#FAF8F5"
                strokeWidth="3"
                fill="none"
                strokeOpacity="0.8"
              />
              <circle cx="108" cy="76" r="28" fill={primary} fillOpacity="0.22" />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
