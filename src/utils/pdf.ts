import html2canvas from "html2canvas-pro";
import { jsPDF } from "jspdf";

function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPad|iPhone|iPod/i.test(navigator.userAgent) || isIOSDevice();
}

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
  const renderScale = isMobileDevice() ? 1.5 : 2;
  let y = margin;

  const blocks = Array.from(previewContainer.children) as HTMLElement[];
  for (const el of blocks) {
    const canvas = await html2canvas(el, {
      scale: renderScale,
      backgroundColor: "#F3F5F9",
      useCORS: true,
      allowTaint: false,
      logging: false,
    });
    const heightMm = (canvas.height * contentWidth) / canvas.width;
    if (y + heightMm > pageHeight - margin && y > margin) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(243, 245, 249);
    doc.addImage(
      canvas.toDataURL("image/jpeg", 0.82),
      "JPEG",
      margin,
      y,
      contentWidth,
      Math.min(heightMm, pageHeight - 2 * margin)
    );
    y += heightMm + gap;
    // Free canvas backing store early on mobile devices to avoid memory limits
    canvas.width = 0;
    canvas.height = 0;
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

  const safeStore = storeName
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `Servicios_Generales_${safeStore || "Tienda"}_${dateStr}.pdf`;
  const pdfArrayBuffer = doc.output("arraybuffer");
  const blob = new Blob([pdfArrayBuffer], { type: "application/pdf" });
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): "downloaded" | "opened" {
  const url = URL.createObjectURL(blob);
  const ios = isIOSDevice();

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";

  if (ios) {
    link.target = "_blank";
  }

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Keep the Blob URL alive long enough for iOS Safari / Android Download Manager
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return ios ? "opened" : "downloaded";
}
