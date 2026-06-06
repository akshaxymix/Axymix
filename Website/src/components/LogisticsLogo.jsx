const LogisticsLogo = ({ size = 40 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Axymix Logistics"
    role="img"
  >
    <defs>
      <linearGradient id="lg-hex" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stopColor="#10b981" />
        <stop offset="100%" stopColor="#00d4aa" />
      </linearGradient>
      <linearGradient id="lg-ax" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#00d4aa" />
        <stop offset="100%" stopColor="#7c4dff" />
      </linearGradient>
      <filter id="lg-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="1.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Hexagon frame — green tint */}
    <polygon
      points="32,3 57,18 57,46 32,61 7,46 7,18"
      fill="url(#lg-hex)"
      opacity="0.12"
    />
    <polygon
      points="32,3 57,18 57,46 32,61 7,46 7,18"
      fill="none"
      stroke="url(#lg-hex)"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />

    {/* Truck body */}
    <rect x="10" y="30" width="28" height="14" rx="2" fill="url(#lg-hex)" opacity="0.9" />

    {/* Truck cab */}
    <rect x="36" y="34" width="16" height="10" rx="2" fill="#10b981" opacity="0.95" />

    {/* Cab window */}
    <rect x="38" y="36" width="8" height="5" rx="1" fill="#064e3b" opacity="0.6" />

    {/* Front bumper / nose */}
    <rect x="51" y="38" width="3" height="6" rx="1" fill="#059669" />

    {/* Wheels */}
    <circle cx="18" cy="44" r="4"  fill="#064e3b" />
    <circle cx="18" cy="44" r="2"  fill="#6ee7b7" />
    <circle cx="32" cy="44" r="4"  fill="#064e3b" />
    <circle cx="32" cy="44" r="2"  fill="#6ee7b7" />
    <circle cx="46" cy="44" r="3.5" fill="#064e3b" />
    <circle cx="46" cy="44" r="1.8" fill="#6ee7b7" />

    {/* Small Axymix "AX" mark in top-left corner of hex — brand tie-in */}
    {/* A left leg */}
    <line x1="26" y1="11" x2="20" y2="25" stroke="url(#lg-ax)" strokeWidth="2" strokeLinecap="round" />
    {/* A right leg */}
    <line x1="26" y1="11" x2="32" y2="25" stroke="url(#lg-ax)" strokeWidth="2" strokeLinecap="round" />
    {/* A crossbar */}
    <line x1="18" y1="20" x2="34" y2="20" stroke="url(#lg-ax)" strokeWidth="1.5" strokeLinecap="round" />
    {/* X upper arms */}
    <line x1="18" y1="13" x2="25" y2="20" stroke="#00d4aa" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
    <line x1="34" y1="13" x2="27" y2="20" stroke="#7c4dff" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
    {/* Apex node */}
    <circle cx="26" cy="11" r="2" fill="#00d4aa" filter="url(#lg-glow)" />
  </svg>
);

export default LogisticsLogo;
