import type { DocumentSummary } from "@virallens/shared";

const styles = {
  ready: "border-emerald-200 bg-emerald-50 text-emerald-700",
  processing: "border-sky-200 bg-sky-50 text-sky-700",
  updating: "border-amber-200 bg-amber-50 text-amber-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
};
const dots = { ready: "bg-emerald-500", processing: "bg-sky-500", updating: "bg-amber-500", failed: "bg-rose-500" };
const labels = { ready: "Ready", processing: "Processing", updating: "Updating", failed: "Failed" };

export function StatusPill({ doc }: { doc: DocumentSummary }) {
  const kind = doc.status === "ready" && doc.updating ? "updating" : doc.status;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles[kind]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dots[kind]} ${kind === "processing" || kind === "updating" ? "animate-pulse" : ""}`} />
      {labels[kind]}
    </span>
  );
}
