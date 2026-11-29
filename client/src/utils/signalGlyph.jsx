const TOGGLE_WARS_PALETTE = [
  { fill: '#7c42ff', highlight: '#b08bff', shade: '#4e1ec4' }, // Toggle Wars Violet
  { fill: '#eb7c00', highlight: '#ffd60a', shade: '#9e4700' }, // Toggle Wars Amber / Gold
  { fill: '#0a84ff', highlight: '#64b5ff', shade: '#0056b3' }, // Signal Blue
  { fill: '#30d158', highlight: '#7ef29d', shade: '#198737' }, // Signal Green
  { fill: '#ff453a', highlight: '#ff857d', shade: '#b31b12' }, // Signal Crimson
]

const ACCENT_COLORS = ['#f5f5f7', '#ffd60a', '#7c42ff', '#0a84ff', '#30d158']
const FLAG_PATTERNS = ['bicolor', 'stripes', 'diagonal', 'cross', 'pennant', 'emblem']

function fnv1aHash(str) {
  let h = 0x811c9dc5
  const input = String(str || 'flag')
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export function getSignalSpec(name) {
  const hash = fnv1aHash(name)
  const pattern = FLAG_PATTERNS[hash % FLAG_PATTERNS.length]
  const base = TOGGLE_WARS_PALETTE[(hash >>> 3) % TOGGLE_WARS_PALETTE.length]

  let secondary = ACCENT_COLORS[(hash >>> 7) % ACCENT_COLORS.length]
  if (secondary.toLowerCase() === base.fill.toLowerCase()) {
    secondary = '#f5f5f7'
  }

  return {
    pattern,
    base,
    secondary,
    inverted: Boolean((hash >>> 11) & 1),
  }
}

/**
 * Deterministically renders a Toggle-Wars-themed stepped-pixel waving flag SVG
 * on a 16x16 crisp grid from a hash of `name`.
 */
export function glyph(name, { size = 36, className = '', title } = {}) {
  const { pattern, base, secondary } = getSignalSpec(name)
  const outline = '#0d061f'
  const poleShaft = '#d4d6e0'
  const poleShade = '#8b8fa3'
  const finial = '#ffd60a'

  const clothCols = []
  const isPennant = pattern === 'pennant'

  // Stepped 2-wave waving banner columns across x = 4..14
  for (let x = 4; x <= 14; x++) {
    const waveOffset = x >= 9 ? 1 : 0
    const yStart = 2 + waveOffset
    let height = 7
    if (isPennant) {
      // Taper pennant toward tail, with swallowtail notch at tip
      const t = x - 4
      height = Math.max(3, 7 - Math.floor(t / 3))
    }
    clothCols.push({ x, yStart, yEnd: yStart + height - 1 })
  }

  const pickCellColor = (x, y, yStart, yEnd) => {
    const rx = x - 4 // 0..10
    const ry = y - yStart // 0..(h-1)
    const h = yEnd - yStart + 1

    if (pattern === 'bicolor') {
      return ry < Math.ceil(h / 2) ? base.fill : secondary
    }
    if (pattern === 'stripes') {
      return ry % 2 === 0 ? base.fill : secondary
    }
    if (pattern === 'diagonal') {
      return rx <= ry * 1.4 ? base.fill : secondary
    }
    if (pattern === 'cross') {
      return rx === 4 || rx === 5 || ry === Math.floor(h / 2) ? secondary : base.fill
    }
    if (pattern === 'emblem') {
      const midY = Math.floor(h / 2)
      if (rx >= 4 && rx <= 6 && ry >= midY - 1 && ry <= midY + 1) {
        return secondary
      }
      return base.fill
    }
    // pennant: tip accent band
    return rx >= 7 ? secondary : base.fill
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      className={`shrink-0 select-none ${className}`}
    >
      {/* Golden pixel finial & stepped flagpole */}
      <rect x="2" y="1" width="1" height="1" fill={finial} />
      <rect x="1" y="2" width="1" height="12" fill={outline} />
      <rect x="2" y="2" width="1" height="12" fill={poleShaft} />
      <rect x="3" y="2" width="1" height="12" fill={poleShade} />
      <rect x="1" y="14" width="3" height="1" fill={outline} />

      {/* Crisp Toggle Wars dark pixel outline around waving banner */}
      {clothCols.map(({ x, yStart, yEnd }) => (
        <g key={`o-${x}`}>
          <rect x={x} y={yStart - 1} width="1" height="1" fill={outline} />
          <rect x={x} y={yEnd + 1} width="1" height="1" fill={outline} />
        </g>
      ))}
      <rect
        x="15"
        y={clothCols[clothCols.length - 1].yStart}
        width="1"
        height={clothCols[clothCols.length - 1].yEnd - clothCols[clothCols.length - 1].yStart + 1}
        fill={outline}
      />

      {/* Pixel cloth fill + Toggle Wars beveled highlight/shade pixels */}
      {clothCols.map(({ x, yStart, yEnd }) => {
        const rows = []
        for (let y = yStart; y <= yEnd; y++) {
          // Swallowtail cutout at far tip for pennant pattern
          if (isPennant && x === 14 && y === Math.floor((yStart + yEnd) / 2)) {
            rows.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={outline} />)
            continue
          }
          let color = pickCellColor(x, y, yStart, yEnd)
          if (y === yStart && color === base.fill) color = base.highlight
          else if (y === yEnd && color === base.fill) color = base.shade
          rows.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={color} />)
        }
        return rows
      })}
    </svg>
  )
}
