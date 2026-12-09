import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { FinanceReportData } from '@/services/finance/reportService'

const formatDate = (d: Date): string => {
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })
}

const formatTime = (d: Date): string => {
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
}

const loadImage = (url: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'Anonymous'
    img.onload = () => resolve(img)
    img.onerror = err => reject(err)
    img.src = url
  })
}

import type { SignatureConfig } from '@/types/signature'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'
import { renderPdfSignatures } from '@/utils/pdfSignatureHelper'
import { formatDocCodeWithDate, applyStandardPdfFooters } from '@/utils/pdfFooterHelper'

export interface FinancePdfOptions {
  documentTitle?: string
  signatureConfig?: SignatureConfig
  printStyle?: Partial<PdfPrintSettings>
}

export const generateFinanceReportPdfDoc = async (
  report: FinanceReportData,
  options?: FinancePdfOptions
): Promise<jsPDF> => {
  const now = new Date()
  const dateStr = formatDate(now)
  const timeStr = formatTime(now)
  const style = resolvePdfPrintMetrics(options?.printStyle)

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: style.format
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const contentWidth = pageWidth - 28

  // 1. Prepare Logos for Header
  let logoParish: HTMLImageElement | null = null
  let logoMinistry: HTMLImageElement | null = null
  try {
    logoParish = await loadImage('/parish-logo.png')
  } catch {
    try {
      logoParish = await loadImage('/favicon/favicon.png')
    } catch {
      // Fallback
    }
  }

  try {
    logoMinistry = await loadImage('/ministy_logo.jpg')
  } catch {
    // Fallback
  }

  // 2. Helper to draw Uniform Header
  const drawUniformHeader = () => {
    // Dual Logos on Right Side (Parish & Ministry)
    if (logoParish && logoMinistry) {
      doc.addImage(logoParish, 'PNG', pageWidth - 44, 5.5, 13, 13)
      doc.addImage(logoMinistry, 'JPEG', pageWidth - 28, 5.5, 13, 13)
    } else if (logoMinistry) {
      doc.addImage(logoMinistry, 'JPEG', pageWidth - 28, 5.5, 13, 13)
    } else if (logoParish) {
      doc.addImage(logoParish, 'PNG', pageWidth - 28, 5.5, 13, 13)
    }

    // Left Parish Text
    doc.setFont('times', 'bolditalic')
    doc.setFontSize(style.sizes.headerOrg + 1)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('Ministry of Altar Servers', 14, 10.5)

    doc.setFont(style.font, 'normal')
    doc.setFontSize(style.sizes.headerSub)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('Sacred Heart of Jesus Parish - MBS', 14, 15.2)
    doc.text('Pilar Rd., Morning Breeze Subdivision, Caloocan City', 14, 19.5)

    // Horizontal Header Divider Line
    doc.setDrawColor(...style.colors.textPrimary)
    doc.setLineWidth(0.6)
    doc.line(14, 22.5, pageWidth - 14, 22.5)
  }

  // Document Title (Centered & Bold Underline Style)
  const titleText = (options?.documentTitle?.trim() || 'TREASURY FINANCIAL STATEMENT & REPORT').toUpperCase()
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.docTitle)
  doc.setTextColor(...style.colors.textPrimary)
  const titleWidth = doc.getTextWidth(titleText)
  const titleX = (pageWidth - titleWidth) / 2
  const titleY = 29
  doc.text(titleText, titleX, titleY)
  doc.setLineWidth(0.5)
  doc.setDrawColor(...style.colors.textPrimary)
  doc.line(titleX, titleY + 1.2, titleX + titleWidth, titleY + 1.2)

  // Sub-header Metadata Row
  doc.setFont(style.font, 'normal')
  doc.setFontSize(style.sizes.tableBody)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text(`Covered Period: ${report.startDate} to ${report.endDate}`, 14, 35.5)
  doc.text(`Generated: ${dateStr} at ${timeStr}`, pageWidth - 14, 35.5, { align: 'right' })

  // Section: Executive Summary Boxes
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('EXECUTIVE FINANCIAL SUMMARY', 14, 42.5)

  const startY = 45.5
  const gap = 4
  const boxWidth = (contentWidth - gap * 3) / 4
  const boxHeight = 16.5

  const drawSummaryBox = (index: number, label: string, value: string, valueColor: [number, number, number]) => {
    const x = 14 + (boxWidth + gap) * index
    doc.setDrawColor(...style.colors.summaryBorder)
    doc.setLineWidth(style.colors.lineWidth)
    doc.setFillColor(...style.colors.summaryFill)
    doc.roundedRect(x, startY, boxWidth, boxHeight, 2, 2, 'FD')
    doc.setFontSize(Math.max(8, style.sizes.tableBody - 1))
    doc.setFont(style.font, 'bold')
    doc.setTextColor(...style.colors.textPrimary)
    doc.text(label, x + boxWidth / 2, startY + 5.5, { align: 'center' })
    doc.setFontSize(style.sizes.tableHead)
    doc.setFont(style.font, 'bold')
    doc.setTextColor(...valueColor)
    doc.text(value, x + boxWidth / 2, startY + 12.2, { align: 'center' })
  }

  drawSummaryBox(0, 'OPENING BALANCE', `P ${report.openingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, style.colors.textPrimary)
  drawSummaryBox(1, 'TOTAL INFLOW', `+P ${report.totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, style.colors.positiveText)
  drawSummaryBox(2, 'TOTAL OUTFLOW', `-P ${report.totalExpenses.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, style.colors.negativeText)
  drawSummaryBox(
    3,
    'CLOSING BALANCE',
    `P ${report.closingBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    report.closingBalance >= 0 ? style.colors.positiveText : style.colors.negativeText
  )

  let currentY = startY + boxHeight + style.spacing.sectionSpacing

  // Section: Income Breakdown Table (Rendered only if entries exist)
  const incTableHead = [['#', 'CATEGORY / SOURCE', 'AMOUNT (P)']]
  const incTableBody = (report.incomeByCategory || [])
    .filter(item => item.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((item, idx) => {
      return [
        String(idx + 1),
        item.categoryName.toUpperCase(),
        item.total.toLocaleString('en-US', { minimumFractionDigits: 2 })
      ]
    })

  if (incTableBody.length > 0) {
    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.sectionTitle)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('1. INCOMES BY CATEGORY / SOURCE', 14, currentY)
    currentY += 3.5

    autoTable(doc, {
      startY: currentY,
      head: incTableHead,
      body: incTableBody,
      theme: 'grid',
      styles: { font: style.font, lineColor: style.colors.border, lineWidth: style.colors.lineWidth },
      headStyles: {
        fillColor: style.colors.headFill,
        textColor: style.colors.headText,
        fontSize: style.sizes.tableHead,
        fontStyle: 'bold',
        cellPadding: style.sizes.cellPadding
      },
      bodyStyles: {
        fontSize: style.sizes.tableBody,
        textColor: style.colors.textPrimary,
        cellPadding: style.sizes.cellPadding
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 45, halign: 'right', textColor: style.colors.positiveText, fontStyle: 'bold' }
      },
      alternateRowStyles: {
        fillColor: style.colors.altRowFill
      },
      margin: { left: 14, right: 14 },
      didDrawPage: d => {
        currentY = d.cursor ? d.cursor.y : currentY
      }
    })
    currentY = (doc as any).lastAutoTable.finalY + style.spacing.sectionSpacing
  }

  // Section: Expense Breakdown Table (Rendered only if entries exist)
  const expTableHead = [['#', 'CATEGORY', 'AMOUNT (P)']]
  const expTableBody = (report.expenseByCategory || [])
    .filter(item => item.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((item, idx) => {
      return [
        String(idx + 1),
        item.categoryName.toUpperCase(),
        item.total.toLocaleString('en-US', { minimumFractionDigits: 2 })
      ]
    })

  if (expTableBody.length > 0) {
    // Check page height before expenses section
    if (currentY > doc.internal.pageSize.getHeight() - 65) {
      doc.addPage()
      currentY = 34
    }

    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.sectionTitle)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text(incTableBody.length > 0 ? '2. EXPENSES BY CATEGORY' : '1. EXPENSES BY CATEGORY', 14, currentY)
    currentY += 3.5

    autoTable(doc, {
      startY: currentY,
      head: expTableHead,
      body: expTableBody,
      theme: 'grid',
      styles: { font: style.font, lineColor: style.colors.border, lineWidth: style.colors.lineWidth },
      headStyles: {
        fillColor: style.colors.headFill,
        textColor: style.colors.headText,
        fontSize: style.sizes.tableHead,
        fontStyle: 'bold',
        cellPadding: style.sizes.cellPadding
      },
      bodyStyles: {
        fontSize: style.sizes.tableBody,
        textColor: style.colors.textPrimary,
        cellPadding: style.sizes.cellPadding
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 45, halign: 'right', textColor: style.colors.negativeText, fontStyle: 'bold' }
      },
      alternateRowStyles: {
        fillColor: style.colors.altRowFill
      },
      margin: { left: 14, right: 14 },
      didDrawPage: d => {
        currentY = d.cursor ? d.cursor.y : currentY
      }
    })
    currentY = (doc as any).lastAutoTable.finalY + style.spacing.sectionSpacing
  }

  // Section: Detailed Ledger Table
  if (report.ledgerEntries && report.ledgerEntries.length > 0) {
    if (currentY > doc.internal.pageSize.getHeight() - 75) {
      doc.addPage()
      currentY = 34
    }

    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.sectionTitle)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('3. DETAILED TRANSACTION LEDGER ENTRIES', 14, currentY)
    currentY += 3.5

    const ledgerHead = [['#', 'DATE', 'REF NO', 'DESCRIPTION', 'IN (P)', 'OUT (P)', 'BALANCE (P)']]
    const ledgerBody = report.ledgerEntries.map((e, idx) => [
      String(idx + 1),
      e.date,
      (e.referenceNumber || '-').toUpperCase(),
      e.description.toUpperCase(),
      e.amountIn > 0 ? `+${e.amountIn.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '-',
      e.amountOut > 0 ? `-${e.amountOut.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '-',
      e.runningBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })
    ])

    autoTable(doc, {
      startY: currentY,
      head: ledgerHead,
      body: ledgerBody,
      theme: 'grid',
      showHead: 'everyPage',
      styles: { font: style.font, lineColor: style.colors.border, lineWidth: style.colors.lineWidth },
      headStyles: {
        fillColor: style.colors.headFill,
        textColor: style.colors.headText,
        fontSize: style.sizes.denseTableHead,
        fontStyle: 'bold',
        cellPadding: style.sizes.cellPadding
      },
      bodyStyles: {
        fontSize: style.sizes.denseTableBody,
        textColor: style.colors.textPrimary,
        cellPadding: style.sizes.cellPadding
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 21 },
        2: { cellWidth: 24 },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 23, halign: 'right', textColor: style.colors.positiveText, fontStyle: 'bold' },
        5: { cellWidth: 23, halign: 'right', textColor: style.colors.negativeText, fontStyle: 'bold' },
        6: { cellWidth: 24, halign: 'right', fontStyle: 'bold' }
      },
      alternateRowStyles: {
        fillColor: style.colors.altRowFill
      },
      margin: { left: 14, right: 14, top: 30, bottom: 16 }
    })
    currentY = (doc as any).lastAutoTable.finalY + style.spacing.sectionSpacing
  }

  // Section: Dynamic Signatures
  if (options?.signatureConfig?.enabled && options.signatureConfig.signatories.length > 0) {
    currentY = renderPdfSignatures(doc, options.signatureConfig.signatories, currentY + style.spacing.signatureTopMargin - style.spacing.sectionSpacing, {
      leftMargin: 14,
      rightMargin: 14,
      bottomMargin: 18,
      topMarginOnNewPage: 34,
      printStyle: style.settings
    })
  }

  // Draw uniform header across all generated pages
  const totalPages = (doc as any).internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    drawUniformHeader()
  }

  // Apply uniform standard footer across all pages
  const docCode = formatDocCodeWithDate('FIN', report.endDate || now)
  applyStandardPdfFooters(doc, docCode, { leftMargin: 14, rightMargin: 14, printStyle: style.settings })

  return doc
}

export const downloadFinanceReportPdf = async (
  report: FinanceReportData,
  options?: FinancePdfOptions
): Promise<void> => {
  const doc = await generateFinanceReportPdfDoc(report, options)
  const filename = `MATS_Financial_Report_${report.startDate}_to_${report.endDate}.pdf`
  doc.save(filename)
}

export const generateFinanceReportPdfBlob = async (
  report: FinanceReportData,
  options?: FinancePdfOptions
): Promise<Blob> => {
  const doc = await generateFinanceReportPdfDoc(report, options)
  return doc.output('blob')
}
