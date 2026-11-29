/**
 * Visualizes feature-flag ownership around UI controls and sections:
 * - Thin green rectangle when flag is ON
 * - Thin blue rectangle when flag is OFF
 * - Reveals exact flag name + ON/OFF badge on hover/focus
 */
export default function FlagHighlightBox({
  flagName,
  enabled,
  children,
  dense = false,
  tooltipSide = 'top-right',
  block = false,
  className = '',
  label,
}) {
  const displayName = label || flagName
  const borderTone = enabled
    ? 'border-[#30d158]/65 hover:border-[#30d158] focus-within:border-[#30d158] hover:bg-[#30d158]/[0.05] hover:shadow-[0_0_0_2px_rgba(48,209,88,0.16)]'
    : 'border-[#0a84ff]/65 hover:border-[#0a84ff] focus-within:border-[#0a84ff] hover:bg-[#0a84ff]/[0.05] hover:shadow-[0_0_0_2px_rgba(10,132,255,0.16)]'

  const pillTone = enabled
    ? 'bg-[#167c31] text-white dark:bg-[#30d158] dark:text-[#041b0b]'
    : 'bg-[#0070e0] text-white dark:bg-[#0a84ff] dark:text-white'

  const tooltipPlacement =
    tooltipSide === 'bottom'
      ? 'top-full right-0 mt-1.5'
      : tooltipSide === 'top'
        ? 'bottom-full right-0 mb-1.5'
        : 'top-2 right-2'

  return (
    <div
      data-flag-name={flagName}
      data-flag-enabled={enabled ? 'true' : 'false'}
      className={`group/flag relative rounded-[7px] border transition-all duration-150 ${
        block ? 'block w-full' : 'inline-flex items-center'
      } ${dense ? 'p-[3px]' : 'p-1.5'} ${borderTone} ${className}`}
    >
      {children}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-50 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-tight shadow-md opacity-0 transition-opacity duration-150 group-hover/flag:opacity-100 group-focus-within/flag:opacity-100 ${tooltipPlacement} ${pillTone}`}
      >
        {displayName} &middot; {enabled ? 'ON' : 'OFF'}
      </span>
    </div>
  )
}
