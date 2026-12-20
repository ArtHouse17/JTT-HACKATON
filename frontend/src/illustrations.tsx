interface SparkProps {
  x: number
  y: number
  r: number
  color?: string
}

function Spark({ x, y, r, color = '#d8fa85' }: SparkProps) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${r})`}
      d="M0 -1Q.09 -.09 1 0Q.09 .09 0 1Q-.09 .09 -1 0Q-.09 -.09 0 -1Z"
      fill={color}
    />
  )
}

function Plane() {
  return (
    <g stroke="#211e39" strokeWidth="3.5" strokeLinejoin="round">
      <path d="M107 98 86 120 83 160 137 109Z" fill="#edeaff" />
      <path d="M107 98 86 120 83 160Z" fill="#aaa0ed" />
      <path d="M0 91 210 0 107 98Z" fill="#d8fa85" />
      <path d="M107 98 210 0 135 157Z" fill="#fcfbff" />
    </g>
  )
}

export function WelcomeArt() {
  return (
    <svg className="welcome-art" viewBox="0 0 350 350" aria-hidden="true">
      <circle cx="175" cy="175" r="159" fill="none" stroke="#9176e8" />
      <circle cx="175" cy="175" r="113" fill="none" stroke="#ad97f9" />
      <circle cx="44" cy="85" r="8" fill="#f6a8b7" />
      <circle cx="178" cy="288" r="5" fill="white" />
      <Spark x={94} y={80} r={16} />
      <Spark x={309} y={241} r={17} />
      <Spark x={253} y={88} r={8} color="white" />
      <g transform="translate(62 97)"><Plane /></g>
      <circle cx="280" cy="58" r="29" fill="#ffdccb" />
      <circle cx="51" cy="281" r="29" fill="#d1f0ea" />
      <g textAnchor="middle" fontSize="26" fontWeight="700">
        <text x="280" y="68" fill="#994020">M</text>
        <text x="51" y="291" fill="#10625c">L</text>
      </g>
    </svg>
  )
}

export function InviteArt() {
  return (
    <svg className="invite-art" viewBox="0 0 420 213" aria-hidden="true">
      <ellipse cx="213" cy="106" rx="176" ry="64" transform="rotate(-16 213 106)" fill="none" stroke="#a789ff" strokeWidth="1.2" />
      <circle cx="363" cy="34" r="7" fill="#d8fa85" />
      <circle cx="88" cy="185" r="5" fill="#ffb9bd" />
      <Spark x={117} y={60} r={15} />
      <Spark x={292} y={161} r={16} color="#f6a8b7" />
      <Spark x={337} y={118} r={7} color="white" />
      <g transform="translate(122 38) scale(.835)"><Plane /></g>
    </svg>
  )
}
