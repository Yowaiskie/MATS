import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { EventContribution } from '@/types/eventContribution'
import { createEventPdfHeader } from '@/utils/eventPdfHeaderHelper'

const formatDate = (d: Date): string => {
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

const formatTime = (d: Date): string => {
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

import type { SignatureConfig } from '@/types/signature'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'
import { renderPdfSignatures } from '@/utils/pdfSignatureHelper'
import { formatDocCodeWithDate, applyStandardPdfFooters } from '@/utils/pdfFooterHelper'

export interface ContributionReportData {
  eventName: string
  contributions: EventContribution[]
  filterDescription?: string
}

export interface ContributionPdfOptions {
  documentTitle?: string
  signatureConfig?: SignatureConfig
  printStyle?: Partial<PdfPrintSettings>
}

export const generateEventContributionReportPdfDoc = async (
  data: ContributionReportData,
  options?: ContributionPdfOptions
): Promise<jsPDF> => {
  const now = new Date()
  const dateStr = formatDate(now)
  const timeStr = formatTime(now)
  const style = resolvePdfPrintMetrics(options?.printStyle)

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: style.format,
  })

  const pageWidth = doc.internal.pageSize.getWidth()

  // Shared with Requirements so both reports use the same official header.
  const drawUniformHeader = await createEventPdfHeader(doc, style.settings)

  // 3. Document Title (Centered & Bold Underline Style)
  const defaultTitle = `EVENT CONTRIBUTIONS REPORT: ${data.eventName.toUpperCase()}`
  const titleText = (options?.documentTitle?.trim() || defaultTitle).toUpperCase()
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

  // 4. Sub-header Metadata Row
  doc.setFont(style.font, 'normal')
  doc.setFontSize(style.sizes.tableBody)
  doc.setTextColor(...style.colors.textPrimary)
  const leftMeta = data.filterDescription ? `Filter: ${data.filterDescription}` : `Event: ${data.eventName}`
  doc.text(leftMeta, 14, 45)
  doc.text(`Generated: ${dateStr} at ${timeStr}`, pageWidth - 14, 45, { align: 'right' })

  // 5. Summary Metrics Section (Total Received, Total Voided, Balance)
  const validContributions = data.contributions.filter(c => c.status !== 'voided')
  const totalAmount = validContributions.reduce((sum, c) => sum + c.amount, 0)
  const voidedCount = data.contributions.filter(c => c.status === 'voided').length

  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('COLLECTIONS SUMMARY', 14, 53)

  // Summary Card
  doc.setDrawColor(...style.colors.summaryBorder)
  doc.setLineWidth(style.colors.lineWidth)
  doc.setFillColor(...style.colors.summaryFill)
  doc.roundedRect(14, 56, pageWidth - 28, 14, 2, 2, 'FD')

  doc.setFontSize(style.sizes.tableBody)
  doc.setFont(style.font, 'bold')
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('Total Collections Recorded:', 18, 65)

  doc.setFont(style.font, 'bold')
  doc.setTextColor(...style.colors.positiveText)
  doc.text(`PHP ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 70, 65)

  doc.setFont(style.font, 'normal')
  doc.setTextColor(...style.colors.textPrimary)
  doc.text(`Valid Entries: ${validContributions.length}  |  Voided Entries: ${voidedCount}`, pageWidth - 18, 65, { align: 'right' })

  // 6. Table of Contributions
  const tableHead = [
    ['#', 'DATE', 'CONTRIBUTOR', 'PURPOSE', 'COLLECTOR (C/O)', 'METHOD', 'REF #', 'STATUS', 'AMOUNT']
  ]

  const tableBody = data.contributions.map((c, idx) => {
    let contributedDate = '-'
    if (c.contributedAt && typeof c.contributedAt === 'object' && 'seconds' in c.contributedAt) {
      contributedDate = new Date((c.contributedAt as any).seconds * 1000).toLocaleDateString()
    } else if (c.createdAt && typeof c.createdAt === 'object' && 'seconds' in c.createdAt) {
      contributedDate = new Date((c.createdAt as any).seconds * 1000).toLocaleDateString()
    }

    return [
      String(idx + 1),
      contributedDate,
      c.contributorName.toUpperCase(),
      c.purposeName.toUpperCase(),
      (c.collectedByName || '—').toUpperCase(),
      c.paymentMethod.toUpperCase(),
      (c.referenceNumber || '—').toUpperCase(),
      c.status.toUpperCase(),
      `P ${c.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}`
    ]
  })

  let currentY = 70 + style.spacing.sectionSpacing

  autoTable(doc, {
    startY: currentY,
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    showHead: 'everyPage',
    styles: { font: style.font, lineColor: style.colors.border, lineWidth: style.colors.lineWidth, overflow: 'linebreak' },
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
      0: { halign: 'center', cellWidth: 8, fontStyle: 'bold' },
      1: { cellWidth: 18 },
      2: { fontStyle: 'bold', cellWidth: 'auto' },
      3: { cellWidth: 25 },
      4: { cellWidth: 24 },
      5: { cellWidth: 16 },
      6: { cellWidth: 18 },
      7: { halign: 'center', cellWidth: 16 },
      8: { halign: 'right', fontStyle: 'bold', textColor: style.colors.textPrimary, cellWidth: 22 }
    },
    alternateRowStyles: {
      fillColor: style.colors.altRowFill
    },
    margin: { left: 14, right: 14, top: 34, bottom: 16 }
  })

  currentY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + style.spacing.signatureTopMargin : currentY + style.spacing.signatureTopMargin

  // 7. Draw dynamic signatures if enabled
  if (options?.signatureConfig?.enabled && options.signatureConfig.signatories.length > 0) {
    currentY = renderPdfSignatures(doc, options.signatureConfig.signatories, currentY, {
      leftMargin: 14,
      rightMargin: 14,
      bottomMargin: 18,
      topMarginOnNewPage: 34,
      printStyle: style.settings
    })
  }

  // 8. Draw uniform header across all generated pages
  const totalPages = (doc as any).internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    drawUniformHeader()
  }

  // Apply uniform standard footer across all pages
  const docCode = formatDocCodeWithDate('ECR', now)
  applyStandardPdfFooters(doc, docCode, { leftMargin: 14, rightMargin: 14, printStyle: style.settings })

  return doc
}

export const downloadEventContributionReportPdf = async (
  data: ContributionReportData,
  options?: ContributionPdfOptions
): Promise<void> => {
  const doc = await generateEventContributionReportPdfDoc(data, options)
  const safeEventName = data.eventName.replace(/[^a-z0-9]/gi, '_').toLowerCase()
  const filename = `Contributions_Report_${safeEventName}_${new Date().toISOString().split('T')[0]}.pdf`
  doc.save(filename)
}

export const generateEventContributionReportPdfBlob = async (
  data: ContributionReportData,
  options?: ContributionPdfOptions
): Promise<Blob> => {
  const doc = await generateEventContributionReportPdfDoc(data, options)
  return doc.output('blob')
}
