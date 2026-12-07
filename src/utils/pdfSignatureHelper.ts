import type jsPDF from 'jspdf'
import type { SignatoryItem } from '@/types/signature'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'

export interface PdfSignatureOptions {
  leftMargin?: number
  rightMargin?: number
  bottomMargin?: number
  topMarginOnNewPage?: number
  lineWidth?: number
  printStyle?: Partial<PdfPrintSettings>
  onNewPageRequired?: () => void
}

/**
 * Renders dynamic signature blocks at the bottom of a jsPDF document.
 * Automatically checks for page overflow and supports 2-column or 1-column layouts.
 *
 * @returns The final Y position on the active page.
 */
export const renderPdfSignatures = (
  doc: jsPDF,
  signatories: SignatoryItem[],
  startY: number,
  options: PdfSignatureOptions = {}
): number => {
  if (!signatories || signatories.length === 0) {
    return startY
  }

  const metrics = resolvePdfPrintMetrics(options.printStyle)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const leftMargin = options.leftMargin ?? 14
  const rightMargin = options.rightMargin ?? 14
  const bottomMargin = options.bottomMargin ?? 12
  const topMarginOnNewPage = options.topMarginOnNewPage ?? 42
  const contentWidth = pageWidth - leftMargin - rightMargin

  // Split into columns
  const col1Signatories = signatories.filter(s => s.column === 1 || !s.column)
  const col2Signatories = signatories.filter(s => s.column === 2)

  // Block metrics scaled cleanly to active text scale
  const sigBlockHeight =
    metrics.settings.textScale === 'large'
      ? 29
      : metrics.settings.textScale === 'compact'
        ? 23
        : 26
  const sigGap = metrics.settings.textScale === 'large' ? 6 : 5

  const maxColCount = Math.max(col1Signatories.length, col2Signatories.length)
  const totalRequiredHeight = maxColCount * sigBlockHeight + Math.max(0, maxColCount - 1) * sigGap + 2

  let currentY = startY + 2

  // Check if signatures fit on current page
  if (currentY + totalRequiredHeight > pageHeight - bottomMargin) {
    doc.addPage()
    if (options.onNewPageRequired) {
      options.onNewPageRequired()
    }
    currentY = topMarginOnNewPage
  }

  // Column coordinate calculations
  const colWidth = Math.min(80, (contentWidth - 10) / 2)
  const col1X = leftMargin
  const col2X = leftMargin + contentWidth - colWidth
  const signatureLineLength = options.lineWidth ?? Math.min(76, colWidth)

  // Helper to draw a single signature block
  const drawSignatory = (sig: SignatoryItem, x: number, y: number) => {
    const blockY = y

    // 1. Role Label (e.g. "Prepared by:", "Approved by:")
    doc.setFont(metrics.font, 'bold')
    doc.setFontSize(metrics.sizes.sigLabel)
    doc.setTextColor(...metrics.colors.textPrimary)
    doc.text(sig.label || 'Authorized Signature:', x, blockY)

    // 2. Space for Signature (optional image, or clear writing area)
    const signAreaY = blockY + 10
    if (sig.signatureImageUrl) {
      try {
        doc.addImage(sig.signatureImageUrl, 'PNG', x + 4, blockY + 1.2, 40, 8.5)
      } catch (err) {
        console.warn('Failed to draw signature image in PDF:', err)
      }
    }

    // 3. Signature Underline
    doc.setDrawColor(...metrics.colors.textPrimary)
    doc.setLineWidth(0.45)
    doc.line(x, signAreaY, x + signatureLineLength, signAreaY)

    // 4. Signatory Full Name (Bold Uppercase) - omit when intentionally left blank
    const trimmedName = sig.name?.trim() || ''
    const lineStep = metrics.settings.textScale === 'large' ? 4.4 : 3.8
    let nextTextY = signAreaY + lineStep + 0.4
    if (trimmedName) {
      doc.setFont(metrics.font, 'bold')
      doc.setFontSize(metrics.sizes.sigName)
      doc.setTextColor(...metrics.colors.textPrimary)
      doc.text(trimmedName.toUpperCase(), x, nextTextY)
      nextTextY += lineStep + 0.3
    }

    // 5. Title / Position
    if (sig.title?.trim()) {
      doc.setFont(metrics.font, 'normal')
      doc.setFontSize(metrics.sizes.sigTitle)
      doc.setTextColor(...metrics.colors.textPrimary)
      doc.text(sig.title.trim(), x, nextTextY)
      nextTextY += lineStep
    }

    // 6. Organization / Parish
    if (sig.organization?.trim()) {
      doc.setFont(metrics.font, 'normal')
      doc.setFontSize(metrics.sizes.sigOrg)
      doc.setTextColor(...metrics.colors.textSecondary)
      doc.text(sig.organization.trim(), x, nextTextY)
    }
  }

  // Draw Column 1
  let y1 = currentY
  col1Signatories.forEach(sig => {
    drawSignatory(sig, col1X, y1)
    y1 += sigBlockHeight + sigGap
  })

  // Draw Column 2
  let y2 = currentY
  col2Signatories.forEach(sig => {
    drawSignatory(sig, col2X, y2)
    y2 += sigBlockHeight + sigGap
  })

  return Math.max(y1, y2)
}
