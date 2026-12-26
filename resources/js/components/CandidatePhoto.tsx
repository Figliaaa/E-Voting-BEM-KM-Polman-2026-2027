import React, { useState } from 'react';

interface CandidatePhotoProps {
    number: number;
    name: string;
    photoPath: string;
}

/** Native SVG placeholder so the booth keeps working offline (no external image host). */
const placeholderHref = (number: number) =>
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">
            <rect width="600" height="450" fill="#0F172A"/>
            <rect x="12" y="12" width="576" height="426" fill="none" stroke="#D4AF37" stroke-width="4"/>
            <text x="300" y="210" text-anchor="middle" fill="#D4AF37" font-family="Georgia, serif" font-size="64" font-weight="bold">PASLON 0${number}</text>
            <text x="300" y="270" text-anchor="middle" fill="#F8F6F0" font-family="Arial, sans-serif" font-size="22">Foto belum diunggah</text>
        </svg>`,
    );

export const CandidatePhoto: React.FC<CandidatePhotoProps> = ({ number, name, photoPath }) => {
    const fallback = placeholderHref(number);
    const [src, setSrc] = useState<string>(photoPath || fallback);

    return (
        <img
            src={src}
            alt={name}
            className="w-full h-full object-cover"
            onError={() => {
                if (src !== fallback) setSrc(fallback);
            }}
        />
    );
};
