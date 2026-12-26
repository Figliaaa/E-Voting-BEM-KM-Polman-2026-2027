import React, { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onScanError?: (errorMessage: string) => void;
}

export const QRScanner: React.FC<QRScannerProps> = ({ onScanSuccess, onScanError }) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lockedRef = useRef<boolean>(false);

  useEffect(() => {
    const elementId = 'ktm-qr-reader';
    const html5QrCode = new Html5Qrcode(elementId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'user' },
        { fps: 12, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (lockedRef.current) return;
          lockedRef.current = true;
          onScanSuccess(decodedText);
        },
        (err) => {
          if (onScanError) onScanError(err);
        }
      )
      .catch((err) => {
        console.error('Gagal mengakses kamera:', err);
      });

    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [onScanSuccess, onScanError]);

  return (
    <div className="relative mx-auto w-full max-w-md rounded-2xl overflow-hidden border-4 border-[#D4AF37] bg-[#0F172A] shadow-xl">
      <div id="ktm-qr-reader" className="w-full min-h-[300px]" />
      <div className="bg-[#0F172A] text-[#F8F6F0] text-center py-2.5 text-xs tracking-wider uppercase">
        Arahkan QR Code KTM Anda ke Kamera
      </div>
    </div>
  );
};