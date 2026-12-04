// How Updates images are served, shared by the editor (browser) and the email
// renderer (server), so the thumbnail shows exactly what subscribers get.
//
// Cloudinary keeps the file as uploaded. iPhone photos are HEIC, and HEIC,
// WebP, AVIF and TIFF don't display in many inboxes (or, for HEIC, in Chrome).
// So any format other than JPG, PNG or GIF is delivered as JPG: Cloudinary
// converts on the fly when the URL's extension changes. No f_auto, because
// it can pick WebP/AVIF, which some desktop mail clients can't show.

const SAFE_FORMAT = /\.(jpe?g|png|gif)$/i;

/**
 * Cloudinary delivery URL: resized to 2× the display width (sharp on retina),
 * quality auto, and in a format every inbox and browser can show.
 * Non-Cloudinary URLs are returned unchanged.
 */
export function deliveryImageUrl(url: string, displayWidth: number): string {
  try {
    const u = new URL(url);
    if (u.hostname !== "res.cloudinary.com" || !u.pathname.includes("/image/upload/")) return url;
    u.pathname = u.pathname.replace("/image/upload/", `/image/upload/c_limit,w_${displayWidth * 2},q_auto/`);
    if (!SAFE_FORMAT.test(u.pathname)) {
      // Swap the extension (e.g. .heic → .jpg), or add one if there is none.
      u.pathname = u.pathname.replace(/(\.[a-z0-9]+)?$/i, ".jpg");
    }
    return u.toString();
  } catch {
    return url;
  }
}
