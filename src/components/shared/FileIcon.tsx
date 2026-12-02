/** Small coloured tile showing the file type, like a file manager icon. */
export function FileIcon({ filename, mimeType }: { filename: string; mimeType: string }) {
  const ext = filename.includes(".") ? filename.split(".").pop()!.toUpperCase().slice(0, 4) : "FILE";
  const isImage = mimeType.startsWith("image/");
  const isPdf = mimeType === "application/pdf";
  const color = isPdf ? "#c0392b" : isImage ? "#2f7d5b" : "#2d5fa8";
  return (
    <div
      className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center text-[10px] font-bold"
      style={{ backgroundColor: `${color}14`, color }}
      aria-hidden="true"
    >
      {ext}
    </div>
  );
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
