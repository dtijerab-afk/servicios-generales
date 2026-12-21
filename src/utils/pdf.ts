import html2canvas from "html2canvas-pro";
import { jsPDF } from "jspdf";

export async function generateReportPdf(
  previewContainer: HTMLElement,
  storeName: string,
  dateStr: string
): Promise<{ blob: Blob; filename: string }> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const images = Array.from(previewContainer.querySelectorAll("img"));
  await Promise.all(
    images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
    )
  );

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  const contentWidth = pageWidth - 2 * margin;
  const gap = 3;
  let y = margin;

  const blocks = Array.from(previewContainer.children) as HTMLElement[];
  for (const el of blocks) {
    const canvas = await html2canvas(el, {
      scale: 2,
      backgroundColor: "#F3F5F9",
      useCORS: true,
      logging: false,
    });
    const heightMm = (canvas.height * contentWidth) / canvas.width;
    if (y + heightMm > pageHeight - margin && y > margin) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(243, 245, 249);
    doc.addImage(
      canvas.toDataURL("image/jpeg", 0.85),
      "JPEG",
      margin,
      y,
      contentWidth,
      Math.min(heightMm, pageHeight - 2 * margin)
    );
    y += heightMm + gap;
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 4, {
      align: "right",
    });
  }

  const safeStore = storeName.replace(/\s+/g, "_").replace(/[^\w\-·]/g, "");
  const filename = `Servicios_Generales_${safeStore || "Tienda"}_${dateStr}.pdf`;
  const blob = doc.output("blob");
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
