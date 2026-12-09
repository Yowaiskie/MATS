import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { FinanceFundRequest, FundRequestSource } from '@/types/finance'
import type { SignatureConfig } from '@/types/signature'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'
import { renderPdfSignatures } from '@/utils/pdfSignatureHelper'
import { formatDocCodeWithDate, applyStandardPdfFooters } from '@/utils/pdfFooterHelper'

const resolveDateValue = (d: unknown): Date | null => {
  if (!d) return null
  if (d instanceof Date) return isNaN(d.getTime()) ? null : d
  if (typeof d === 'object') {
    if ('toDate' in d && typeof (d as { toDate: unknown }).toDate === 'function') {
      const parsed = (d as { toDate: () => Date }).toDate()
      return isNaN(parsed.getTime()) ? null : parsed
    }
    if ('seconds' in d && typeof (d as { seconds: unknown }).seconds === 'number') {
      const parsed = new Date((d as { seconds: number }).seconds * 1000)
      return isNaN(parsed.getTime()) ? null : parsed
    }
  }
  if (typeof d === 'string') {
    const trimmed = d.trim()
    if (!trimmed) return null
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? new Date(trimmed.replace(/-/g, '/'))
      : new Date(trimmed)
    return isNaN(parsed.getTime()) ? null : parsed
  }
  return null
}

const formatDateUpper = (d: unknown): string => {
  if (!d) return ''
  const dateObj = resolveDateValue(d)
  if (!dateObj) return String(d).toUpperCase()
  return dateObj.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).toUpperCase()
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

export interface FundRequisitionPdfOptions {
  documentDate?: string
  fromMinistry?: string
  fundSource?: FundRequestSource
  purpose?: string
  participants?: string
  dateNeeded?: string
  venue?: string
  assembly?: string
  signatureConfig?: SignatureConfig
  printStyle?: Partial<PdfPrintSettings>
}

