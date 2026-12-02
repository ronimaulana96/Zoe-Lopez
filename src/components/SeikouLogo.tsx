import React, { useState, useEffect } from 'react';
import { useCompanyBranding } from '../utils/companyBranding';

interface SeikouLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'light' | 'dark'; // dark = for dark background, light = for white paper/print
  overrideLogoUrl?: string | null;
  overrideDarkHeaderBg?: 'transparent' | 'white';
}

export const SeikouLogo: React.FC<SeikouLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'dark',
  overrideLogoUrl,
  overrideDarkHeaderBg,
}) => {
  const branding = useCompanyBranding();
  const [imgLoadFailed, setImgLoadFailed] = useState(false);

  const effectiveLogoUrl =
    overrideLogoUrl !== undefined
      ? overrideLogoUrl || ''
      : branding.customLogoUrl;

  const effectiveDarkBg =
    overrideDarkHeaderBg !== undefined
      ? overrideDarkHeaderBg
      : branding.darkHeaderBg;

  useEffect(() => {
    setImgLoadFailed(false);
  }, [effectiveLogoUrl]);

  const sizeMap = {
    sm: 'h-7 max-w-[140px]',
    md: 'h-10 max-w-[190px]',
    lg: 'h-14 max-w-[240px]',
    xl: 'h-20 max-w-[300px]',
  };

  if (effectiveLogoUrl && !imgLoadFailed) {
    const needsWhitePad = variant === 'dark' && effectiveDarkBg === 'white';
    return (
      <div
        className={`inline-flex items-center select-none ${
          needsWhitePad ? 'bg-white px-2.5 py-1 rounded-lg shadow-2xs' : ''
        } ${className}`}
      >
        <img
          src={effectiveLogoUrl}
          alt="Logo PT Seikou Seat Cover"
          referrerPolicy="no-referrer"
          onError={() => setImgLoadFailed(true)}
          className={`${sizeMap[size]} w-auto object-contain`}
        />
      </div>
    );
  }

  const subtextColor = variant === 'dark' ? '#f1f5f9' : '#111827';
  const stitchColor = variant === 'dark' ? '#94a3b8' : '#64748b';

  const svgHeightMap = {
    sm: 'h-7',
    md: 'h-10',
    lg: 'h-14',
    xl: 'h-20',
  };

  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      <svg
        viewBox="0 0 540 180"
        className={`${svgHeightMap[size]} w-auto object-contain overflow-visible`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient
            id="seikouGreenGradient"
            x1="50"
            y1="150"
            x2="350"
            y2="20"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#84cc16" />
            <stop offset="45%" stopColor="#76bc21" />
            <stop offset="100%" stopColor="#65a30d" />
          </linearGradient>

          <linearGradient
            id="seikouBlueGradient"
            x1="100"
            y1="140"
            x2="480"
            y2="70"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#009fe3" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>

          <filter id="subtleGlow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.15" />
          </filter>
        </defs>

        <path
          d="M 45 160 Q 140 148 220 90 Q 280 45 350 32"
          stroke={stitchColor}
          strokeWidth="2.5"
          strokeDasharray="9 6"
          fill="none"
          strokeLinecap="round"
          opacity="0.85"
        />

        <path
          d="M 200 48 Q 280 20 355 26"
          stroke={stitchColor}
          strokeWidth="2.5"
          strokeDasharray="9 6"
          fill="none"
          strokeLinecap="round"
          opacity="0.85"
        />

        <path
          d="M 75 148 C 120 120 185 58 290 28 C 330 18 360 22 355 24 C 330 30 250 48 185 88 C 145 115 110 138 75 148 Z"
          fill="url(#seikouGreenGradient)"
          filter="url(#subtleGlow)"
        />

        <path
          d="M 175 92 Q 240 50 320 28"
          stroke="#ffffff"
          strokeWidth="1.8"
          strokeDasharray="6 5"
          fill="none"
          strokeLinecap="round"
          opacity="0.9"
        />

        <text
          x="105"
          y="142"
          fill="url(#seikouBlueGradient)"
          fontFamily="'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
          fontWeight="900"
          fontStyle="italic"
          fontSize="118"
          letterSpacing="-0.03em"
        >
          Seikou
        </text>

        <text
          x="385"
          y="158"
          fill={subtextColor}
          fontFamily="'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
          fontWeight="600"
          fontSize="36"
          letterSpacing="-0.01em"
        >
          seat cover
        </text>
      </svg>
    </div>
  );
};
