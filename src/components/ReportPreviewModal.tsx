import { useEffect, useRef, useState } from "react";
import {
  ITEMS,
  MEGATIENDAS_LOGO,
  calcScore,
  getScoreLevel,
  type ItemState,
} from "../data/inspectionData";
import { generateReportPdf, triggerBlobDownload } from "../utils/pdf";

export interface PreviewPayload {
  regional: string;
  tienda: string;
  fecha: string;
  hora: string;
  admin: string;
  auditor: string;
  general: string;
  items: ItemState[];
  firmaAud: string;
  firmaAdm: string;
  savedOk: boolean | null;
  autoDownload: boolean;
}

interface ReportPreviewModalProps {
  open: boolean;
  payload: PreviewPayload | null;
  onClose: () => void;
}

function getLevelBgClass(score: number): string {
  if (score >= 90) return "bg-[#1F8A4C]";
  if (score >= 75) return "bg-[#E0A100]";
  return "bg-[#C8102E]";
}

export function ReportPreviewModal({
  open,
  payload,
  onClose,
}: ReportPreviewModalProps) {
  const previewRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const pdfDataRef = useRef<{ blob: Blob; filename: string } | null>(null);
  const pdfPromiseRef = useRef<Promise<{ blob: Blob; filename: string } | null>>(
    Promise.resolve(null)
  );

  const [statusMsg, setStatusMsg] = useState("");
  const [statusOk, setStatusOk] = useState(false);
  const [waNumber, setWaNumber] = useState("");

  useEffect(() => {
    if (!open || !payload) {
      pdfDataRef.current = null;
      return;
    }

    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }

    let cancelled = false;
    pdfDataRef.current = null;
    setStatusOk(false);
    setStatusMsg("Preparando el PDF…");

    const buildPromise = (async () => {
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));
      if (cancelled || !previewRef.current) return null;

      try {
        const result = await generateReportPdf(
          previewRef.current,
          payload.tienda,
          payload.fecha
        );
        if (cancelled) return null;
        pdfDataRef.current = result;

        if (payload.autoDownload) {
          const outcome = triggerBlobDownload(result.blob, result.filename);
          setStatusOk(true);
          setStatusMsg(
            outcome === "opened"
              ? "PDF listo. Si no se abrió, toca «Descargar PDF» o «Compartir PDF»."
              : "PDF descargado. Lo encuentras en Descargas o en Archivos."
          );
        } else if (payload.savedOk === true) {
          setStatusOk(true);
          setStatusMsg("Reporte guardado en el teléfono.");
        } else if (payload.savedOk === false) {
          setStatusOk(false);
          setStatusMsg(
            "No se pudo guardar en el teléfono. Descarga el PDF para no perderlo."
          );
        } else {
          setStatusMsg("");
        }
        return result;
      } catch (err) {
        console.error("Error generating PDF:", err);
        if (!cancelled) {
          setStatusOk(false);
          setStatusMsg("No se pudo generar el PDF. Intenta de nuevo.");
        }
        return null;
      }
    })();

    pdfPromiseRef.current = buildPromise;

    return () => {
      cancelled = true;
    };
  }, [open, payload]);

  if (!open || !payload) return null;

  const score = calcScore(payload.items);
  const level = getScoreLevel(score);
  const passedCount = payload.items.filter((item) => item.v === "si").length;

  const buildSummaryText = () =>
    `*Servicios Generales*\nResumen del recorrido en tienda\nTienda: ${payload.tienda}\nFecha: ${payload.fecha}\nPuntaje: ${score}/100 (${level.text})\nAdministrador: ${payload.admin}\nAuditor: ${payload.auditor}\n\nAdjunto el PDF con el detalle y la evidencia.`;

  const ensurePdfReady = async () => {
    if (pdfDataRef.current) return pdfDataRef.current;
    setStatusOk(false);
    setStatusMsg("Preparando el PDF…");
    const awaited = await pdfPromiseRef.current;
    if (awaited) return awaited;
    if (!previewRef.current) return null;
    const generated = await generateReportPdf(
      previewRef.current,
      payload.tienda,
      payload.fecha
    );
    pdfDataRef.current = generated;
    return generated;
  };

  const handleDownloadPdf = async () => {
    try {
      const pdf = await ensurePdfReady();
      if (!pdf) {
        setStatusOk(false);
        setStatusMsg("No se pudo descargar. Intenta de nuevo.");
        return;
      }
      const outcome = triggerBlobDownload(pdf.blob, pdf.filename);
      setStatusOk(true);
      setStatusMsg(
        outcome === "opened"
          ? "PDF abierto. Usa el botón de compartir para guardarlo en Archivos."
          : "PDF descargado. Lo encuentras en Descargas o en Archivos."
      );
    } catch (err) {
      console.error("Error downloading PDF:", err);
      setStatusOk(false);
      setStatusMsg("No se pudo descargar. Intenta con «Compartir PDF».");
    }
  };

  const handleSharePdf = async () => {
    const hadPdfReady = Boolean(pdfDataRef.current);
    try {
      const pdf = hadPdfReady ? pdfDataRef.current : await ensurePdfReady();
      if (!pdf) {
        setStatusOk(false);
        setStatusMsg("No se pudo preparar el PDF. Intenta de nuevo.");
        return;
      }

      if (typeof navigator.share !== "function") {
        setStatusOk(false);
        setStatusMsg("Este navegador no permite compartir archivos. Usa Descargar PDF.");
        return;
      }

      const file = new File([pdf.blob], pdf.filename, { type: "application/pdf" });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        setStatusOk(false);
        setStatusMsg("Este navegador no permite compartir archivos. Usa Descargar PDF.");
        return;
      }

      setStatusMsg("");
      try {
        await navigator.share({
          files: [file],
          title: pdf.filename,
          text: buildSummaryText(),
        });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        if (err instanceof Error && err.name === "NotAllowedError" && !hadPdfReady) {
          setStatusOk(true);
          setStatusMsg("PDF listo. Toca «Compartir PDF» una vez más para abrir el menú.");
          return;
        }
        // Fallback: some Android/iOS share targets reject combining files with text/title
        try {
          await navigator.share({ files: [file] });
        } catch (fallbackErr) {
          if (fallbackErr instanceof Error && fallbackErr.name === "AbortError") {
            return;
          }
          console.error("Error sharing PDF:", fallbackErr);
          setStatusOk(false);
          setStatusMsg("No se pudo compartir aquí. Usa Descargar PDF.");
        }
      }
    } catch (err) {
      console.error("Error preparing PDF to share:", err);
      setStatusOk(false);
      setStatusMsg("No se pudo compartir aquí. Usa Descargar PDF.");
    }
  };

  const cleanDigits = waNumber.replace(/\D/g, "");
  const formattedWaNum = cleanDigits.length === 10 ? `57${cleanDigits}` : cleanDigits;
  const waHref =
    formattedWaNum.length >= 11
      ? `https://wa.me/${formattedWaNum}?text=${encodeURIComponent(buildSummaryText())}`
      : null;

  const handleInvalidWaClick = () => {
    setStatusOk(false);
    setStatusMsg("Escribe un número de WhatsApp válido (10 dígitos).");
  };

  return (
    <div
      className="fixed inset-0 z-20 max-w-[430px] mx-auto bg-[#F3F5F9] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Reporte guardado"
    >
      <div className="safe-top-modal flex justify-between items-center px-3 pb-2.5 bg-white border-b border-[#DCE2EC] font-bold text-[16px]">
        <button
          type="button"
          onClick={onClose}
          className="text-[14px] text-[#D71920] underline bg-transparent border-0 cursor-pointer p-0"
        >
          ‹ Editar
        </button>
        <span className="font-cond text-[18px]">Reporte guardado</span>
        <span className="w-[50px]" />
      </div>

      <div ref={bodyRef} className="safe-bottom-modal flex-1 overflow-y-auto px-2.5">
        <div ref={previewRef} id="prev" className="pt-3.5">
          <div>
            <div className="relative bg-[#0B3A82] text-white border-b-4 border-[#D71920] p-3 rounded-t-[10px]">
              <img
                src={MEGATIENDAS_LOGO}
                alt="Megatiendas"
                className="absolute top-2.5 right-2.5 h-10 bg-white rounded-md py-0.5 px-[5px]"
              />
              <h3 className="font-cond text-[20px] font-bold m-0 leading-[1.1] pr-[78px]">
                Servicios Generales
              </h3>
              <p className="m-0 mt-0.5 text-[12px] opacity-85 pr-[78px]">
                Resumen del recorrido en tienda
              </p>
              <div className="text-[12.5px] opacity-90 mt-1 grid grid-cols-2 gap-x-2.5 gap-y-0.5">
                <span>
                  <b>Tienda:</b> {payload.tienda}
                </span>
                <span>
                  <b>Regional:</b> {payload.regional}
                </span>
                <span>
                  <b>Fecha:</b> {payload.fecha} {payload.hora}
                </span>
                <span>
                  <b>Admin:</b> {payload.admin}
                </span>
                <span>
                  <b>Auditor:</b> {payload.auditor}
                </span>
              </div>
            </div>

            <div
              className={`text-white rounded-b-[10px] py-2.5 px-3 flex items-center gap-3 ${getLevelBgClass(
                score
              )}`}
            >
              <div className="font-cond font-extrabold text-[46px] leading-[0.9]">
                {score}
                <small className="text-[18px] opacity-75">/100</small>
              </div>
              <div className="text-[15px] font-semibold leading-[1.25]">
                {level.text}
                <div className="text-[12px] font-normal opacity-90 mt-1">
                  {passedCount} de {ITEMS.length} puntos cumplen
                </div>
              </div>
            </div>
          </div>

          {payload.items.map((itemState, idx) => {
            const def = ITEMS[idx];
            const ok = itemState.v === "si";
            return (
              <div
                key={idx}
                className="bg-white border border-[#DCE2EC] rounded-lg mt-[7px] overflow-hidden"
              >
                <div className="flex gap-2 py-2 px-2.5 items-start text-[14px]">
                  <div className="font-cond font-extrabold text-[22px] leading-none text-[#D71920] min-w-[22px]">
                    {idx + 1}
                  </div>
                  <div className="font-semibold flex-1">{def.t}</div>
                  <span
                    className={`text-[12px] font-bold rounded-md py-[1px] px-[7px] text-white whitespace-nowrap ml-auto ${
                      ok ? "bg-[#1F8A4C]" : "bg-[#C8102E]"
                    }`}
                  >
                    {ok ? `✓ ${def.w}/${def.w}` : `✗ 0/${def.w}`}
                  </span>
                </div>
                {itemState.obs && (
                  <div className="text-[13px] text-[#6B6363] px-2.5 pb-2 whitespace-pre-wrap">
                    {itemState.obs}
                  </div>
                )}
                {itemState.foto && (
                  <img
                    src={itemState.foto}
                    alt={`Foto punto ${idx + 1}`}
                    className="block w-full max-h-[210px] object-cover border-t border-[#DCE2EC]"
                  />
                )}
              </div>
            );
          })}

          {payload.general.trim() && (
            <div className="bg-white border border-[#DCE2EC] rounded-lg mt-[7px] overflow-hidden">
              <div className="flex gap-2 py-2 px-2.5 items-start text-[14px]">
                <b>Observación general</b>
              </div>
              <div className="text-[13px] text-[#6B6363] px-2.5 pb-2 whitespace-pre-wrap">
                {payload.general.trim()}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 mt-2.5">
            <div className="bg-white border border-[#DCE2EC] rounded-[10px] p-1.5 text-center text-[12px]">
              <img
                src={payload.firmaAud}
                alt="Firma auditor"
                className="w-full h-[56px] object-contain border-b border-[#1E1A1A] mb-1"
              />
              Auditor
              <br />
              <b>{payload.auditor}</b>
            </div>
            <div className="bg-white border border-[#DCE2EC] rounded-[10px] p-1.5 text-center text-[12px]">
              <img
                src={payload.firmaAdm}
                alt="Firma administrador"
                className="w-full h-[56px] object-contain border-b border-[#1E1A1A] mb-1"
              />
              Administrador
              <br />
              <b>{payload.admin}</b>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#DCE2EC] rounded-xl p-3 mt-3">
          <div className="font-cond font-bold text-[17px] text-[#0B3A82]">
            1. Descarga o comparte el PDF
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="block w-full font-bold text-[15px] p-3 rounded-[10px] border-0 cursor-pointer mt-2.5 bg-[#D71920] text-white"
            >
              Descargar PDF
            </button>
            <button
              type="button"
              onClick={handleSharePdf}
              className="block w-full font-bold text-[15px] p-3 rounded-[10px] border-0 cursor-pointer mt-2.5 bg-[#0B3A82] text-white"
            >
              Compartir PDF
            </button>
          </div>
          <p className="text-[12px] text-[#6B6363] mt-1.5 mb-0">
            Compartir abre el menú del teléfono con el PDF adjunto, sin descargarlo.
          </p>

          <div className="font-cond font-bold text-[17px] text-[#0B3A82] mt-[18px]">
            2. Envíalo por WhatsApp
          </div>
          <label
            className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
            htmlFor="wa-input"
          >
            Número del destinatario
          </label>
          <input
            id="wa-input"
            type="tel"
            inputMode="tel"
            value={waNumber}
            onChange={(e) => setWaNumber(e.target.value)}
            placeholder="300 123 4567"
            className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A]"
          />
          {waHref ? (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full text-center no-underline font-bold text-[15px] p-3 rounded-[10px] border-0 cursor-pointer mt-2 bg-[#1F8A4C] text-white"
            >
              Abrir chat de WhatsApp
            </a>
          ) : (
            <button
              type="button"
              onClick={handleInvalidWaClick}
              className="block w-full font-bold text-[15px] p-3 rounded-[10px] border-0 cursor-pointer mt-2 bg-[#1F8A4C] text-white"
            >
              Abrir chat de WhatsApp
            </button>
          )}
          <p className="text-[12px] text-[#6B6363] mt-1.5 mb-0">
            Se abre el chat con ese número y el resumen escrito. Adjunta el PDF con el
            clip 📎.
          </p>

          {statusMsg && (
            <div
              className={`text-[14px] mt-2 min-h-[1em] ${
                statusOk ? "text-[#1F8A4C]" : "text-[#C8102E]"
              }`}
            >
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
