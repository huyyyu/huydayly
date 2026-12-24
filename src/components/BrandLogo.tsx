import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * Redrawn vector Brand Logo matching the attached "SỐ HÓA VẬT LÝ" identity
 * with 100% transparent background so it blends seamlessly with any header surface.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '' }) => (
  <div className={`inline-flex items-center gap-3 sm:gap-3.5 select-none ${className}`}>
    {/* Open Book + Atom + Oscillation Wave + Gold Star Vector Mark */}
    <svg
      viewBox="0 0 112 98"
      className="w-11 h-10 sm:w-[54px] sm:h-[48px] shrink-0 overflow-visible"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        {/* True-alpha knockout mask so the header background shines cleanly through overlaps */}
        <mask id="physdoc-logo-book-mask">
          <rect x="0" y="0" width="112" height="98" fill="white" />
          {/* Knockout around top & bottom of the vertical atom orbit */}
          <ellipse cx="56" cy="43.5" rx="12.5" ry="34" stroke="black" strokeWidth="9.5" fill="none" />
          {/* Knockout around left & right oscillation waveform crossing the book edges */}
          <path
            d="M 2 43.5 L 15 43.5 C 17 43.5 18.2 34 20.5 34 C 22.8 34 24.2 52.5 26.5 52.5 C 28.8 52.5 30 43.5 32 43.5 L 36 43.5"
            stroke="black"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 76 43.5 L 80 43.5 C 82 43.5 83.2 34 85.5 34 C 87.8 34 89.2 52.5 91.5 52.5 C 93.8 52.5 95 43.5 97 43.5 L 110 43.5"
            stroke="black"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </mask>
      </defs>

      {/* Open Book (Crimson #8F2222) with transparent inner pages */}
      <g mask="url(#physdoc-logo-book-mask)">
        {/* Thick solid lower cover base + central curved spine */}
        <path
          d="M 6.5 76.5 L 6.5 84.5 C 6.5 86.4 8 87.8 9.8 87.8 L 43.5 87.8 C 47.8 87.8 50.2 92 56 92 C 61.8 92 64.2 87.8 68.5 87.8 L 102.2 87.8 C 104 87.8 105.5 86.4 105.5 84.5 L 105.5 76.5 L 101.8 76.5 L 101.8 81.2 C 88 81.2 71.5 81.5 56 85.2 C 40.5 81.5 24 81.2 10.2 81.2 L 10.2 76.5 Z"
          fill="#8F2222"
        />

        {/* Outer stepped hardcover side walls (left & right) */}
        <path
          d="M 8.2 78 L 8.2 26.5 C 8.2 25.3 9.1 24.4 10.3 24.4 L 12.2 24.4"
          stroke="#8F2222"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 103.8 78 L 103.8 26.5 C 103.8 25.3 102.9 24.4 101.7 24.4 L 99.8 24.4"
          stroke="#8F2222"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Middle stepped stacked page walls (left & right) */}
        <path
          d="M 12.6 77.5 L 12.6 20.5 C 12.6 19.4 13.4 18.6 14.5 18.6 L 16.5 18.6"
          stroke="#8F2222"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 99.4 77.5 L 99.4 20.5 C 99.4 19.4 98.6 18.6 97.5 18.6 L 95.5 18.6"
          stroke="#8F2222"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Innermost open spread pages outline */}
        <path
          d="M 56 81.8 C 43 75.5 28 74.2 17.5 74.2 L 17.5 13.6 C 28.5 13.6 42.5 15.2 56 22 C 69.5 15.2 83.5 13.6 94.5 13.6 L 94.5 74.2 C 84 74.2 69 75.5 56 81.8 Z"
          stroke="#8F2222"
          strokeWidth="3.2"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Crisp short center spine vertical crease */}
        <line
          x1="56"
          y1="75.5"
          x2="56"
          y2="82.5"
          stroke="#8F2222"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>

      {/* Left & Right Oscillation Waveforms (Forest Green #174029) */}
      <path
        d="M 6.5 43.5 L 15 43.5 C 17 43.5 18.2 34 20.5 34 C 22.8 34 24.2 52.5 26.5 52.5 C 28.8 52.5 30 43.5 32 43.5 L 35.2 43.5"
        stroke="#174029"
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 76.8 43.5 L 80 43.5 C 82 43.5 83.2 34 85.5 34 C 87.8 34 89.2 52.5 91.5 52.5 C 93.8 52.5 95 43.5 97 43.5 L 105.5 43.5"
        stroke="#174029"
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 3-Orbit Physics Atom (Forest Green #174029) */}
      <ellipse
        cx="56"
        cy="43.5"
        rx="12.5"
        ry="34"
        stroke="#174029"
        strokeWidth="3.4"
      />
      <ellipse
        cx="56"
        cy="43.5"
        rx="12.5"
        ry="34"
        transform="rotate(60 56 43.5)"
        stroke="#174029"
        strokeWidth="3.4"
      />
      <ellipse
        cx="56"
        cy="43.5"
        rx="12.5"
        ry="34"
        transform="rotate(-60 56 43.5)"
        stroke="#174029"
        strokeWidth="3.4"
      />

      {/* Center 5-Pointed Gold Star (#E8A825) */}
      <polygon
        points="56,35 58.12,40.59 64.18,40.84 59.42,44.61 61.05,50.46 56,47.1 50.95,50.46 52.58,44.61 47.82,40.84 53.88,40.59"
        fill="#E8A825"
      />
    </svg>

    {/* Vertical Warm Taupe Divider */}
    <span
      aria-hidden="true"
      className="w-[1.5px] h-9 sm:h-11 bg-[#BFA992] shrink-0 rounded-full"
    />

    {/* Wordmark Typography matching the attached identity */}
    <div className="flex flex-col justify-center text-left">
      <span className="text-[19px] sm:text-[24px] font-black tracking-[-0.01em] text-[#174029] group-hover:text-[#0F2C1C] transition-colors leading-none uppercase">
        SỐ HÓA VẬT LÝ
      </span>
      <span className="text-[9px] sm:text-[11px] font-bold tracking-[0.075em] text-[#8F2222] leading-none uppercase mt-1.5">
        HỆ THỐNG PHỤC HỒI TÀI LIỆU
      </span>
    </div>
  </div>
);
