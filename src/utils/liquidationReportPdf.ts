import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { FinanceFundRequest } from '@/types/finance'
import type { SignatureConfig } from '@/types/signature'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'
import { renderPdfSignatures } from '@/utils/pdfSignatureHelper'
import { formatDocCodeWithDate, applyStandardPdfFooters } from '@/utils/pdfFooterHelper'

const formatDateUpper = (d: Date | string): string => {
  if (!d) return ''
  const dateObj = typeof d === 'string' ? new Date(d.replace(/-/g, '/')) : d
  if (isNaN(dateObj.getTime())) return String(d).toUpperCase()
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

export interface LiquidationReportPdfOptions {
  liquidationTo?: string
  liquidationToTitle?: string
  liquidationFrom?: string
  liquidationSubject?: string
  liquidationDate?: string
  signatureConfig?: SignatureConfig
  tablePadding?: number
  sectionSpacing?: number
  signatureTopMargin?: number
  printStyle?: Partial<PdfPrintSettings>
}

export const generateLiquidationReportPdfDoc = async (
  request: FinanceFundRequest,
  options?: LiquidationReportPdfOptions
): Promise<jsPDF> => {
  const style = resolvePdfPrintMetrics(options?.printStyle)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: style.format
  })

  const pageWidth = doc.internal.pageSize.getWidth()

  const tablePadding = options?.tablePadding ?? style.sizes.cellPadding
  const sectionSpacing = options?.sectionSpacing ?? style.spacing.sectionSpacing
  const signatureTopMargin = options?.signatureTopMargin ?? style.spacing.signatureTopMargin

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

  // Helper to draw clean uniform letterhead
  const drawUniformHeader = () => {
    // Dual Logos on Right Side (Parish & Ministry)
    if (logoParish && logoMinistry) {
      try {
        doc.addImage(logoParish, 'PNG', pageWidth - 44, 5.5, 13, 13)
        doc.addImage(logoMinistry, 'JPEG', pageWidth - 28, 5.5, 13, 13)
      } catch {
        // Fallback
      }
    } else if (logoMinistry) {
      try {
        doc.addImage(logoMinistry, 'JPEG', pageWidth - 28, 5.5, 13, 13)
      } catch {
        // Fallback
      }
    } else if (logoParish) {
      try {
        doc.addImage(logoParish, 'PNG', pageWidth - 28, 5.5, 13, 13)
      } catch {
        // Fallback
      }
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

  drawUniformHeader()

  let cursorY = 27.5

  // Top Right: Date
  const rawDate = options?.liquidationDate || request.liquidationDate || (request.liquidatedAt ? new Date() : new Date())
  const repDateStr = formatDateUpper(rawDate)
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.body)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text(repDateStr, pageWidth - 14, cursorY, { align: 'right' })

  // Spacing gap between Date and Memo details block (To, From, Re)
  cursorY += Math.max(5.5, sectionSpacing)

  // Header Lines: To, From, Re
  const toName = options?.liquidationTo !== undefined ? options.liquidationTo.trim() : (request.liquidationTo?.trim() || 'Rev. Fr. ILDEFONSO DE GUZMAN JR.')
  const toTitle = options?.liquidationToTitle !== undefined ? options.liquidationToTitle.trim() : 'Parish Priest'
  const fromName = options?.liquidationFrom !== undefined ? options.liquidationFrom.trim() : (request.liquidationFrom?.trim() || 'MINISTRY OF ALTAR SERVERS')
  const reSubject = options?.liquidationSubject !== undefined ? options.liquidationSubject.trim() : 'Liquidation Report'

  // To:
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.body)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('To:', 14, cursorY)
  doc.setFont(style.font, 'bold')
  doc.text(toName || '-', 30, cursorY)
  if (toTitle) {
    cursorY += style.sizes.lineHeight
    doc.setFont(style.font, 'normal')
    doc.text(toTitle, 30, cursorY)
  }
  cursorY += style.sizes.lineHeight

  // From:
  doc.setFont(style.font, 'bold')
  doc.text('From:', 14, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(fromName, 30, cursorY)
  cursorY += style.sizes.lineHeight

  // Re:
  doc.setFont(style.font, 'bold')
  doc.text('Re:', 14, cursorY)
  doc.setFont(style.font, 'normal')
  doc.text(reSubject, 30, cursorY)
  cursorY += 4

  // Horizontal separator line under memo header
  doc.setDrawColor(...style.colors.textPrimary)
  doc.setLineWidth(0.6)
  doc.line(14, cursorY, pageWidth - 14, cursorY)
  cursorY += sectionSpacing

  // 1. Section: BUDGET INFO | SPONSORS
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('BUDGET INFO | SPONSORS', 14, cursorY)
  cursorY += 2.5

  const budgetSources = request.budgetSources !== undefined
    ? request.budgetSources
    : [
        {
          id: 'b1',
          description: `Parish Allocation (Ref: ${request.referenceNumber})`,
          amount: Number(request.releasedAmount || request.requestedAmount || 0)
        }
      ]

  const totalBudget = budgetSources.reduce((sum, b) => sum + (Number(String(b.amount || 0).replace(/,/g, '')) || 0), 0)

  const budgetTableBody = budgetSources.length > 0
    ? budgetSources.map(b => [
        b.description || '-',
        `P ${(Number(String(b.amount || 0).replace(/,/g, '')) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ])
    : [
        ['NO RECORDED BUDGET / INCOME', 'P 0.00']
      ]

  budgetTableBody.push([
    { content: 'TOTAL AMOUNT RECEIVED', styles: { fontStyle: 'bold', fontSize: style.sizes.tableHead, halign: 'center' } } as any,
    { content: `P ${totalBudget.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { fontStyle: 'bold', fontSize: style.sizes.tableHead, halign: 'right' } } as any
  ])

  autoTable(doc, {
    startY: cursorY,
    head: [['BUDGET / SOURCE DESCRIPTION', 'AMOUNT']],
    body: budgetTableBody,
    theme: 'grid',
    headStyles: {
      fillColor: style.colors.headFill,
      textColor: style.colors.headText,
      fontStyle: 'bold',
      fontSize: style.sizes.tableHead,
      halign: 'center',
      lineColor: style.colors.border,
      lineWidth: 0.3
    },
    bodyStyles: {
      textColor: style.colors.textPrimary,
      fontSize: style.sizes.tableBody,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      cellPadding: tablePadding
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 48 }
    },
    styles: { font: style.font, overflow: 'linebreak' },
    margin: { left: 14, right: 14 }
  })

  const table1Y = (doc as any).lastAutoTable?.finalY || cursorY + 20

  // 2. Section: EXPENSES
  cursorY = table1Y + sectionSpacing
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('EXPENSES', 14, cursorY)
  cursorY += 2.5

  const expenses = request.liquidationExpenses !== undefined
    ? request.liquidationExpenses
    : (request.expectedExpenses && request.expectedExpenses.length > 0)
    ? request.expectedExpenses.map(e => ({
        id: e.id,
        orNumber: 'NO O.R',
        description: e.intendedUse,
        amount: Number(String(e.amount || 0).replace(/,/g, '')) || 0
      }))
    : request.totalSpent
    ? [
        {
          id: 'e1',
          orNumber: 'NO O.R',
          description: request.purpose || request.title || 'Actual Procurement Expenses',
          amount: Number(request.totalSpent || 0)
        }
      ]
    : []

  const totalExpenses = expenses.reduce((sum, e) => sum + (Number(String(e.amount || 0).replace(/,/g, '')) || 0), 0)

  const expenseTableBody = expenses.length > 0
    ? expenses.map(e => {
        let orStr = (e.orNumber || '').trim()
        if (!orStr || orStr.toUpperCase() === 'NO O.R' || orStr.toUpperCase() === 'NO OR') {
          orStr = 'NO O.R'
        } else {
          const tokens = orStr.split(/[\n,;/]+/).map(t => t.trim()).filter(Boolean)
          if (tokens.length > 0) {
            orStr = tokens.map(item => {
              if (item.includes(': ') && !item.includes('(')) {
                const [lbl, ...rest] = item.split(': ')
                return `${lbl.trim()} (${rest.join(': ').trim()})`
              }
              return item
            }).join('\n')
          }
        }

        return [
          orStr,
          e.description || '-',
          `P ${(Number(String(e.amount || 0).replace(/,/g, '')) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        ]
      })
    : [
        ['-', 'NO RECORDED EXPENSES', 'P 0.00']
      ]

  expenseTableBody.push([
    { content: 'TOTAL', colSpan: 2, styles: { fontStyle: 'bold', fontSize: style.sizes.tableHead, halign: 'center' } } as any,
    { content: `P ${totalExpenses.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { fontStyle: 'bold', fontSize: style.sizes.tableHead, halign: 'right' } } as any
  ])

  autoTable(doc, {
    startY: cursorY,
    head: [['O.R. NUMBER', 'EXPENSE DESCRIPTION', 'AMOUNT']],
    body: expenseTableBody,
    theme: 'grid',
    headStyles: {
      fillColor: style.colors.headFill,
      textColor: style.colors.headText,
      fontStyle: 'bold',
      fontSize: style.sizes.tableHead,
      halign: 'center',
      lineColor: style.colors.border,
      lineWidth: 0.3
    },
    bodyStyles: {
      textColor: style.colors.textPrimary,
      fontSize: style.sizes.tableBody,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      cellPadding: tablePadding
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 46 },
      1: { halign: 'left', cellWidth: 'auto' },
      2: { halign: 'right', cellWidth: 46 }
    },
    styles: { font: style.font, overflow: 'linebreak' },
    margin: { left: 14, right: 14 }
  })

  const table2Y = (doc as any).lastAutoTable?.finalY || cursorY + 20

  // 3. Section: SUMMARY Table
  cursorY = table2Y + sectionSpacing
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('SUMMARY', 14, cursorY)
  cursorY += 2.5

  const returnedVal = Math.max(0, totalBudget - totalExpenses)
  const reimbursedVal = Math.max(0, totalExpenses - totalBudget)

  const summaryRows = [
    [
      { content: 'BUDGET', styles: { fontStyle: 'bold' as const, halign: 'center' as const } },
      { content: `P ${totalBudget.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { halign: 'center' as const } }
    ],
    [
      { content: 'EXPENSES', styles: { fontStyle: 'bold' as const, halign: 'center' as const } },
      { content: `P ${totalExpenses.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { halign: 'right' as const } }
    ],
    [
      { content: 'RETURNED', styles: { fontStyle: 'bold' as const, halign: 'center' as const } },
      { content: `P ${returnedVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { halign: 'right' as const } }
    ],
    [
      { content: 'REIMBURSED', styles: { fontStyle: 'bold' as const, halign: 'center' as const } },
      { content: `P ${reimbursedVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, styles: { halign: 'right' as const } }
    ]
  ]

  autoTable(doc, {
    startY: cursorY,
    body: summaryRows,
    theme: 'grid',
    bodyStyles: {
      textColor: style.colors.textPrimary,
      fontSize: style.sizes.tableBody,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      cellPadding: tablePadding
    },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 'auto' }
    },
    styles: { font: style.font },
    margin: { left: 14, right: 14 }
  })

  let table3Y = (doc as any).lastAutoTable?.finalY || cursorY + 20

  // 4. Signatures
  const shouldRenderSignatures = options?.signatureConfig ? options.signatureConfig.enabled : true
  const signatories = options?.signatureConfig?.enabled && options.signatureConfig.signatories?.length > 0
    ? options.signatureConfig.signatories
    : options?.signatureConfig
      ? []
      : [
          {
            id: 'liq-sig-1',
            label: 'Prepared by:',
            name: request.liquidatedByName || request.requestedByName || 'TREASURER / OFFICER',
            title: 'Treasurer, Ministry of Altar Servers',
            organization: 'Sacred Heart of Jesus Parish - MBS',
            column: 1 as const
          },
          {
            id: 'liq-sig-2',
            label: 'Noted by:',
            name: request.approvedByName || 'Bro. KYLE VINCENT MADRIAGA',
            title: 'Coordinator, Ministry of Altar Servers',
            organization: 'Sacred Heart of Jesus Parish - MBS',
            column: 2 as const
          },
          {
            id: 'liq-sig-3',
            label: 'Approved by:',
            name: toName || 'Rev. Fr. ILDEFONSO DE GUZMAN JR.',
            title: toTitle || '',
            organization: 'Sacred Heart of Jesus Parish - MBS',
            column: 2 as const
          }
        ]

  if (shouldRenderSignatures && signatories.length > 0) {
    renderPdfSignatures(doc, signatories, table3Y + signatureTopMargin, {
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
  const docCode = formatDocCodeWithDate('LQR', options?.liquidationDate || request.liquidationDate || request.dateNeeded)
  applyStandardPdfFooters(doc, docCode, { leftMargin: 14, rightMargin: 14, printStyle: style.settings })

  return doc
}

export const downloadLiquidationReportPdf = async (
  request: FinanceFundRequest,
  options?: LiquidationReportPdfOptions
): Promise<void> => {
  const doc = await generateLiquidationReportPdfDoc(request, options)
  const safeFilename = `Liquidation_Report_${request.referenceNumber || 'Report'}_${request.dateNeeded || 'Date'}.pdf`
  doc.save(safeFilename)
}

export const generateLiquidationReportPdfBlob = async (
  request: FinanceFundRequest,
  options?: LiquidationReportPdfOptions
): Promise<Blob> => {
  const doc = await generateLiquidationReportPdfDoc(request, options)
  return doc.output('blob')
}

export const getLiquidationReportPdfBlobUrl = async (
  request: FinanceFundRequest,
  options?: LiquidationReportPdfOptions
): Promise<string> => {
  const doc = await generateLiquidationReportPdfDoc(request, options)
  const blob = doc.output('blob')
  return URL.createObjectURL(blob)
}
