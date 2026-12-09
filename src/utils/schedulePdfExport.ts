import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'
import { formatDocCodeWithDate, drawStandardPdfFooter } from '@/utils/pdfFooterHelper'

export interface SundayMassSlotExport {
  id: string
  dayName: 'Saturday' | 'Sunday'
  timeLabel: string
  servers: string[]
}

export interface WeekdayMassRowExport {
  timeLabel: string
  monday: string[]
  tuesday: string[]
  wednesday: string[]
  thursday: string[]
  friday: string[]
  saturday: string[]
}

export interface LiturgicalCelebrationExport {
  id: string
  celebration: string
  timeAndDate: string
  vestment: string
}

export interface ServiceScheduleExportData {
  monthYearTitle: string // e.g. "DECEMBER 2025"
  sundayMasses: SundayMassSlotExport[]
  weekdayMasses: WeekdayMassRowExport[]
  celebrations: LiturgicalCelebrationExport[]
}

const loadImage = (url: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'Anonymous'
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = url
  })
}

/**
 * Generates the jsPDF Document object for the Service Assignment Schedule.
 */
export const generateSchedulePdfDoc = async (
  data: ServiceScheduleExportData,
  printStyle?: Partial<PdfPrintSettings>
): Promise<jsPDF> => {
  const style = resolvePdfPrintMetrics(printStyle)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: style.format
  })

  const isCrisp = style.settings.contrastMode === 'print_crisp'
  const dayHeaderFill: [number, number, number] = isCrisp ? [241, 245, 249] : [226, 240, 217]
  const labelHeaderFill: [number, number, number] = isCrisp ? [241, 245, 249] : [217, 225, 242]
  const headFont = style.sizes.denseTableHead
  const bodyFont = style.sizes.denseTableBody
  const sectionGap = Math.max(4, style.spacing.sectionSpacing - 1.5)

  const pageWidth = doc.internal.pageSize.getWidth()
  const leftMargin = 10
  const rightMargin = 10
  const contentWidth = pageWidth - leftMargin - rightMargin

  // 1. Prepare Logos
  let logoLeft: HTMLImageElement | null = null
  let logoRight: HTMLImageElement | null = null

  try {
    logoLeft = await loadImage('/parish-logo.png')
  } catch {
    try {
      logoLeft = await loadImage('/favicon/favicon.png')
    } catch {
      try {
        logoLeft = await loadImage('/favicon/icon-192.png')
      } catch {
        // Fallback
      }
    }
  }

  try {
    logoRight = await loadImage('/ministy_logo.jpg')
  } catch {
    // Fallback
  }

  // 2. Draw Uniform Official Header
  // Left: Parish Information
  doc.setFont('times', 'bolditalic')
  doc.setFontSize(style.sizes.headerOrg + 1)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('Ministry of Altar Servers', leftMargin, 11)

  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.headerSub)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('SACRED HEART OF JESUS PARISH - MBS', leftMargin, 16)

  doc.setFont(style.font, 'normal')
  doc.setFontSize(Math.max(8, style.sizes.headerSub - 0.5))
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('Pilar Rd., Morning Breeze Subdivision, Caloocan City', leftMargin, 20)

  // Center: Dual Logos
  const logoSize = 17
  const centerCenterX = pageWidth / 2
  const logoTopY = 5.5
  if (logoLeft && logoRight) {
    doc.addImage(logoLeft, 'PNG', centerCenterX - logoSize - 2, logoTopY, logoSize, logoSize)
    doc.addImage(logoRight, 'JPEG', centerCenterX + 2, logoTopY, logoSize, logoSize)
  } else if (logoRight) {
    doc.addImage(logoRight, 'JPEG', centerCenterX - logoSize / 2, logoTopY, logoSize, logoSize)
  } else if (logoLeft) {
    doc.addImage(logoLeft, 'PNG', centerCenterX - logoSize / 2, logoTopY, logoSize, logoSize)
  }

  // Right: Title & Month/Year
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.docTitle)
  doc.setTextColor(...style.colors.textPrimary)
  const mainTitleText = 'Service Assignment Schedule'
  const titleWidth = doc.getTextWidth(mainTitleText)
  const titleRightX = pageWidth - rightMargin - titleWidth
  doc.text(mainTitleText, titleRightX, 13)

  // Underline for title
  doc.setDrawColor(...style.colors.textPrimary)
  doc.setLineWidth(0.5)
  doc.line(titleRightX, 14.2, titleRightX + titleWidth, 14.2)

  // Month & Year
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  const monthText = data.monthYearTitle.trim().toUpperCase()
  const monthWidth = doc.getTextWidth(monthText)
  doc.text(monthText, pageWidth - rightMargin - monthWidth, 21.5)

  // Header bottom border line
  doc.setDrawColor(...style.colors.textPrimary)
  doc.setLineWidth(0.5)
  doc.line(leftMargin, 25, pageWidth - rightMargin, 25)

  let currentY = 29.5

  // --- SECTION 1: SUNDAY MASSES (ACV) ---
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('SUNDAY MASSES (ACV)', pageWidth / 2, currentY, { align: 'center' })
  currentY += 2.5

  const sundaySlots = data.sundayMasses.length > 0 ? data.sundayMasses : []
  const satSlots = sundaySlots.filter(s => s.dayName === 'Saturday')
  const sunSlots = sundaySlots.filter(s => s.dayName === 'Sunday')

  const serversColWidth = 18

  const headRow1: any[] = [
    { content: '', styles: { fillColor: labelHeaderFill } }
  ]
  if (satSlots.length > 0) {
    headRow1.push({
      content: 'Saturday',
      colSpan: satSlots.length,
      styles: { halign: 'center', fillColor: dayHeaderFill, fontStyle: 'bold' as const, fontSize: headFont }
    })
  }
  if (sunSlots.length > 0) {
    headRow1.push({
      content: 'Sunday',
      colSpan: sunSlots.length,
      styles: { halign: 'center', fillColor: dayHeaderFill, fontStyle: 'bold' as const, fontSize: headFont }
    })
  }

  const headRow2: any[] = [
    { content: '', styles: { fillColor: labelHeaderFill } }
  ]
  sundaySlots.forEach(slot => {
    headRow2.push({
      content: slot.timeLabel,
      styles: { halign: 'center', fillColor: dayHeaderFill, fontStyle: 'bold' as const, fontSize: Math.max(8, headFont - 1) }
    })
  })

  // Body Row: "Servers" on the left, then list of servers in each column
  const bodyRow: any[] = [
    {
      content: 'Servers',
      styles: {
        fillColor: labelHeaderFill,
        fontStyle: 'bold' as const,
        halign: 'center',
        valign: 'middle',
        fontSize: headFont
      }
    }
  ]

  sundaySlots.forEach(slot => {
    const listText = slot.servers.length > 0 ? slot.servers.join('\n') : '----'
    bodyRow.push({
      content: listText,
      styles: {
        fillColor: [255, 255, 255],
        halign: 'center',
        valign: 'top',
        fontSize: bodyFont,
        cellPadding: Math.max(1.5, style.sizes.cellPadding - 0.3)
      }
    })
  })

  autoTable(doc, {
    startY: currentY,
    margin: { left: leftMargin, right: rightMargin },
    head: [headRow1, headRow2],
    body: [bodyRow],
    theme: 'grid',
    styles: {
      font: style.font,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      textColor: style.colors.textPrimary,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: serversColWidth }
    }
  })

  currentY = (doc as any).lastAutoTable.finalY + sectionGap

  // --- SECTION 2: WEEKDAY MASSES (SSV) ---
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('WEEKDAY MASSES (SSV)', pageWidth / 2, currentY, { align: 'center' })
  currentY += 2.5

  const weekdayCols = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const weekdayHead: any[] = [
    { content: 'Time \\ Day', styles: { fillColor: labelHeaderFill, halign: 'center', fontStyle: 'bold' as const, fontSize: headFont } },
    ...weekdayCols.map(day => ({
      content: day,
      styles: { fillColor: dayHeaderFill, halign: 'center', fontStyle: 'bold' as const, fontSize: headFont }
    }))
  ]

  const weekdayBodyRows: any[] = data.weekdayMasses.map(row => {
    return [
      {
        content: row.timeLabel,
        styles: { fillColor: labelHeaderFill, halign: 'center', valign: 'middle', fontStyle: 'bold' as const, fontSize: bodyFont }
      },
      { content: row.monday.length > 0 ? row.monday.join('\n') : '----', styles: { halign: 'center', valign: 'middle', fontSize: bodyFont } },
      { content: row.tuesday.length > 0 ? row.tuesday.join('\n') : '----', styles: { halign: 'center', valign: 'middle', fontSize: bodyFont } },
      { content: row.wednesday.length > 0 ? row.wednesday.join('\n') : '----', styles: { halign: 'center', valign: 'middle', fontSize: bodyFont } },
      { content: row.thursday.length > 0 ? row.thursday.join('\n') : '----', styles: { halign: 'center', valign: 'middle', fontSize: bodyFont } },
      { content: row.friday.length > 0 ? row.friday.join('\n') : '----', styles: { halign: 'center', valign: 'middle', fontSize: bodyFont } },
      { content: row.saturday.length > 0 ? row.saturday.join('\n') : '----', styles: { halign: 'center', valign: 'middle', fontSize: bodyFont } }
    ]
  })

  const timeDayWidth = 28
  const dayColWidth = (contentWidth - timeDayWidth) / 6

  autoTable(doc, {
    startY: currentY,
    margin: { left: leftMargin, right: rightMargin },
    head: [weekdayHead],
    body: weekdayBodyRows,
    theme: 'grid',
    styles: {
      font: style.font,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      textColor: style.colors.textPrimary,
      cellPadding: Math.max(1.6, style.sizes.cellPadding - 0.2),
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: timeDayWidth },
      1: { cellWidth: dayColWidth },
      2: { cellWidth: dayColWidth },
      3: { cellWidth: dayColWidth },
      4: { cellWidth: dayColWidth },
      5: { cellWidth: dayColWidth },
      6: { cellWidth: dayColWidth }
    }
  })

  currentY = (doc as any).lastAutoTable.finalY + sectionGap

  // --- SECTION 3: OTHER LITURGICAL CELEBRATIONS ---
  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.sectionTitle)
  doc.setTextColor(...style.colors.textPrimary)
  doc.text('OTHER LITURGICAL CELEBRATIONS', pageWidth / 2, currentY, { align: 'center' })
  currentY += 2.5

  const celebrationsHead: any[] = [
    { content: 'Celebration', styles: { fillColor: dayHeaderFill, halign: 'center', fontStyle: 'bold' as const, fontSize: headFont } },
    { content: 'Time and Date', styles: { fillColor: dayHeaderFill, halign: 'center', fontStyle: 'bold' as const, fontSize: headFont } },
    { content: 'Vestment', styles: { fillColor: dayHeaderFill, halign: 'center', fontStyle: 'bold' as const, fontSize: headFont } }
  ]

  const celebrationsBody: any[] = data.celebrations.map(c => [
    {
      content: c.celebration,
      styles: { fillColor: labelHeaderFill, halign: 'center', valign: 'middle', fontStyle: 'bold' as const, fontSize: bodyFont }
    },
    {
      content: c.timeAndDate,
      styles: { fillColor: [255, 255, 255], halign: 'center', valign: 'middle', fontSize: bodyFont, cellPadding: style.sizes.cellPadding }
    },
    {
      content: c.vestment,
      styles: { fillColor: [255, 255, 255], halign: 'center', valign: 'middle', fontSize: bodyFont, cellPadding: style.sizes.cellPadding }
    }
  ])

  const celebColWidth = 44
  const vestmentColWidth = 65
  const timeDateColWidth = contentWidth - celebColWidth - vestmentColWidth

  autoTable(doc, {
    startY: currentY,
    margin: { left: leftMargin, right: rightMargin },
    head: [celebrationsHead],
    body: celebrationsBody,
    theme: 'grid',
    styles: {
      font: style.font,
      lineColor: style.colors.border,
      lineWidth: style.colors.lineWidth,
      textColor: style.colors.textPrimary,
      overflow: 'linebreak'
    },
    columnStyles: {
      0: { cellWidth: celebColWidth },
      1: { cellWidth: timeDateColWidth },
      2: { cellWidth: vestmentColWidth }
    }
  })

  // 3. Draw Standard Uniform Footer
  const docCode = formatDocCodeWithDate('SAS')
  const totalPages = (doc as any).internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    drawStandardPdfFooter(doc, i, docCode, {
      leftMargin,
      rightMargin,
      bottomMargin: 6,
      footerLineOffset: 9,
      printStyle: style.settings
    })
  }

  return doc
}

