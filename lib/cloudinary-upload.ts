// Browser upload to Cloudinary with the unsigned preset, for the Updates
// editor. Same preset and endpoint as the admin product/category forms.
// Returns the plain secure_url: lib/updates/image-url.ts adds the size,
// quality and format (HEIC etc. → JPG) when the image is shown or emailed.

/** For the file picker. HEIC/HEIF listed explicitly: some browsers don't count them as image/*. */
export const IMAGE_ACCEPT = "image/*,.heic,.heif";

/** Cloudinary's per-image limit on the free plan. Raise it if the plan changes. */
const MAX_BYTES = 10 * 1024 * 1024;

const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|avif|heic|heif|tiff?|bmp)$/i;

/** Browsers often leave file.type empty for HEIC, so the extension counts too. */
function looksLikeImage(file: File): boolean {
  return file.type.startsWith("image/") || IMAGE_EXTENSION.test(file.name);
}

/** Cloudinary's own reason (e.g. "Invalid image file"), if the response has one. */
function cloudinaryReason(responseText: string): string | null {
  try {
    const message = JSON.parse(responseText)?.error?.message;
    return typeof message === "string" && message ? message.slice(0, 200) : null;
  } catch {
    return null;
  }
}

export function uploadToCloudinary(
  file: File,
  onProgress: (pct: number) => void,
  folder = "updates",
): Promise<{ url: string } | { error: string }> {
  return new Promise((resolve) => {
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !uploadPreset) {
      resolve({ error: "Image uploads aren't configured (Cloudinary env vars missing)." });
      return;
    }
    if (!looksLikeImage(file)) {
      resolve({ error: `"${file.name}" isn't an image.` });
      return;
    }
    if (file.size > MAX_BYTES) {
      const mb = (file.size / 1024 / 1024).toFixed(1);
      resolve({ error: `"${file.name}" is ${mb} MB. Images must be 10 MB or smaller.` });
      return;
    }

    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", uploadPreset);
    body.append("folder", folder);

    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status === 200) {
        try {
          const url = JSON.parse(xhr.responseText).secure_url;
          if (typeof url === "string") return resolve({ url });
        } catch {
          /* fall through */
        }
      }
      const reason = cloudinaryReason(xhr.responseText);
      console.error("Cloudinary upload failed", xhr.status, reason);
      resolve({
        error: reason
          ? `Upload of "${file.name}" was refused: ${reason}`
          : "Upload failed. Check your connection and try again.",
      });
    };
    xhr.onerror = () => resolve({ error: "Upload failed. Check your connection and try again." });
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`);
    xhr.send(body);
  });
}
