const BrandLogo = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 64 64"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    role="img"
  >
    <defs>
      <linearGradient id="ax-g1" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stopColor="#00d4aa" />
        <stop offset="100%" stopColor="#7c4dff" />
      </linearGradient>
      <linearGradient id="ax-g2" x1="80%" y1="0%" x2="20%" y2="100%">
        <stop offset="0%" stopColor="#00d4aa" />
        <stop offset="100%" stopColor="#7c4dff" />
      </linearGradient>
      <filter id="ax-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="1.8" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="ax-glow-sm" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="1.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Hexagon frame */}
    <polygon
      points="32,3 57,18 57,46 32,61 7,46 7,18"
      fill="url(#ax-g1)"
      opacity="0.07"
    />
    <polygon
      points="32,3 57,18 57,46 32,61 7,46 7,18"
      fill="none"
      stroke="url(#ax-g1)"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />

    {/* A — left leg (teal → purple) */}
    <line x1="32" y1="12" x2="19" y2="50" stroke="url(#ax-g1)" strokeWidth="3.5" strokeLinecap="round" />
    {/* A — right leg */}
    <line x1="32" y1="12" x2="45" y2="50" stroke="url(#ax-g2)" strokeWidth="3.5" strokeLinecap="round" />
    {/* A — crossbar (full-width = X center bar) */}
    <line x1="14" y1="34" x2="50" y2="34" stroke="url(#ax-g1)" strokeWidth="2.5" strokeLinecap="round" />

    {/* X — upper-left arm */}
    <line x1="14" y1="17" x2="28" y2="34" stroke="#00d4aa" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
    {/* X — upper-right arm */}
    <line x1="50" y1="17" x2="36" y2="34" stroke="#7c4dff" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />

    {/* Apex node — teal glow */}
    <circle cx="32" cy="12" r="3.2" fill="#00d4aa" filter="url(#ax-glow)" />

    {/* Crossbar intersection node — white */}
    <circle cx="32" cy="34" r="2.8" fill="white" filter="url(#ax-glow-sm)" opacity="0.95" />

    {/* Base nodes */}
    <circle cx="19" cy="50" r="2" fill="#7c4dff" filter="url(#ax-glow-sm)" opacity="0.85" />
    <circle cx="45" cy="50" r="2" fill="#7c4dff" filter="url(#ax-glow-sm)" opacity="0.85" />
  </svg>
);

export default BrandLogo;
