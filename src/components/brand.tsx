export function Monogram({ className = "", title = "JDOSS Events" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 80 100" className={className} role="img" aria-label={title} fill="none" stroke="currentColor">
      <ellipse cx="40" cy="50" rx="36" ry="46" strokeWidth="1.4" />
      <text x="40" y="66" textAnchor="middle" fontFamily="var(--font-display)" fontSize="50" fontWeight="300" fill="currentColor" stroke="none" letterSpacing="-6">
        JD
      </text>
    </svg>
  );
}

export function Wordmark({ className = "", stacked = false }: { className?: string; stacked?: boolean }) {
  return (
    <span className={`inline-flex ${stacked ? "flex-col items-center" : "items-center gap-3"} ${className}`}>
      <Monogram className={stacked ? "mb-3 h-16 w-auto" : "h-9 w-auto"} />
      <span className={`flex flex-col ${stacked ? "items-center" : ""} leading-none`}>
        <span className={`font-sans font-light tracking-[0.34em] ${stacked ? "text-4xl" : "text-[17px]"}`}>JDOSS</span>
        <span className={`font-sans tracking-[0.32em] uppercase ${stacked ? "mt-2 text-[11px]" : "mt-1 text-[7.5px]"}`}>Events Artistry</span>
      </span>
    </span>
  );
}
