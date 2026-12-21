import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ConfirmModal } from "./components/ConfirmModal";
import { HistoryModal } from "./components/HistoryModal";
import {
  ReportPreviewModal,
  type PreviewPayload,
} from "./components/ReportPreviewModal";
import { SignaturePad, type SignaturePadHandle } from "./components/SignaturePad";
import {
  ITEMS,
  MEGATIENDAS_LOGO,
  REGIONALES,
  calcScore,
  compressImage,
  createInitialItems,
  getCurrentTime,
  getScoreLevel,
  getTodayDate,
  normalizeText,
  type ItemState,
  type SavedReport,
} from "./data/inspectionData";
import { deleteReport, getAllReports, saveReport } from "./utils/db";

const WIDTH_BY_SCORE: Record<number, string> = {
  0: "w-0",
  10: "w-[10%]",
  20: "w-[20%]",
  30: "w-[30%]",
  40: "w-[40%]",
  50: "w-[50%]",
  60: "w-[60%]",
  70: "w-[70%]",
  80: "w-[80%]",
  90: "w-[90%]",
  100: "w-full",
};

function getScoreBarBgClass(score: number, reviewedCount: number): string {
  if (reviewedCount === 0) return "bg-[#1F8A4C]";
  if (score >= 90) return "bg-[#1F8A4C]";
  if (score >= 75) return "bg-[#E0A100]";
  return "bg-[#C8102E]";
}

function getLightBgClass(score: number, reviewedCount: number): string {
  if (reviewedCount === 0) return "bg-[#555555]";
  if (score >= 90) return "bg-[#1F8A4C]";
  if (score >= 75) return "bg-[#E0A100]";
  return "bg-[#C8102E]";
}

