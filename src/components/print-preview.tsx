import { useEffect, useState } from "react";
import { docToHtml, getSettings, type PaperWidth, type TicketDoc, type Line } from "@/lib/print/printer";

/**
 * On-screen preview of exactly what the printer will produce.
 * Renders the same HTML the browser/PDF driver prints, inside a sandboxed
 * iframe so receipt styles never leak into the app.
 */
export function PrintPreview({ doc, paper, className }: { doc: TicketDoc; paper?: PaperWidth; className?: string }) {
  const [html, setHtml] = useState("");
  const width = paper ?? getSettings().paper;

  useEffect(() => {
    let alive = true;
    (async () => {
      const qrMap: Record<string, string> = {};
      const qrLines = doc.lines.filter((l): l is Extract<Line, { t: "qr" }> => l.t === "qr");
      if (qrLines.length) {
        try {
          const QR = await import("qrcode");
          for (const l of qrLines) qrMap[l.data] = await QR.toDataURL(l.data, { margin: 0, width: 240, errorCorrectionLevel: "M" });
        } catch { /* preview without QR */ }
      }
      if (alive) setHtml(docToHtml(doc, width, qrMap));
    })();
    return () => { alive = false; };
  }, [doc, width]);

  return (
    <div className={`rounded-lg border bg-muted/40 p-3 overflow-auto ${className ?? ""}`}>
      <div className="mx-auto bg-white shadow-sm" style={{ width: width === 58 ? 232 : 320 }}>
        <iframe
          title="Print preview"
          srcDoc={html}
          sandbox=""
          className="w-full block border-0"
          style={{ height: 620 }}
        />
      </div>
    </div>
  );
}
