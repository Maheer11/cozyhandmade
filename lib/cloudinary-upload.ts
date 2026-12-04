// Browser upload to Cloudinary with the unsigned preset, for the Updates
// editor. Same preset and endpoint as the admin product/category forms.
// Returns the plain secure_url: the email renderer adds the size/quality
// transformation itself (lib/updates/render.ts), so no f_auto is baked in.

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
    if (!file.type.startsWith("image/")) {
      resolve({ error: "That file isn't an image." });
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
      console.error("Cloudinary upload failed", xhr.status);
      resolve({ error: "Upload failed. Check your connection and try again." });
    };
    xhr.onerror = () => resolve({ error: "Upload failed. Check your connection and try again." });
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`);
    xhr.send(body);
  });
}
