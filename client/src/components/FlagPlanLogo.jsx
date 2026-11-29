/**
 * Original FlagPlan geometric brand mark: rounded-corner signal blue (#0a84ff)
 * triangle paired with a floating flip-dot white sphere on a transparent canvas
 * (no dark square backdrop or lower black triangle).
 */
export default function FlagPlanLogo({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M 0 7 A 7 7 0 0 1 7 0 L 25.2 0 Q 27.4 0 25.85 1.55 L 1.55 25.85 Q 0 27.4 0 25.2 Z"
        fill="#0a84ff"
      />
      <circle
        cx="19"
        cy="19"
        r="4.1"
        fill="#ffffff"
        stroke="var(--logo-dot-stroke, transparent)"
        strokeWidth="1.15"
      />
    </svg>
  )
}
