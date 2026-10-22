"use client";

import { useState } from "react";

// Puck custom-field UI: upload an image (to our same-origin asset route) and
// store its URL. Used for hero backgrounds, card images and carousel slides.
export function ImageField({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("Image too large (max 2 MB).");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/site-asset-upload", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok && json.url) onChange(json.url);
      else alert("Upload failed.");
    } catch {
      alert("Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" style={{ height: 72, width: "100%", objectFit: "cover", borderRadius: 8, border: "1px solid #e5e7eb" }} />
      ) : null}
      <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" onChange={onFile} disabled={busy} />
      {value ? (
        <button type="button" onClick={() => onChange("")} style={{ fontSize: 12, color: "#dc2626", textAlign: "left" }}>
          Remove image
        </button>
      ) : null}
      {busy && <span style={{ fontSize: 12 }}>Uploading…</span>}
    </div>
  );
}
