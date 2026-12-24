import React, { useState } from 'react';

interface ProductVisualProps {
  src: string;
  alt: string;
  focalPosition?: string;
  zoomScale?: number;
  className?: string;
  hoverZoom?: boolean;
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  src,
  alt,
  focalPosition = '50% 25%',
  zoomScale = 1,
  className = '',
  hoverZoom = true,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-[#EAE4DA] text-[#111111] p-6 text-center select-none ${className}`}
      >
        <span className="font-editorial text-2xl tracking-[0.18em] text-[#111111]">VÉLORA</span>
        <span className="mt-2 text-xs text-[#444444] max-w-[200px] leading-relaxed">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#F5F5F5] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        style={{
          objectPosition: focalPosition,
          transform: zoomScale !== 1 ? `scale(${zoomScale})` : undefined,
        }}
        className={`h-full w-full object-cover transition-transform duration-500 ease-atelier ${
          hoverZoom ? 'group-hover:scale-[1.03]' : ''
        }`}
      />
    </div>
  );
};
