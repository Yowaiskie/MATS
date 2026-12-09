import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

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

export interface EventFinanceReportData {
  eventName: string
  totalIncome: number
  totalExpense: number
  totalTransfer: number
  balance: number
  incomeByCategory: Record<string, number>
  expenseByCategory: Record<string, number>
}

export interface EventFinancePdfOptions {
  signatureConfig?: SignatureConfig
  printStyle?: Partial<PdfPrintSettings>
}

export const generateEventFinanceReportPdfDoc = async (
  data: EventFinanceReportData,
  options?: EventFinancePdfOptions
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

  // 2. Helper to draw Uniform Header on every page
  const drawUniformHeader = () => {
    // Dual Logos on Right Side (Parish & Ministry)
    if (logoParish && logoMinistry) {
      doc.addImage(logoParish, 'PNG', pageWidth - 48, 6.5, 16, 16)
      doc.addImage(logoMinistry, 'JPEG', pageWidth - 30, 6.5, 16, 16)
    } else if (logoMinistry) {
      doc.addImage(logoMinistry, 'JPEG', pageWidth - 28, 6.5, 16, 16)
    } else if (logoParish) {
      doc.addImage(logoParish, 'PNG', pageWidth - 28, 6.5, 16, 16)
    }

    // Left Parish Text
    doc.setFont('times', 'bolditalic')
    doc.setFontSize(style.sizes.headerOrg + 1)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('Ministry of Altar Servers', 14, 14)

    doc.setFont(style.font, 'normal')
    doc.setFontSize(style.sizes.headerSub)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('Sacred Heart of Jesus Parish - MBS', 14, 19.5)
    doc.text('Pilar Rd., Morning Breeze Subdivision, Caloocan City', 14, 24)

    // Horizontal Header Divider Line
    doc.setDrawColor(...style.colors.textPrimary)
    doc.setLineWidth(0.6)
    doc.line(14, 28, pageWidth - 14, 28)
  }

  // Document Title (Centered & Bold Underline Style)
  const titleText = `EVENT FINANCIAL STATEMENT: ${data.eventName.toUpperCase()}`
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.docTitle)
  doc.setTextColor(...style.colors.textPrimary)
  const titleWidth = doc.getTextWidth(titleText)
  const titleX = Math.max(14, (pageWidth - titleWidth) / 2)
  const titleY = 37
  doc.text(titleText, titleX, titleY)
  doc.setLineWidth(0.5)
  doc.setDrawColor(...style.colors.textPrimary)
  doc.line(titleX, titleY + 1.2, Math.min(pageWidth - 14, titleX + titleWidth), titleY + 1.2)

  // Sub-header Metadata Row
  doc.setFont(style.font, 'normal')
  doc.setFontSize(style.sizes.tableBody)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text(`Event: ${data.eventName}`, 14, 45)
  doc.text(`Generated: ${dateStr} at ${timeStr}`, pageWidth - 14, 45, { align: 'right' })

  // Section: Executive Summary Boxes
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('EXECUTIVE FINANCIAL SUMMARY', 14, 53)

  const startY = 56
  const hasTransfers = data.totalTransfer > 0
  const boxHeight = 17
  const summaryBoxes = hasTransfers
    ? [
        { label: 'TOTAL INCOME', value: `+P ${data.totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: style.colors.positiveText },
        { label: 'TOTAL EXPENSES', value: `-P ${data.totalExpense.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: style.colors.negativeText },
        { label: 'TRANSFER TO FUND', value: `P ${data.totalTransfer.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: style.colors.accentText },
        { label: 'REMAINING BALANCE', value: `P ${data.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: data.balance >= 0 ? style.colors.positiveText : style.colors.negativeText }
      ]
    : [
        { label: 'TOTAL INCOME', value: `+P ${data.totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: style.colors.positiveText },
        { label: 'TOTAL EXPENSES', value: `-P ${data.totalExpense.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: style.colors.negativeText },
        { label: 'REMAINING BALANCE', value: `P ${data.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, color: data.balance >= 0 ? style.colors.positiveText : style.colors.negativeText }
      ]

  const gap = 4.5
  const boxWidth = (contentWidth - gap * (summaryBoxes.length - 1)) / summaryBoxes.length
  summaryBoxes.forEach((box, idx) => {
    const x = 14 + (boxWidth + gap) * idx
    doc.setDrawColor(...style.colors.summaryBorder)
    doc.setLineWidth(style.colors.lineWidth)
    doc.setFillColor(...style.colors.summaryFill)
    doc.roundedRect(x, startY, boxWidth, boxHeight, 2, 2, 'FD')
    doc.setFontSize(Math.max(8, style.sizes.tableBody - 1))
    doc.setFont(style.font, 'bold')
    doc.setTextColor(...style.colors.textPrimary)
    doc.text(box.label, x + boxWidth / 2, startY + 5.5, { align: 'center' })
    doc.setFontSize(style.sizes.tableHead)
    doc.setFont(style.font, 'bold')
    doc.setTextColor(...box.color)
    doc.text(box.value, x + boxWidth / 2, startY + 12.5, { align: 'center' })
  })

  let currentY = startY + boxHeight + style.spacing.sectionSpacing

  // Section: Income Breakdown Table (Rendered only if entries exist)
  const incTableHead = [['#', 'SOURCE / SPONSOR', 'AMOUNT (P)']]
  const incTableBody = Object.entries(data.incomeByCategory || {})
    .filter(([_, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([source, amount], idx) => [
      String(idx + 1),
      source.toUpperCase(),
      amount.toLocaleString('en-US', { minimumFractionDigits: 2 })
    ])

  if (incTableBody.length > 0) {
    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.sectionTitle)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('1. INCOMES BY SOURCE / SPONSOR', 14, currentY)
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
  const expTableHead = [['#', 'ITEM / SERVICE', 'AMOUNT (P)']]
  const expTableBody = Object.entries(data.expenseByCategory || {})
    .filter(([_, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([item, amount], idx) => [
      String(idx + 1),
      item.toUpperCase(),
      amount.toLocaleString('en-US', { minimumFractionDigits: 2 })
    ])

  if (expTableBody.length > 0) {
    // Check page height before expenses section
    if (currentY > doc.internal.pageSize.getHeight() - 65) {
      doc.addPage()
      currentY = 38
    }

    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.sectionTitle)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text(incTableBody.length > 0 ? '2. EXPENSES BY ITEM / SERVICE' : '1. EXPENSES BY ITEM / SERVICE', 14, currentY)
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
    currentY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + style.spacing.sectionSpacing : currentY + style.spacing.sectionSpacing
  }

  // Section: Dynamic Signatures
  if (options?.signatureConfig?.enabled && options.signatureConfig.signatories.length > 0) {
    currentY = renderPdfSignatures(doc, options.signatureConfig.signatories, currentY + style.spacing.signatureTopMargin - style.spacing.sectionSpacing, {
      leftMargin: 14,
      rightMargin: 14,
      bottomMargin: 18,
      topMarginOnNewPage: 38,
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
  const docCode = formatDocCodeWithDate('EFR', now)
  applyStandardPdfFooters(doc, docCode, { leftMargin: 14, rightMargin: 14, printStyle: style.settings })

  return doc
}

export const downloadEventFinanceReportPdf = async (
  data: EventFinanceReportData,
  options?: EventFinancePdfOptions
): Promise<void> => {
  const doc = await generateEventFinanceReportPdfDoc(data, options)
  const safeEventName = data.eventName.replace(/[^a-z0-9]/gi, '_').toLowerCase()
  const filename = `Event_Finance_Report_${safeEventName}_${new Date().toISOString().split('T')[0]}.pdf`
  doc.save(filename)
}

export const generateEventFinanceReportPdfBlob = async (
  data: EventFinanceReportData,
  options?: EventFinancePdfOptions
): Promise<Blob> => {
  const doc = await generateEventFinanceReportPdfDoc(data, options)
  return doc.output('blob')
}
