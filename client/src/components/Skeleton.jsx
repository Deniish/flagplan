// Modern shimmer skeleton building blocks that preserve outer container dimensions.

export function Skeleton({ className = '' }) {
  return <div className={`skeleton-shimmer rounded-md ${className}`} aria-hidden="true" />
}
