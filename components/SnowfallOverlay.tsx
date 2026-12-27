import React from 'react';

interface SnowflakeSpec {
  left: string;
  size: number;
  fallDuration: number;
  swayDuration: number;
  delay: number;
  opacity: number;
  kind: 'crystal' | 'dot';
}

// Calm, clearly visible winter snowflakes evenly distributed across the viewport
const SNOWFLAKES: SnowflakeSpec[] = [
  { left: '2%', size: 13, fallDuration: 16, swayDuration: 5.8, delay: -2, opacity: 0.7, kind: 'crystal' },
  { left: '6%', size: 6, fallDuration: 13, swayDuration: 4.9, delay: -9, opacity: 0.75, kind: 'dot' },
  { left: '10%', size: 11, fallDuration: 18, swayDuration: 6.2, delay: -5, opacity: 0.65, kind: 'crystal' },
  { left: '14%', size: 7, fallDuration: 14.5, swayDuration: 5.1, delay: -12, opacity: 0.72, kind: 'dot' },
  { left: '18%', size: 15, fallDuration: 21, swayDuration: 6.8, delay: -4, opacity: 0.62, kind: 'crystal' },
  { left: '22%', size: 5.5, fallDuration: 12.5, swayDuration: 4.6, delay: -11, opacity: 0.7, kind: 'dot' },
  { left: '27%', size: 12, fallDuration: 17, swayDuration: 5.9, delay: -7, opacity: 0.68, kind: 'crystal' },
  { left: '31%', size: 7.5, fallDuration: 15, swayDuration: 5.2, delay: -1, opacity: 0.75, kind: 'dot' },
  { left: '35%', size: 10, fallDuration: 16.5, swayDuration: 5.5, delay: -14, opacity: 0.65, kind: 'crystal' },
  { left: '39%', size: 6, fallDuration: 13.5, swayDuration: 4.8, delay: -6, opacity: 0.72, kind: 'dot' },
  { left: '43%', size: 14, fallDuration: 20, swayDuration: 6.5, delay: -16, opacity: 0.62, kind: 'crystal' },
  { left: '47%', size: 6.5, fallDuration: 14, swayDuration: 5.0, delay: -3, opacity: 0.74, kind: 'dot' },
  { left: '51%', size: 12, fallDuration: 17.5, swayDuration: 5.7, delay: -10, opacity: 0.66, kind: 'crystal' },
  { left: '55%', size: 5.5, fallDuration: 12.8, swayDuration: 4.5, delay: -8, opacity: 0.7, kind: 'dot' },
  { left: '59%', size: 15, fallDuration: 22, swayDuration: 7.0, delay: -15, opacity: 0.6, kind: 'crystal' },
  { left: '63%', size: 7, fallDuration: 15.2, swayDuration: 5.3, delay: -4.5, opacity: 0.75, kind: 'dot' },
  { left: '67%', size: 11, fallDuration: 16.8, swayDuration: 5.6, delay: -13, opacity: 0.66, kind: 'crystal' },
  { left: '71%', size: 6, fallDuration: 13.2, swayDuration: 4.7, delay: -2.5, opacity: 0.72, kind: 'dot' },
  { left: '75%', size: 13.5, fallDuration: 19, swayDuration: 6.3, delay: -17, opacity: 0.64, kind: 'crystal' },
  { left: '79%', size: 7.5, fallDuration: 14.8, swayDuration: 5.1, delay: -7.5, opacity: 0.74, kind: 'dot' },
  { left: '83%', size: 11, fallDuration: 17.2, swayDuration: 5.8, delay: -11.5, opacity: 0.66, kind: 'crystal' },
  { left: '87%', size: 6, fallDuration: 13.8, swayDuration: 4.9, delay: -5.5, opacity: 0.72, kind: 'dot' },
  { left: '91%', size: 14, fallDuration: 20.5, swayDuration: 6.6, delay: -14.5, opacity: 0.62, kind: 'crystal' },
  { left: '95%', size: 6.5, fallDuration: 14.2, swayDuration: 5.0, delay: -9.5, opacity: 0.74, kind: 'dot' },
  { left: '98%', size: 10, fallDuration: 16, swayDuration: 5.4, delay: -3.5, opacity: 0.65, kind: 'crystal' },
  { left: '8%', size: 5, fallDuration: 12, swayDuration: 4.3, delay: -15.5, opacity: 0.68, kind: 'dot' },
  { left: '25%', size: 5, fallDuration: 12.2, swayDuration: 4.4, delay: -6.5, opacity: 0.68, kind: 'dot' },
  { left: '49%', size: 5.5, fallDuration: 13, swayDuration: 4.6, delay: -18, opacity: 0.68, kind: 'dot' },
  { left: '69%', size: 5, fallDuration: 12.4, swayDuration: 4.5, delay: -10.5, opacity: 0.68, kind: 'dot' },
  { left: '89%', size: 5.5, fallDuration: 12.6, swayDuration: 4.7, delay: -1.8, opacity: 0.68, kind: 'dot' },
];

const SnowfallOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="snowfall-overlay fixed inset-0 z-[9999] pointer-events-none overflow-hidden select-none"
    >
      {SNOWFLAKES.map((flake, idx) => (
        <span
          key={idx}
          className="snowfall-layer absolute top-0"
          style={{
            left: flake.left,
            opacity: flake.opacity,
            animation: `snowFall ${flake.fallDuration}s linear ${flake.delay}s infinite`,
          }}
        >
          <span
            className="block"
            style={{
              animation: `snowSway ${flake.swayDuration}s ease-in-out ${flake.delay * 0.6}s infinite`,
            }}
          >
            {flake.kind === 'crystal' ? (
              <svg
                width={flake.size}
                height={flake.size}
                viewBox="0 0 16 16"
                fill="none"
                className="block drop-shadow-[0_1px_1px_rgba(37,99,235,0.22)]"
              >
                <path
                  d="M8 1.2V14.8M1.2 8H14.8M3.2 3.2L12.8 12.8M12.8 3.2L3.2 12.8"
                  stroke="#60a5fa"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <path
                  d="M6.4 2.8L8 4.4L9.6 2.8M6.4 13.2L8 11.6L9.6 13.2M2.8 6.4L4.4 8L2.8 9.6M13.2 6.4L11.6 8L13.2 9.6"
                  stroke="#60a5fa"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="8" cy="8" r="1.8" fill="#dbeafe" stroke="#60a5fa" strokeWidth="0.9" />
              </svg>
            ) : (
              <span
                className="block rounded-full"
                style={{
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  background: 'radial-gradient(circle at 35% 35%, #ffffff 0%, #93c5fd 65%, #60a5fa 100%)',
                  boxShadow: '0 0 4px rgba(59, 130, 246, 0.35)',
                }}
              />
            )}
          </span>
        </span>
      ))}
    </div>
  );
};

export default React.memo(SnowfallOverlay);