export const generateFundRequisitionPdfDoc = async (
  request: FinanceFundRequest,
  options?: FundRequisitionPdfOptions
): Promise<jsPDF> => {
  const style = resolvePdfPrintMetrics(options?.printStyle)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: style.format
  })

  const pageWidth = doc.internal.pageSize.getWidth()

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

  // 2. Uniform Header Helper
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

    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.headerSub)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('Sacred Heart of Jesus Parish - MBS', 14, 15.2)
    doc.setFont(style.font, 'normal')
    doc.text('Pilar Rd., Morning Breeze Subdivision, Caloocan City', 14, 19.5)

    // Horizontal Header Divider Line
    doc.setDrawColor(...style.colors.textPrimary)
    doc.setLineWidth(0.65)
    doc.line(14, 22.5, pageWidth - 14, 22.5)
  }

  // Draw Page 1 header
  drawUniformHeader()

  let cursorY = 28

  // Top Right: Requisition Date (date created, independent from Date Needed)
  const rawDate = options?.documentDate || request.createdAt || new Date()
  const reqDateStr = formatDateUpper(rawDate)
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.body)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text(reqDateStr, pageWidth - 14, cursorY, { align: 'right' })

  // Spacing between Date and Details block (no line above From)
  cursorY += Math.max(5.5, style.spacing.sectionSpacing)

  // Details block
  const lineHeight = style.sizes.lineHeight
  const labelX = 14
  const valueX = 44

  const fromText = options?.fromMinistry?.trim() || request.fromMinistry?.trim() || 'The MINISTRY OF ALTAR SERVERS'
  const purposeVal = options?.purpose || request.purpose || request.title || 'N/A'
  const participantsVal = options?.participants || request.participants || 'N/A'
  const dateNeededVal = formatDateUpper(options?.dateNeeded || request.dateNeeded || '') || 'N/A'
  const venueVal = options?.venue || request.venue || 'N/A'
  const assemblyVal = options?.assembly || request.assembly || 'N/A'

  // From
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.body)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('From:', labelX, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(fromText, valueX, cursorY)
  cursorY += lineHeight

  // Purpose
  doc.setFont(style.font, 'bold')
  doc.text('Purpose:', labelX, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(purposeVal, valueX, cursorY)
  cursorY += lineHeight

  // Participants
  doc.setFont(style.font, 'bold')
  doc.text('Participants:', labelX, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(participantsVal, valueX, cursorY)
  cursorY += lineHeight

  // Date needed
  doc.setFont(style.font, 'bold')
  doc.text('Date needed:', labelX, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(dateNeededVal, valueX, cursorY)
  cursorY += lineHeight

  // Venue
  doc.setFont(style.font, 'bold')
  doc.text('Venue:', labelX, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(venueVal, valueX, cursorY)
  cursorY += lineHeight

  // Assembly
  doc.setFont(style.font, 'bold')
  doc.text('Assembly:', labelX, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(assemblyVal, valueX, cursorY)

  // Bottom line of details block
  cursorY += 2.5
  doc.setDrawColor(...style.colors.textPrimary)
  doc.setLineWidth(0.65)
  doc.line(14, cursorY, pageWidth - 14, cursorY)

  // Section title: Expected Expenses:
  cursorY += style.spacing.sectionSpacing
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('Expected Expenses:', 14, cursorY)
  cursorY += 3

  // Prepare table data
  const validExpenses = (request.expectedExpenses || []).filter(item => (item.intendedUse && item.intendedUse.trim()) || Number(String(item.amount || 0).replace(/,/g, '')) > 0)
  const expenses = validExpenses.length > 0
    ? validExpenses
    : [
        {
          id: '1',
          intendedUse: request.purpose || request.title || 'Cash Advance / Fund Allocation',
          unitPrice: `₱${(request.requestedAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
          quantity: '1 lot',
          amount: Number(request.requestedAmount) || 0
        }
      ]

  const totalAmount = expenses.reduce((sum, item) => sum + (Number(String(item.amount || 0).replace(/,/g, '')) || 0), 0)

  const tableBody = expenses.map(item => [
    item.intendedUse || '-',
    item.unitPrice || '-',
    item.quantity || '-',
    `P ${(Number(String(item.amount || 0).replace(/,/g, '')) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  ])

  // Append Total row
  tableBody.push([
    { content: 'TOTAL', colSpan: 3, styles: { fontStyle: 'bold', fontSize: style.sizes.tableHead, halign: 'left', textColor: style.colors.textPrimary } } as any,
    { content: `P ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { fontStyle: 'bold', fontSize: style.sizes.tableHead, halign: 'right', textColor: style.colors.textPrimary } } as any
  ])

  autoTable(doc, {
    startY: cursorY,
    head: [['Intended Use', 'Unit Price', 'Quantity', 'Amount']],
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: style.colors.headFill,
      textColor: style.colors.headText,
      fontStyle: 'bold',
      fontSize: style.sizes.tableHead,
      halign: 'center',
      lineColor: style.colors.border,
      lineWidth: 0.35
    },
    bodyStyles: {
      textColor: style.colors.textPrimary,
      fontSize: style.sizes.tableBody,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      cellPadding: style.sizes.cellPadding
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 'auto' },
      1: { halign: 'center', cellWidth: 42 },
      2: { halign: 'center', cellWidth: 34 },
      3: { halign: 'right', cellWidth: 34 }
    },
    styles: {
      font: style.font,
      overflow: 'linebreak'
    },
    margin: { left: 14, right: 14 }
  })

  // Final table Y coordinate
  const lastTableY = (doc as any).lastAutoTable?.finalY || cursorY + 40

  // Render Signatures
  const shouldRenderSignatures = options?.signatureConfig ? options.signatureConfig.enabled : true
  const signatories = options?.signatureConfig?.enabled && options.signatureConfig.signatories?.length > 0
    ? options.signatureConfig.signatories
    : options?.signatureConfig
      ? []
      : [
          {
            id: 'req-sig-1',
            label: 'Requesting officer:',
            name: request.requestedByName || 'REQUESTING OFFICER',
            title: 'Officer, Ministry of Altar Servers',
            organization: 'Sacred Heart of Jesus Parish - MBS',
            column: 1 as const
          },
          {
            id: 'req-sig-2',
            label: 'Approved by:',
            name: request.approvedByName || 'Bro. KYLE VINCENT MADRIAGA',
            title: 'Coordinator, Ministry of Altar Servers',
            organization: 'Sacred Heart of Jesus Parish - MBS',
            column: 2 as const
          }
        ]

  if (shouldRenderSignatures && signatories.length > 0) {
    renderPdfSignatures(doc, signatories, lastTableY + style.spacing.signatureTopMargin, {
      leftMargin: 14,
      rightMargin: 14,
      lineWidth: 70,
      bottomMargin: 14,
      printStyle: style.settings,
      onNewPageRequired: () => {
        drawUniformHeader()
      }
    })
  }

  // Apply uniform standard footer across all pages
  const docCode = formatDocCodeWithDate('FRQ', options?.documentDate || request.createdAt || new Date())
  applyStandardPdfFooters(doc, docCode, { leftMargin: 14, rightMargin: 14, printStyle: style.settings })

  return doc
}

export const downloadFundRequisitionPdf = async (
  request: FinanceFundRequest,
  options?: FundRequisitionPdfOptions
): Promise<void> => {
  const doc = await generateFundRequisitionPdfDoc(request, options)
  const safeFilename = `Fund_Requisition_${request.referenceNumber || 'Voucher'}_${request.dateNeeded || 'Date'}.pdf`
  doc.save(safeFilename)
}

export const generateFundRequisitionPdfBlob = async (
  request: FinanceFundRequest,
  options?: FundRequisitionPdfOptions
): Promise<Blob> => {
  const doc = await generateFundRequisitionPdfDoc(request, options)
  return doc.output('blob')
}