/**
 * Downloads the generated PDF to user's device.
 */
export const downloadSchedulePdfLongLandscape = async (
  data: ServiceScheduleExportData,
  filename?: string,
  printStyle?: Partial<PdfPrintSettings>
): Promise<void> => {
  const doc = await generateSchedulePdfDoc(data, printStyle)
  const docCode = formatDocCodeWithDate('SAS')
  const finalFilename = filename || `${docCode}.pdf`
  doc.save(finalFilename)
}

export const generateSchedulePdfBlob = async (
  data: ServiceScheduleExportData,
  printStyle?: Partial<PdfPrintSettings>
): Promise<Blob> => {
  const doc = await generateSchedulePdfDoc(data, printStyle)
  return doc.output('blob')
}

/**
 * Directly prints the generated PDF.
 */
export const printSchedulePdf = async (
  data: ServiceScheduleExportData,
  printStyle?: Partial<PdfPrintSettings>
): Promise<void> => {
  const doc = await generateSchedulePdfDoc(data, printStyle)
  doc.autoPrint()
  const blob = doc.output('blob')
  const blobUrl = URL.createObjectURL(blob)
  const printWindow = window.open(blobUrl, '_blank')
  if (printWindow) {
    printWindow.focus()
  } else {
    // Fallback if popup blocked
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.src = blobUrl
    document.body.appendChild(iframe)
    iframe.onload = () => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }
  }
}

/**
 * Backward compatibility alias
 */
export const downloadSchedulePdfLongPortrait = downloadSchedulePdfLongLandscape

