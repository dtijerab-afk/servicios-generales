import { getScoreLevel, type SavedReport } from "../data/inspectionData";

interface HistoryModalProps {
  open: boolean;
  reports: SavedReport[];
  onClose: () => void;
  onSelectReport: (report: SavedReport) => void;
  onDeleteRequest: (id: string) => void;
}

function getLevelBgClass(score: number): string {
  if (score >= 90) return "bg-[#1F8A4C]";
  if (score >= 75) return "bg-[#E0A100]";
  return "bg-[#C8102E]";
}

export function HistoryModal({
  open,
  reports,
  onClose,
  onSelectReport,
  onDeleteRequest,
}: HistoryModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-20 max-w-[430px] mx-auto bg-[#F3F5F9] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Reportes guardados"
    >
      <div className="safe-top-modal flex justify-between items-center px-3 pb-2.5 bg-white border-b border-[#DCE2EC] font-bold text-[16px]">
        <button
          type="button"
          onClick={onClose}
          className="text-[14px] text-[#D71920] underline bg-transparent border-0 cursor-pointer p-0"
        >
          ‹ Volver
        </button>
        <span className="font-cond text-[18px]">Reportes guardados</span>
        <span className="w-[50px]" />
      </div>

      <div className="safe-bottom-modal flex-1 overflow-y-auto px-2.5">
        {reports.length === 0 ? (
          <div className="text-center text-[#6B6363] py-8 px-2.5 text-[15px]">
            Aún no hay reportes guardados. Cuando guardes una inspección, aparecerá aquí.
          </div>
        ) : (
          <div>
            {reports.map((report) => {
              const level = getScoreLevel(report.puntaje);
              return (
                <div
                  key={report.id}
                  className="bg-white border border-[#DCE2EC] rounded-[10px] mt-2 p-2.5 flex gap-2.5 items-center"
                >
                  <div
                    className={`font-cond font-extrabold text-[24px] text-white rounded-lg min-w-[50px] text-center py-1 ${getLevelBgClass(
                      report.puntaje
                    )}`}
                    title={level.text}
                  >
                    {report.puntaje}
                  </div>
                  <div className="flex-1 text-[14px] leading-[1.3]">
                    <b className="text-[15px]">{report.tienda}</b>
                    {report.regional && (
                      <>
                        <br />
                        {report.regional}
                      </>
                    )}
                    <br />
                    {report.fecha} {report.hora}
                    <br />
                    Admin: {report.admin}
                  </div>
                  <div className="flex flex-col gap-1.5 items-end">
                    <button
                      type="button"
                      onClick={() => onSelectReport(report)}
                      className="font-semibold text-[14px] bg-[#0B3A82] text-white border-0 rounded-md py-[7px] px-2.5 cursor-pointer"
                    >
                      Ver y PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRequest(report.id)}
                      className="text-[14px] text-[#D71920] underline bg-transparent border-0 cursor-pointer p-0"
                    >
                      Borrar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[12px] text-[#6B6363] mt-3.5">
          Los reportes quedan guardados en este teléfono, en el navegador donde abriste el
          archivo. Si borras los datos del navegador, se borran también.
        </p>
      </div>
    </div>
  );
}
