import React from 'react';

export const GreekHeader: React.FC<{ subtitle?: string }> = ({ subtitle }) => (
    <header className="w-full border-b-2 border-[#D4AF37]/60 bg-[#0F172A] text-[#F8F6F0] py-4 px-6 shadow-md">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-serif font-bold text-lg">
                    ⚖
                </div>
                <div>
                    <p className="text-xs tracking-[0.25em] uppercase text-[#D4AF37]">
                        Komisi Pemilihan Raya • POLMAN Bandung
                    </p>
                    <h1 className="font-serif text-xl md:text-2xl font-bold tracking-wide">
                        PEMIRA PRESIDEN KM 2026–2027
                    </h1>
                </div>
            </div>
            {subtitle && (
                <span className="hidden md:inline-block px-3 py-1 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#D4AF37] text-xs font-medium">
                    {subtitle}
                </span>
            )}
        </div>
    </header>
);

export const MeanderDivider: React.FC = () => (
    <div className="w-full h-2 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-60 my-4" />
);
