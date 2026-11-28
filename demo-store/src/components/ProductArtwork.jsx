export default function ProductArtwork({ productId, className = 'w-full h-full' }) {
  switch (productId) {
    case 'AS-HD1':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <path
            d="M72 108C72 58 102 28 140 28C178 28 208 58 208 108"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.9"
          />
          <path
            d="M84 102C84 66 108 42 140 42C172 42 196 66 196 102"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.3"
          />
          <rect x="64" y="96" width="12" height="32" rx="4" fill="currentColor" opacity="0.45" />
          <rect x="204" y="96" width="12" height="32" rx="4" fill="currentColor" opacity="0.45" />
          <rect
            x="54"
            y="108"
            width="36"
            height="58"
            rx="16"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <rect
            x="190"
            y="108"
            width="36"
            height="58"
            rx="16"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <circle cx="72" cy="137" r="10" stroke="var(--accent)" strokeWidth="2" opacity="0.8" />
          <circle cx="208" cy="137" r="10" stroke="var(--accent)" strokeWidth="2" opacity="0.8" />
        </svg>
      )

    case 'AS-DS5':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <rect
            x="40"
            y="24"
            width="200"
            height="122"
            rx="8"
            fill="currentColor"
            fillOpacity="0.08"
            stroke="currentColor"
            strokeWidth="3"
          />
          <rect
            x="48"
            y="32"
            width="184"
            height="106"
            rx="3"
            fill="currentColor"
            fillOpacity="0.06"
            stroke="currentColor"
            strokeWidth="1"
            opacity="0.35"
          />
          <line x1="66" y1="62" x2="156" y2="62" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
          <line x1="66" y1="76" x2="128" y2="76" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
          <rect x="170" y="54" width="44" height="44" rx="8" stroke="currentColor" strokeWidth="1.5" opacity="0.35" />
          <path d="M124 146L118 176H162L156 146" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
          <line x1="98" y1="176" x2="182" y2="176" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      )

    case 'AS-KB75':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <rect
            x="30"
            y="54"
            width="220"
            height="92"
            rx="10"
            fill="currentColor"
            fillOpacity="0.09"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          {[0, 1, 2, 3].map((row) =>
            Array.from({ length: 11 }).map((_, col) => {
              const isSpace = row === 3 && col >= 3 && col <= 7
              if (row === 3 && col > 3 && col <= 7) return null
              const w = isSpace ? 84 : 15
              const x = 42 + col * 18
              const y = 66 + row * 18
              const isAccentKey = row === 0 && col === 0
              return (
                <rect
                  key={`${row}-${col}`}
                  x={x}
                  y={y}
                  width={w}
                  height="13"
                  rx="3"
                  fill={isAccentKey ? 'var(--accent)' : 'currentColor'}
                  fillOpacity={isAccentKey ? 0.9 : 0.24}
                />
              )
            }),
          )}
        </svg>
      )

    case 'AS-MS2':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <rect
            x="102"
            y="32"
            width="76"
            height="136"
            rx="38"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="3"
          />
          <line x1="140" y1="32" x2="140" y2="82" stroke="currentColor" strokeWidth="1.8" opacity="0.35" />
          <line x1="103" y1="82" x2="177" y2="82" stroke="currentColor" strokeWidth="1.5" opacity="0.25" />
          <rect x="135" y="48" width="10" height="22" rx="5" fill="var(--accent)" />
        </svg>
      )

    case 'AS-LP1':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <line x1="78" y1="168" x2="142" y2="168" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
          <line x1="110" y1="168" x2="94" y2="56" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <line x1="94" y1="56" x2="198" y2="56" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <circle cx="94" cy="56" r="6" fill="var(--accent)" />
          <rect
            x="170"
            y="50"
            width="52"
            height="12"
            rx="6"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path d="M174 68L154 146H236L218 68" fill="var(--accent)" fillOpacity="0.09" />
          <circle cx="196" cy="158" r="10" stroke="currentColor" strokeWidth="2.5" opacity="0.6" />
        </svg>
      )

    case 'AS-DK12':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <rect
            x="48"
            y="74"
            width="184"
            height="52"
            rx="10"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <circle cx="72" cy="100" r="3.5" fill="var(--accent)" />
          <rect x="90" y="94" width="24" height="12" rx="3" stroke="currentColor" strokeWidth="2" opacity="0.65" />
          <rect x="128" y="96" width="16" height="8" rx="4" stroke="currentColor" strokeWidth="2" opacity="0.65" />
          <rect x="154" y="96" width="16" height="8" rx="4" stroke="currentColor" strokeWidth="2" opacity="0.65" />
          <circle cx="192" cy="100" r="6" stroke="currentColor" strokeWidth="2" opacity="0.65" />
          <line x1="60" y1="66" x2="220" y2="66" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.3" />
        </svg>
      )

    case 'AS-MT1':
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <rect
            x="34"
            y="50"
            width="212"
            height="100"
            rx="14"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <rect
            x="42"
            y="58"
            width="196"
            height="84"
            rx="9"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 4"
            opacity="0.35"
          />
          <rect x="176" y="64" width="46" height="10" rx="5" fill="var(--accent)" fillOpacity="0.65" />
        </svg>
      )

    default:
      return (
        <svg viewBox="0 0 280 200" fill="none" className={className} aria-hidden="true">
          <rect
            x="52"
            y="46"
            width="176"
            height="108"
            rx="14"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <path d="M52 84H228" stroke="currentColor" strokeWidth="2" opacity="0.35" />
          <rect x="122" y="76" width="36" height="16" rx="4" fill="var(--accent)" fillOpacity="0.8" />
        </svg>
      )
  }
}