export default function App() {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [regional, setRegional] = useState("");
  const [tiendaSel, setTiendaSel] = useState("");
  const [tiendaOtra, setTiendaOtra] = useState("");
  const [fecha, setFecha] = useState(() => getTodayDate());
  const [hora, setHora] = useState(() => getCurrentTime());
  const [admin, setAdmin] = useState("");
  const [auditor, setAuditor] = useState("");
  const [general, setGeneral] = useState("");
  const [items, setItems] = useState<ItemState[]>(() => createInitialItems());
  const [errorMsg, setErrorMsg] = useState("");

  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPayload, setPreviewPayload] = useState<PreviewPayload | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>({
    open: false,
    message: "",
    confirmLabel: "Confirmar",
    onConfirm: () => {},
  });

  const sigAudRef = useRef<SignaturePadHandle | null>(null);
  const sigAdmRef = useRef<SignaturePadHandle | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  const refreshHistory = useCallback(async () => {
    try {
      const list = await getAllReports();
      list.sort((a, b) => b.guardado.localeCompare(a.guardado));
      setSavedReports(list);
    } catch {
      setSavedReports([]);
    }
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    if (historyOpen || previewOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [historyOpen, previewOpen]);

  const tiendaNombre =
    tiendaSel === "__otra" ? tiendaOtra.trim() : tiendaSel;

  const score = calcScore(items);
  const reviewedCount = items.filter((item) => item.v !== null).length;
  const level = getScoreLevel(score);
  const storeOptions = regional ? REGIONALES[regional] || [] : [];

  const handleRegionalChange = (newRegional: string) => {
    setRegional(newRegional);
    setTiendaSel("");
    setTiendaOtra("");
    setErrorMsg("");
  };

  const handleSelectItemOption = (idx: number, value: "si" | "no") => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, v: value } : item))
    );
    setErrorMsg("");
  };

  const handleItemObsChange = (idx: number, obs: string) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, obs } : item))
    );
  };

  const handleItemPhotoUpload = async (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file);
      setItems((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, foto: compressed } : item))
      );
    } catch {
      setErrorMsg("No se pudo procesar la foto seleccionada.");
    } finally {
      e.target.value = "";
    }
  };

  const handleRemovePhoto = (idx: number) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, foto: null } : item))
    );
  };

  const validateForm = (): string => {
    if (!regional) return "Falta seleccionar la regional.";
    if (!tiendaNombre) return "Falta seleccionar la tienda.";
    if (!admin.trim()) return "Falta el nombre del administrador.";
    if (!auditor.trim()) return "Falta el nombre del auditor.";
    const missingIdx = items.findIndex((item) => !item.v);
    if (missingIdx >= 0) {
      itemRefs.current[missingIdx]?.scrollIntoView({ behavior: "smooth" });
      return `Falta evaluar el punto ${missingIdx + 1}.`;
    }
    if (!sigAudRef.current?.isSigned()) return "Falta la firma del auditor.";
    if (!sigAdmRef.current?.isSigned()) return "Falta la firma del administrador.";
    return "";
  };

  const handleSaveAndOpen = async (autoDownload: boolean) => {
    const err = validateForm();
    setErrorMsg(err);
    if (err) return;

    const idToUse = currentId ?? Date.now().toString();
    if (!currentId) setCurrentId(idToUse);

    const firmaAud = sigAudRef.current?.toDataURL() ?? "";
    const firmaAdm = sigAdmRef.current?.toDataURL() ?? "";

    const record: SavedReport = {
      id: idToUse,
      guardado: new Date().toISOString(),
      puntaje: score,
      regional,
      tiendaSel,
      tiendaOtra,
      tienda: tiendaNombre,
      fecha,
      hora,
      admin: admin.trim(),
      auditor: auditor.trim(),
      general,
      items: items.map((x) => ({ ...x })),
      firmaAud,
      firmaAdm,
    };

    let savedOk = true;
    try {
      await saveReport(record);
      await refreshHistory();
    } catch {
      savedOk = false;
    }

    setPreviewPayload({
      regional,
      tienda: tiendaNombre,
      fecha,
      hora,
      admin: admin.trim(),
      auditor: auditor.trim(),
      general,
      items: items.map((x) => ({ ...x })),
      firmaAud,
      firmaAdm,
      savedOk,
      autoDownload,
    });
    setPreviewOpen(true);
  };

  const handleOpenHistory = async () => {
    await refreshHistory();
    setHistoryOpen(true);
  };

  const handleSelectSavedReport = async (rec: SavedReport) => {
    setCurrentId(rec.id);

    let resolvedRegional = rec.regional || "";
    let resolvedStore = rec.tiendaSel;

    if (resolvedStore && resolvedStore !== "__otra") {
      const normalized = normalizeText(resolvedStore.split("·").pop() || "");
      for (const [regKey, stores] of Object.entries(REGIONALES)) {
        const hit = stores.find(
          (s) => normalizeText(s.split("·").pop() || "") === normalized
        );
        if (hit) {
          resolvedRegional = regKey;
          resolvedStore = hit;
          break;
        }
      }
    }
    if (!resolvedRegional) {
      resolvedRegional = Object.keys(REGIONALES)[0];
    }

    setRegional(resolvedRegional);
    setTiendaSel(resolvedStore);
    setTiendaOtra(rec.tiendaOtra || "");
    setFecha(rec.fecha);
    setHora(rec.hora);
    setAdmin(rec.admin);
    setAuditor(rec.auditor);
    setGeneral(rec.general || "");
    setItems(
      ITEMS.map((_, idx) =>
        rec.items[idx] ? { ...rec.items[idx] } : { v: null, obs: "", foto: null }
      )
    );
    setErrorMsg("");

    await sigAudRef.current?.load(rec.firmaAud);
    await sigAdmRef.current?.load(rec.firmaAdm);

    setHistoryOpen(false);
    setPreviewPayload({
      regional: resolvedRegional,
      tienda: rec.tienda,
      fecha: rec.fecha,
      hora: rec.hora,
      admin: rec.admin,
      auditor: rec.auditor,
      general: rec.general || "",
      items: ITEMS.map((_, idx) =>
        rec.items[idx] ? { ...rec.items[idx] } : { v: null, obs: "", foto: null }
      ),
      firmaAud: rec.firmaAud,
      firmaAdm: rec.firmaAdm,
      savedOk: null,
      autoDownload: false,
    });
    setPreviewOpen(true);
  };

  const handleDeleteReportRequest = (id: string) => {
    setConfirmState({
      open: true,
      message: "¿Borrar este reporte del teléfono?",
      confirmLabel: "Borrar",
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        try {
          await deleteReport(id);
          if (currentId === id) setCurrentId(null);
          await refreshHistory();
        } catch {
          setErrorMsg("No se pudo borrar el reporte.");
        }
      },
    });
  };

  const handleResetRequest = () => {
    setConfirmState({
      open: true,
      message: "¿Borrar todo y empezar una inspección nueva?",
      confirmLabel: "Empezar nueva",
      onConfirm: () => {
        setConfirmState((prev) => ({ ...prev, open: false }));
        setCurrentId(null);
        setRegional("");
        setTiendaSel("");
        setTiendaOtra("");
        setFecha(getTodayDate());
        setHora(getCurrentTime());
        setAdmin("");
        setAuditor("");
        setGeneral("");
        setItems(createInitialItems());
        setErrorMsg("");
        sigAudRef.current?.clear();
        sigAdmRef.current?.clear();
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
    });
  };

  let lastZone = "";

  return (
    <div className="max-w-[430px] mx-auto bg-[#F3F5F9] min-h-screen shadow-[0_0_0_1px_#cfd7e3]">
      <header className="bg-[#0B3A82] text-white border-b-4 border-[#D71920] px-3.5 pt-3 pb-3.5">
        <div className="flex items-center gap-2.5">
          <img
            src={MEGATIENDAS_LOGO}
            alt="Megatiendas"
            className="block h-[58px] w-auto bg-white rounded-lg py-1 px-2"
          />
        </div>
        <h1 className="font-cond font-extrabold text-[24px] leading-[1.05] mt-2.5 mb-0">
          Servicios Generales
        </h1>
        <p className="m-0 opacity-85 text-[13px]">Resumen del recorrido en tienda</p>
        <button
          type="button"
          onClick={handleOpenHistory}
          className="mt-2.5 font-semibold text-[14px] bg-white/15 text-white border border-white/50 rounded-lg py-1.5 px-2.5 cursor-pointer"
        >
          📁 Reportes guardados{" "}
          {savedReports.length > 0 ? `(${savedReports.length})` : ""}
        </button>
      </header>

      <div
        className="sticky top-0 z-10 bg-[#072A60] text-white px-3 pb-2 safe-top flex items-center gap-2.5"
        aria-live="polite"
      >
        <div
          className={`w-3.5 h-3.5 rounded-full shrink-0 ${getLightBgClass(
            score,
            reviewedCount
          )}`}
        />
        <div className="font-cond font-extrabold text-[32px] leading-none min-w-[76px]">
          <span>{score}</span>
          <small className="text-[15px] opacity-60">/100</small>
        </div>
        <div className="flex-1">
          <div className="h-2 bg-[#3a3333] rounded-[5px] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 motion-reduce:transition-none ${
                WIDTH_BY_SCORE[score] ?? "w-0"
              } ${getScoreBarBgClass(score, reviewedCount)}`}
            />
          </div>
          <div className="text-[12px] mt-[5px] opacity-85">
            {reviewedCount > 0 ? level.text : "Sin evaluar"} · {reviewedCount} de{" "}
            {ITEMS.length} puntos revisados
          </div>
        </div>
      </div>

      <main className="px-2.5 pb-7">
        {/* Datos de la visita */}
        <section className="bg-white border border-[#DCE2EC] rounded-lg p-3 mt-2.5">
          <h2 className="font-cond font-bold text-[17px] text-[#0B3A82] mt-0 mb-1.5">
            Datos de la visita
          </h2>

          <div className="grid grid-cols-2 gap-x-2.5">
            <div>
              <label
                className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
                htmlFor="regional"
              >
                Regional
              </label>
              <select
                id="regional"
                value={regional}
                onChange={(e) => handleRegionalChange(e.target.value)}
                className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A]"
              >
                <option value="">Selecciona</option>
                {Object.keys(REGIONALES).map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
                htmlFor="tienda"
              >
                Tienda
              </label>
              <select
                id="tienda"
                value={tiendaSel}
                disabled={!regional}
                onChange={(e) => {
                  setTiendaSel(e.target.value);
                  setErrorMsg("");
                }}
                className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A] disabled:opacity-60"
              >
                {!regional ? (
                  <option value="">Primero la regional</option>
                ) : (
                  <>
                    <option value="">Selecciona la tienda</option>
                    {storeOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                    <option value="__otra">Otra tienda…</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {tiendaSel === "__otra" && (
            <input
              type="text"
              value={tiendaOtra}
              onChange={(e) => {
                setTiendaOtra(e.target.value);
                setErrorMsg("");
              }}
              placeholder="Nombre de la tienda"
              className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A] mt-2"
            />
          )}

          <div className="grid grid-cols-2 gap-x-2.5">
            <div>
              <label
                className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
                htmlFor="fecha"
              >
                Fecha
              </label>
              <input
                id="fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A]"
              />
            </div>

            <div>
              <label
                className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
                htmlFor="hora"
              >
                Hora
              </label>
              <input
                id="hora"
                type="text"
                value={hora}
                readOnly
                className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A]"
              />
            </div>
          </div>

          <label
            className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
            htmlFor="admin"
          >
            Administrador
          </label>
          <input
            id="admin"
            type="text"
            value={admin}
            onChange={(e) => {
              setAdmin(e.target.value);
              setErrorMsg("");
            }}
            placeholder="Nombre del administrador"
            className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A]"
          />

          <label
            className="block text-[12px] text-[#6B6363] mt-2 mb-[3px]"
            htmlFor="auditor"
          >
            Auditor
          </label>
          <input
            id="auditor"
            type="text"
            value={auditor}
            onChange={(e) => {
              setAuditor(e.target.value);
              setErrorMsg("");
            }}
            placeholder="Nombre de quien inspecciona"
            className="w-full py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A]"
          />
        </section>

        {/* Checklist */}
        <div>
          {ITEMS.map((itemDef, idx) => {
            const showZone = itemDef.z !== lastZone;
            lastZone = itemDef.z;
            const current = items[idx];

            const borderLeftClass =
              current.v === "si"
                ? "border-l-[#1F8A4C]"
                : current.v === "no"
                  ? "border-l-[#C8102E]"
                  : "border-l-[#DCE2EC]";

            return (
              <Fragment key={idx}>
                {showZone && (
                  <div className="mt-4 font-cond font-bold text-[14px] text-[#0B3A82] border-b-2 border-[#D71920] pb-1">
                    {itemDef.z}
                  </div>
                )}

                <div
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  className={`bg-white border border-[#DCE2EC] border-l-[5px] rounded-lg p-2.5 mt-2 ${borderLeftClass}`}
                >
                  <div className="flex gap-2 items-start">
                    <div className="font-cond font-extrabold text-[22px] leading-none text-[#D71920] min-w-[20px]">
                      {idx + 1}
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-[15px] leading-[1.25]">
                        {itemDef.t}
                      </div>
                      <div className="text-[12.5px] text-[#6B6363] mt-0.5">
                        {itemDef.d}
                      </div>
                    </div>
                    <div className="ml-auto font-cond font-bold text-[13px] bg-[#E6ECF6] text-[#0B3A82] rounded-md py-[1px] px-1.5 whitespace-nowrap">
                      {itemDef.w} pts
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 mt-2">
                    <button
                      type="button"
                      onClick={() => handleSelectItemOption(idx, "si")}
                      className={`font-semibold p-2 text-[14px] rounded-lg border-2 cursor-pointer ${
                        current.v === "si"
                          ? "bg-[#1F8A4C] border-[#1F8A4C] text-white"
                          : "bg-white border-[#DCE2EC] text-[#1E1A1A]"
                      }`}
                    >
                      Cumple
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectItemOption(idx, "no")}
                      className={`font-semibold p-2 text-[14px] rounded-lg border-2 cursor-pointer ${
                        current.v === "no"
                          ? "bg-[#C8102E] border-[#C8102E] text-white"
                          : "bg-white border-[#DCE2EC] text-[#1E1A1A]"
                      }`}
                    >
                      No cumple
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 mt-2">
                    <label className="font-semibold text-[13px] py-1.5 px-2.5 border border-dashed border-[#6B6363] rounded-lg cursor-pointer">
                      📷 Foto
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handleItemPhotoUpload(idx, e)}
                        className="hidden"
                      />
                    </label>
                    {current.foto && (
                      <div className="flex items-center gap-2">
                        <img
                          src={current.foto}
                          alt={`Foto punto ${idx + 1}`}
                          className="h-12 w-12 object-cover rounded-md border border-[#DCE2EC]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          className="text-[13px] bg-transparent border-0 text-[#C8102E] underline cursor-pointer p-0"
                        >
                          Quitar
                        </button>
                      </div>
                    )}
                  </div>

                  <textarea
                    value={current.obs}
                    onChange={(e) => handleItemObsChange(idx, e.target.value)}
                    placeholder="Observación (opcional)"
                    className="w-full mt-2 min-h-[38px] text-[14px] py-[7px] px-[9px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A] resize-y"
                  />
                </div>
              </Fragment>
            );
          })}
        </div>

        {/* Observación general */}
        <section className="bg-white border border-[#DCE2EC] rounded-lg p-3 mt-2.5">
          <h2 className="font-cond font-bold text-[17px] text-[#0B3A82] mt-0 mb-1.5">
            Observación general
          </h2>
          <textarea
            value={general}
            onChange={(e) => setGeneral(e.target.value)}
            placeholder="Compromisos, plazos o comentarios de la visita"
            className="w-full min-h-[58px] py-[9px] px-2.5 text-[15px] border border-[#DCE2EC] rounded-lg bg-white text-[#1E1A1A] resize-y"
          />
        </section>

        {/* Firmas */}
        <section className="bg-white border border-[#DCE2EC] rounded-lg p-3 mt-2.5">
          <h2 className="font-cond font-bold text-[17px] text-[#0B3A82] mt-0 mb-1.5">
            Firmas
          </h2>
          <SignaturePad
            ref={sigAudRef}
            label="Firma del auditor"
            onChange={() => setErrorMsg("")}
          />
          <SignaturePad
            ref={sigAdmRef}
            label="Firma del administrador"
            topSpacing
            onChange={() => setErrorMsg("")}
          />
        </section>

        {/* Guardar reporte */}
        <section className="bg-white border border-[#DCE2EC] rounded-lg p-3 mt-2.5">
          <h2 className="font-cond font-bold text-[17px] text-[#0B3A82] mt-0 mb-1.5">
            Guardar reporte
          </h2>
          <button
            type="button"
            onClick={() => handleSaveAndOpen(false)}
            className="block w-full font-bold text-[15px] p-3 rounded-[10px] border-0 cursor-pointer mt-2 bg-[#D71920] text-white"
          >
            Guardar reporte
          </button>
          <button
            type="button"
            onClick={() => handleSaveAndOpen(true)}
            className="block w-full font-bold text-[15px] p-3 rounded-[10px] border-0 cursor-pointer mt-2 bg-[#0B3A82] text-white"
          >
            Guardar y descargar PDF
          </button>
          <p className="text-[12px] text-[#6B6363] mt-1.5 mb-0">
            &quot;Guardar y descargar PDF&quot; guarda el reporte y baja el PDF de una vez.
          </p>
          <div className="text-[14px] mt-2 text-[#C8102E] min-h-[1em]">{errorMsg}</div>
          <button
            type="button"
            onClick={handleResetRequest}
            className="block mx-auto mt-6 text-[14px] text-[#D71920] underline bg-transparent border-0 cursor-pointer p-0"
          >
            Empezar una inspección nueva
          </button>
        </section>
      </main>

      <HistoryModal
        open={historyOpen}
        reports={savedReports}
        onClose={() => setHistoryOpen(false)}
        onSelectReport={handleSelectSavedReport}
        onDeleteRequest={handleDeleteReportRequest}
      />

      <ReportPreviewModal
        open={previewOpen}
        payload={previewPayload}
        onClose={() => setPreviewOpen(false)}
      />

      <ConfirmModal
        open={confirmState.open}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
