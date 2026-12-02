import { renderMarkdown } from "@/lib/markdown";

export const LETTERHEAD_LOGO = "/nzcc-ws-logo-black.png";
export const LETTERHEAD_FOOTER = "New Zealand College of Chiropractic · nzcc.ac.nz";

/**
 * A letter on NZCC letterhead: logo and green rule at the top, college footer at the bottom.
 * Pass either Markdown or HTML that has already been rendered (e.g. a preview with highlights).
 */
export function Letterhead({ markdown, html, title }: { markdown?: string; html?: string; title?: string | null }) {
  const body = html ?? renderMarkdown(markdown ?? "");
  return (
    <div className="bg-white rounded-lg overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.08)", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
      <div className="px-6 sm:px-10 pt-7 pb-4 flex items-end justify-between gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LETTERHEAD_LOGO} alt="New Zealand College of Chiropractic" width={180} height={61} className="w-36 sm:w-44 h-auto" />
        <span className="text-[10px] font-semibold uppercase tracking-widest text-right" style={{ color: "#00733F" }}>Admissions</span>
      </div>
      <div className="mx-6 sm:mx-10" style={{ height: 3, backgroundColor: "#00733F" }} aria-hidden="true" />
      <div className="px-6 sm:px-10 py-6" style={{ color: "#222", fontSize: 14.5, lineHeight: 1.65 }}>
        {title && <p className="sr-only">{title}</p>}
        <div dangerouslySetInnerHTML={{ __html: body || '<p style="color:#aaa;">Nothing to show yet.</p>' }} />
      </div>
      <div className="px-6 sm:px-10 py-3 text-[11px] text-center" style={{ color: "#777", borderTop: "1px solid rgba(0,0,0,0.06)", backgroundColor: "#FAFAF8" }}>
        {LETTERHEAD_FOOTER}
      </div>
    </div>
  );
}
