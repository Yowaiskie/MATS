import type jsPDF from 'jspdf'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'Anonymous'
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}

/** Standard Events report header, matching the Contributions report. */
export async function createEventPdfHeader(
  doc: jsPDF,
  printStyle?: Partial<PdfPrintSettings>
): Promise<() => void> {
  const metrics = resolvePdfPrintMetrics(printStyle)
  const [logoParish, logoMinistry] = await Promise.all([
    loadImage('/parish-logo.png').catch(() => loadImage('/favicon/favicon.png')).catch(() => null),
    loadImage('/ministy_logo.jpg').catch(() => null)
  ])
  return () => {
    const width = doc.internal.pageSize.getWidth()
    if (logoParish && logoMinistry) {
      doc.addImage(logoParish, 'PNG', width - 48, 6.5, 16, 16)
      doc.addImage(logoMinistry, 'JPEG', width - 30, 6.5, 16, 16)
    } else if (logoMinistry) {
      doc.addImage(logoMinistry, 'JPEG', width - 28, 6.5, 16, 16)
    } else if (logoParish) {
      doc.addImage(logoParish, 'PNG', width - 28, 6.5, 16, 16)
    }
    doc.setFont('times', 'bolditalic')
    doc.setFontSize(metrics.sizes.headerOrg + 1)
    doc.setTextColor(...metrics.colors.textPrimary)
    doc.text('Ministry of Altar Servers', 14, 14)
    doc.setFont(metrics.font, 'normal')
    doc.setFontSize(metrics.sizes.headerSub)
    doc.setTextColor(...metrics.colors.textPrimary)
    doc.text('Sacred Heart of Jesus Parish - MBS', 14, 19.5)
    doc.text('Pilar Rd., Morning Breeze Subdivision, Caloocan City', 14, 24)
    doc.setDrawColor(...metrics.colors.textPrimary)
    doc.setLineWidth(0.6)
    doc.line(14, 28, width - 14, 28)
  }
}
