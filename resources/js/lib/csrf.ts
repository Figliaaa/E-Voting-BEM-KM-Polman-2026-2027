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

/**
 * Header untuk fetch `multipart/form-data` (unggah berkas) ke route `web`.
 * `Content-Type` sengaja tidak diisi agar browser menuliskan boundary sendiri.
 */
export const csrfHeadersForUpload = (): HeadersInit => {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return {
        Accept: 'application/json',
        ...(match ? { 'X-XSRF-TOKEN': decodeURIComponent(match[1]) } : {}),
    };
};
