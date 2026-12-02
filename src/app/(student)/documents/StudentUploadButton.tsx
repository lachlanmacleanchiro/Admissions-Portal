"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { UploadProgress } from "@/components/ui/UploadProgress";
import { uploadWithProgress } from "@/lib/uploadWithProgress";

export interface UploadTypeOption {
  value: string;
  label: string;
  accept: string;
  typeHint: string;
}

/** "+ Upload" button that opens a modal, matching the admin file browser. */
export function StudentUploadButton({ options, defaultType }: { options: UploadTypeOption[]; defaultType: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [documentType, setDocumentType] = useState(defaultType);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const isLoading = progress !== null;
  const option = options.find((o) => o.value === documentType) ?? options[options.length - 1];
  const needsName = option.value === "GENERAL";

  function open() {
    setDocumentType(defaultType);
    setIsOpen(true);
  }

  function close() {
    if (isLoading) return;
    setIsOpen(false);
    setFile(null);
    setName("");
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    if (needsName && !name.trim()) {
      setError("Give this document a name so the admissions team knows what it is.");
      return;
    }
    setProgress(0);
    setError("");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("documentType", option.value);
    if (needsName) formData.append("name", name.trim());
    const res = await uploadWithProgress<{ error?: string }>("/api/student/documents", formData, setProgress);
    setProgress(null);
    if (!res.ok) {
      setError(res.data?.error ?? "The upload didn't work. Check your connection and try again.");
      return;
    }
    close();
    router.refresh();
  }

  return (
    <>
      <Button onClick={open}>+ Upload</Button>

      <Modal isOpen={isOpen} onClose={close} title="Upload a document" size="md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="student-doc-type" className="text-sm font-semibold text-text">What is it?</label>
            <select
              id="student-doc-type"
              value={option.value}
              onChange={(e) => setDocumentType(e.target.value)}
              disabled={isLoading}
              className="w-full px-4 py-2.5 rounded-lg text-sm text-text focus:outline-none"
              style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
            >
              {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          {needsName && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="student-doc-name" className="text-sm font-semibold text-text">Name</label>
              <input
                id="student-doc-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                disabled={isLoading}
                placeholder="e.g. Police check"
                className="w-full px-4 py-2.5 rounded-lg text-sm text-text focus:outline-none"
                style={{ backgroundColor: "#F8F8F6", border: "1.5px solid rgba(0,0,0,0.1)" }}
              />
            </div>
          )}

          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = e.dataTransfer.files[0];
              if (dropped) setFile(dropped);
            }}
            className="p-6 text-center rounded-xl transition-colors"
            style={{
              border: `2px dashed ${isDragging ? "#114E3B" : "rgba(0,0,0,0.12)"}`,
              backgroundColor: isDragging ? "rgba(17,78,59,0.04)" : "#F8F8F6",
            }}
          >
            <input
              ref={inputRef}
              type="file"
              id="student-doc-upload"
              className="hidden"
              disabled={isLoading}
              accept={option.accept}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {isLoading ? (
              <UploadProgress progress={progress} fileName={file?.name} processingLabel="Saving…" />
            ) : (
              <label htmlFor="student-doc-upload" className="cursor-pointer flex flex-col items-center gap-1.5">
                <svg className="w-7 h-7 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <span className="text-sm font-medium text-text break-all">{file ? file.name : "Choose a file or drag it here"}</span>
                <span className="text-xs text-text-light">{option.typeHint} · Max 10MB</span>
              </label>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-red-flag">{error}</p>}

          <div className="flex gap-3 justify-end">
            <Button type="button" variant="ghost" onClick={close} disabled={isLoading}>Cancel</Button>
            <Button type="submit" isLoading={isLoading} disabled={!file || (needsName && !name.trim())}>Upload</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
