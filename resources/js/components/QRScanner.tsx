import React, { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
    onScanSuccess: (decodedText: string) => void;
    onScanError?: (errorMessage: string) => void;
    /** Naikkan nilai ini untuk memulai ulang kamera (mis. tombol "Coba Scan Ulang"). */
    resetKey?: number;
}

const ELEMENT_ID = 'ktm-qr-reader';

export const QRScanner: React.FC<QRScannerProps> = ({ onScanSuccess, onScanError, resetKey = 0 }) => {
    const onScanSuccessRef = useRef(onScanSuccess);
    const onScanErrorRef = useRef(onScanError);
    const lockedRef = useRef<boolean>(false);
    const stopRef = useRef<Promise<void>>(Promise.resolve());

    // Simpan callback terbaru di ref agar kamera tidak restart saat parent re-render.
    useEffect(() => {
        onScanSuccessRef.current = onScanSuccess;
        onScanErrorRef.current = onScanError;
    });

    useEffect(() => {
        let cancelled = false;
        const scanner = new Html5Qrcode(ELEMENT_ID);
        let startAttempt: Promise<unknown> | null = null;

        const run = async () => {
            // Tunggu pembersihan scanner sebelumnya selesai sebelum memulai lagi.
            await stopRef.current;
            if (cancelled) return;

            lockedRef.current = false;
            try {
                startAttempt = scanner.start(
                    { facingMode: 'user' },
                    { fps: 12, qrbox: { width: 250, height: 250 } },
                    (decodedText) => {
                        if (lockedRef.current) return;
                        lockedRef.current = true;
                        onScanSuccessRef.current(decodedText);
                    },
                    (err) => {
                        onScanErrorRef.current?.(err);
                    },
                );
                await startAttempt;
            } catch (err) {
                if (!cancelled) console.error('Gagal mengakses kamera:', err);
            }
        };
        void run();

        return () => {
            cancelled = true;
            stopRef.current = (async () => {
                try {
                    if (startAttempt) await startAttempt.catch(() => {});
                    if (scanner.isScanning) await scanner.stop().catch(() => {});
                } finally {
                    scanner.clear();
                }
            })();
        };
    }, [resetKey]);

    return (
        <div className="relative mx-auto w-full max-w-md rounded-2xl overflow-hidden border-4 border-[#D4AF37] bg-[#0F172A] shadow-xl">
            <div id={ELEMENT_ID} className="w-full min-h-[300px]" />
            <div className="bg-[#0F172A] text-[#F8F6F0] text-center py-2.5 text-xs tracking-wider uppercase">
                Arahkan QR Code KTM Anda ke Kamera
            </div>
        </div>
    );
};
