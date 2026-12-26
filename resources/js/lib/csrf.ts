/**
 * Header untuk fetch JSON ke route `web` (yang diproteksi CSRF).
 * Membaca cookie `XSRF-TOKEN` lalu mengirimnya kembali lewat `X-XSRF-TOKEN`.
 */
export const csrfHeaders = (): HeadersInit => {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(match ? { 'X-XSRF-TOKEN': decodeURIComponent(match[1]) } : {}),
    };
};
