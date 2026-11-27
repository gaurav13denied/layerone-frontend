"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { api, apiFetch, downloadFile } from "@/lib/api";
import { Banner, fmtStamp } from "./shared";

export interface PoFile { name: string; mimeType: string; size: number; uploadedAt: string }

/** What the server takes: it decides the type from the file's contents. */
export const PO_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";
const MAX_BYTES = 5 * 1024 * 1024;

/** A quick check before sending; the server checks again. '' when the file can go. */
export function poFileProblem(file: File) {
  if (file.size > MAX_BYTES) return `"${file.name}" is ${fileSize(file.size)}. Files can be at most 5 MB.`;
  if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name) && !/^(application\/pdf|image\/(png|jpeg|webp))$/.test(file.type)) {
    return "Only PDF, PNG, JPG or WEBP files can be uploaded.";
  }
  return "";
}

export function uploadPoFile(orderId: string, file: File) {
  const body = new FormData();
  body.append("file", file);
  return apiFetch(`/orders/${orderId}/po-file`, { method: "POST", body });
}

export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function Paperclip({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.5a1.7 1.7 0 0 1-2.4-2.4L15.4 7.4" />
    </svg>
  );
}

/** The client's PO photo or PDF on an order: everyone downloads, the owner and manager change it. */
export function PoFileSection({ orderId, file, canEdit, onChanged }: {
  orderId: string; file: PoFile | null; canEdit: boolean; onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function act(label: string, run: () => Promise<unknown>, changes = true) {
    setError("");
    setBusy(label);
    try {
      await run();
      if (changes) onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  function pick(chosen: File | undefined) {
    if (input.current) input.current.value = ""; // the same file can be picked again
    if (!chosen) return;
    const problem = poFileProblem(chosen);
    if (problem) return setError(problem);
    void act("upload", () => uploadPoFile(orderId, chosen));
  }

  return (
    <section>
      <h3 className="font-semibold text-[14px] mb-2">PO file</h3>
      <input ref={input} type="file" className="hidden" accept={PO_ACCEPT} aria-label="PO file" onChange={(e) => pick(e.target.files?.[0])} />
      {file ? (
        <div className="rounded-lg border border-line flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
          <span className="chip !w-8 !h-8"><Paperclip size={16} /></span>
          <div className="min-w-0 flex-1 basis-40">
            <div className="text-[13.5px] font-medium truncate" title={file.name}>{file.name}</div>
            <div className="text-[12px] text-mut">{file.mimeType === "application/pdf" ? "PDF" : "Image"} · {fileSize(file.size)} · added {fmtStamp(file.uploadedAt)}</div>
          </div>
          <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => act("download", () => downloadFile(`/orders/${orderId}/po-file`, file.name), false)}>
            {busy === "download" ? "Downloading…" : "Download"}
          </button>
          {canEdit && (
            <>
              <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => input.current?.click()}>{busy === "upload" ? "Uploading…" : "Replace"}</button>
              <button className="btn btn-ghost btn-sm !text-urgfg" disabled={!!busy}
                onClick={() => { if (confirm(`Remove "${file.name}" from this order? The file is deleted for good.`)) void act("remove", () => api(`/orders/${orderId}/po-file`, { method: "DELETE" })); }}>
                {busy === "remove" ? "Removing…" : "Remove"}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-line px-4 py-4 flex flex-wrap items-center justify-center gap-3 text-center">
          <p className="text-[13px] text-mut">{canEdit ? "Attach the client's PO as a photo or PDF, up to 5 MB." : "No PO file attached."}</p>
          {canEdit && (
            <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => input.current?.click()}>
              <Icon name="plus" size={14} />{busy ? "Uploading…" : "Upload PO file"}
            </button>
          )}
        </div>
      )}
      {error && <div className="mt-2"><Banner text={error} /></div>}
    </section>
  );
}
