import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Member } from '@/types/member'
import type { SignatureConfig } from '@/types/signature'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import {
  EVENT_GROUP_COLORS,
  type EventServiceGroup,
  type EventServiceScheduleConfig,
  type EventServiceSlot
} from '@/types/eventSchedule'
import {
  getMemberNicknameDisplay,
  resolveSlotServerLabel
} from '@/services/eventScheduleService'
import { resolvePdfPrintMetrics } from '@/utils/pdfPrintStyle'
import { createEventPdfHeader } from '@/utils/eventPdfHeaderHelper'
import { renderPdfSignatures } from '@/utils/pdfSignatureHelper'
import { applyStandardPdfFooters, formatDocCodeWithDate } from '@/utils/pdfFooterHelper'

export interface EventServiceSchedulePdfOptions {
  documentTitle?: string
  nameDisplayMode?: 'nickname' | 'fullname'
  signatureConfig?: SignatureConfig
  printStyle?: Partial<PdfPrintSettings>
}

function formatShortDate(dateStr: string, includeYear = false): string {
  if (!dateStr) return '-'
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (isNaN(parsed.getTime())) return dateStr
  const month = parsed.toLocaleDateString('en-US', { month: 'short' })
  const day = parsed.getDate()
  if (includeYear) {
    return `${month}. ${day}, ${parsed.getFullYear()}`
  }
  return `${month}. ${day}`
}

function formatDayOfWeek(dateStr: string): string {
  if (!dateStr) return '-'
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (isNaN(parsed.getTime())) return '-'
  return parsed.toLocaleDateString('en-US', { weekday: 'long' })
}

function computeRunSpans(keys: string[]): number[] {
  const spans = Array.from({ length: keys.length }, () => 0)
  let i = 0
  while (i < keys.length) {
    const current = keys[i]
    let j = i + 1
    while (j < keys.length && keys[j] === current && current !== '') {
      j += 1
    }
    spans[i] = j - i
    i = j
  }
  return spans
}

function resolveGroupFillColor(
  slot: EventServiceSlot,
  groups: EventServiceGroup[],
  isCrisp: boolean
): [number, number, number] | undefined {
  if (slot.assignmentType !== 'group' || !slot.groupId) return undefined
  const group = groups.find(g => g.id === slot.groupId)
  if (!group) return undefined
  const meta = EVENT_GROUP_COLORS[group.color] || EVENT_GROUP_COLORS.blue
  return isCrisp ? meta.pdfCrispFill : meta.pdfFill
}

export const generateEventServiceSchedulePdfDoc = async (
  config: EventServiceScheduleConfig,
  members: Member[],
  options?: EventServiceSchedulePdfOptions
): Promise<jsPDF> => {
  const style = resolvePdfPrintMetrics(options?.printStyle)
  const isCrisp = style.settings.contrastMode === 'print_crisp'
  const nameMode = options?.nameDisplayMode || 'nickname'
  const memberMap = new Map<string, Member>()
  members.forEach(m => memberMap.set(m.id, m))

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: style.format
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const leftMargin = 14
  const rightMargin = 14
  const drawUniformHeader = await createEventPdfHeader(doc, style.settings)

  const titleText = (options?.documentTitle?.trim() || config.title || 'EVENT SERVICE SCHEDULE').toUpperCase()

  const drawPageChrome = () => {
    drawUniformHeader()
  }

  // Page 1 header & centered bold underlined document title
  drawPageChrome()

  doc.setFont(style.font, 'bold')
  doc.setFontSize(style.sizes.docTitle)
  doc.setTextColor(...style.colors.textPrimary)
  const titleWidth = doc.getTextWidth(titleText)
  const titleX = Math.max(leftMargin, (pageWidth - titleWidth) / 2)
  const titleY = 35.5
  doc.text(titleText, titleX, titleY)
  doc.setDrawColor(...style.colors.textPrimary)
  doc.setLineWidth(0.5)
  doc.line(titleX, titleY + 1.2, Math.min(pageWidth - rightMargin, titleX + titleWidth), titleY + 1.2)

  let currentY = 41
  const mainSlots = config.slots.filter(s => s.section === 'main')
  const specialSlots = config.slots.filter(s => s.section === 'special')

  const headFill: [number, number, number] = isCrisp ? [241, 245, 249] : [15, 23, 42]
  const headText: [number, number, number] = isCrisp ? [0, 0, 0] : [255, 255, 255]

  // 1. Main Novena / Daily Schedule Table (Image 1 layout)
  if (mainSlots.length > 0) {
    const daySpans = computeRunSpans(mainSlots.map(s => (s.dayNumber || '').trim()))
    // Scope DATE/DAY merges to the same Day number so a rowSpan never bridges across a page break
    const dateSpans = computeRunSpans(
      mainSlots.map(s => `${(s.dayNumber || '').trim()}|${s.date || ''}`)
    )
    const massSpans = computeRunSpans(
      mainSlots.map(s => `${(s.dayNumber || '').trim()}|${s.date}|${s.massLabel.trim()}`)
    )

    const bodyRows: any[][] = mainSlots.map((slot, idx) => {
      const row: any[] = []
      if (daySpans[idx] > 0) {
        row.push({
          content: slot.dayNumber || '',
          rowSpan: daySpans[idx],
          styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' }
        })
      }
      if (massSpans[idx] > 0) {
        row.push({
          content: slot.massLabel || '-',
          rowSpan: massSpans[idx],
          styles: { halign: 'center', valign: 'middle' }
        })
      }
      if (dateSpans[idx] > 0) {
        row.push({
          content: formatShortDate(slot.date, false),
          rowSpan: dateSpans[idx],
          styles: { halign: 'center', valign: 'middle' }
        })
        row.push({
          content: formatDayOfWeek(slot.date),
          rowSpan: dateSpans[idx],
          styles: { halign: 'center', valign: 'middle' }
        })
      }

      row.push({
        content: slot.timeLabel || '-',
        styles: { halign: 'center', valign: 'middle' }
      })

      const serverFill = resolveGroupFillColor(slot, config.groups, isCrisp)
      row.push({
        content: resolveSlotServerLabel(slot, config.groups),
        styles: {
          halign: 'center',
          valign: 'middle',
          fontStyle: 'bold',
          ...(serverFill ? { fillColor: serverFill } : { fillColor: [255, 255, 255] })
        }
      })

      return row
    })

    const mainCellPad =
      mainSlots.length >= 20
        ? Math.max(1.1, style.sizes.cellPadding - 0.9)
        : Math.max(1.5, style.sizes.cellPadding - 0.3)

    autoTable(doc, {
      startY: currentY,
      head: [['Day', 'MASS', 'DATE', 'DAY', 'TIME', 'SERVERS']],
      body: bodyRows,
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: style.font,
        fontSize: mainSlots.length >= 20 ? style.sizes.denseTableBody : style.sizes.tableBody,
        textColor: style.colors.textPrimary,
        lineColor: style.colors.border,
        lineWidth: style.colors.lineWidth,
        cellPadding: { top: mainCellPad, bottom: mainCellPad, left: 2, right: 2 },
        overflow: 'linebreak'
      },
      headStyles: {
        fillColor: headFill,
        textColor: headText,
        fontSize: style.sizes.tableHead,
        fontStyle: 'bold',
        halign: 'center',
        lineColor: style.colors.border,
        lineWidth: 0.3
      },
      columnStyles: {
        0: { cellWidth: 14 },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 26 },
        3: { cellWidth: 28 },
        4: { cellWidth: 26 },
        5: { cellWidth: 38 }
      },
      margin: { left: leftMargin, right: rightMargin, top: 34, bottom: 16 }
    })

    currentY = (doc as any).lastAutoTable?.finalY
      ? (doc as any).lastAutoTable.finalY + style.spacing.sectionSpacing
      : currentY + 40
  }

  // 2. Special Holiday Masses Table (Image 2 top section)
  if (specialSlots.length > 0) {
    if (currentY > doc.internal.pageSize.getHeight() - 55) {
      doc.addPage()
      currentY = 35
    }

    const massDateSpans = computeRunSpans(
      specialSlots.map(s => `${s.massLabel.trim()}|${s.date}`)
    )

    const specialRows: any[][] = specialSlots.map((slot, idx) => {
      const row: any[] = []
      if (massDateSpans[idx] > 0) {
        row.push({
          content: slot.massLabel.toUpperCase(),
          rowSpan: massDateSpans[idx],
          styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' }
        })
        row.push({
          content: formatShortDate(slot.date, true),
          rowSpan: massDateSpans[idx],
          styles: { halign: 'center', valign: 'middle' }
        })
        row.push({
          content: formatDayOfWeek(slot.date),
          rowSpan: massDateSpans[idx],
          styles: { halign: 'center', valign: 'middle' }
        })
      }

      row.push({
        content: slot.timeLabel || '-',
        styles: { halign: 'center', valign: 'middle' }
      })

      const serverFill = resolveGroupFillColor(slot, config.groups, isCrisp)
      row.push({
        content: resolveSlotServerLabel(slot, config.groups),
        styles: {
          halign: 'center',
          valign: 'middle',
          fontStyle: 'bold',
          ...(serverFill ? { fillColor: serverFill } : { fillColor: [255, 255, 255] })
        }
      })

      return row
    })

    autoTable(doc, {
      startY: currentY,
      head: [['MASS / OCCASION', 'DATE', 'DAY', 'TIME', 'SERVERS']],
      body: specialRows,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: style.font,
        fontSize: style.sizes.tableBody,
        textColor: style.colors.textPrimary,
        lineColor: style.colors.border,
        lineWidth: style.colors.lineWidth,
        cellPadding: Math.max(1.6, style.sizes.cellPadding - 0.2),
        overflow: 'linebreak'
      },
      headStyles: {
        fillColor: headFill,
        textColor: headText,
        fontSize: style.sizes.tableHead,
        fontStyle: 'bold',
        halign: 'center',
        lineColor: style.colors.border,
        lineWidth: 0.3
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 32 },
        2: { cellWidth: 28 },
        3: { cellWidth: 34 },
        4: { cellWidth: 42 }
      },
      margin: { left: leftMargin, right: rightMargin, top: 34, bottom: 16 }
    })

    currentY = (doc as any).lastAutoTable?.finalY
      ? (doc as any).lastAutoTable.finalY + style.spacing.sectionSpacing
      : currentY + 30
  }

  // 3. GROUPINGS Side-by-Side Roster Table (Image 2 bottom section)
  if (config.groups.length > 0) {
    if (currentY > doc.internal.pageSize.getHeight() - 55) {
      doc.addPage()
      currentY = 35
    }

    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.sectionTitle)
    doc.setTextColor(...style.colors.textPrimary)
    doc.text('GROUPINGS', pageWidth / 2, currentY, { align: 'center' })
    currentY += 3

    const groupNamesPerCol = config.groups.map(group =>
      group.memberIds.map(memberId => {
        const member = memberMap.get(memberId)
        return member ? getMemberNicknameDisplay(member, nameMode) : memberId
      })
    )

    const maxRows = Math.max(1, ...groupNamesPerCol.map(list => list.length))
    const groupingsHead = [
      config.groups.map(g => ({
        content: g.name,
        styles: {
          halign: 'center' as const,
          fontStyle: 'bold' as const,
          fillColor: [255, 255, 255] as [number, number, number],
          textColor: style.colors.textPrimary
        }
      }))
    ]

    const groupingsBody: any[][] = []
    for (let r = 0; r < maxRows; r++) {
      groupingsBody.push(
        config.groups.map((group, colIdx) => {
          const nameText = groupNamesPerCol[colIdx][r] || ''
          const meta = EVENT_GROUP_COLORS[group.color] || EVENT_GROUP_COLORS.blue
          const fill = isCrisp ? meta.pdfCrispFill : meta.pdfFill
          return {
            content: nameText,
            styles: {
              halign: 'center' as const,
              valign: 'middle' as const,
              fontStyle: nameText ? ('bold' as const) : ('normal' as const),
              fillColor: nameText ? fill : ([255, 255, 255] as [number, number, number])
            }
          }
        })
      )
    }

    autoTable(doc, {
      startY: currentY,
      head: groupingsHead,
      body: groupingsBody,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: style.font,
        fontSize: style.sizes.tableBody,
        textColor: style.colors.textPrimary,
        lineColor: style.colors.border,
        lineWidth: style.colors.lineWidth,
        cellPadding: style.sizes.cellPadding
      },
      headStyles: {
        fontSize: style.sizes.tableHead,
        lineColor: style.colors.border,
        lineWidth: 0.3
      },
      margin: { left: leftMargin, right: rightMargin, top: 34, bottom: 16 }
    })

    currentY = (doc as any).lastAutoTable?.finalY
      ? (doc as any).lastAutoTable.finalY + 6
      : currentY + 30
  }

  // 4. Vestment / Footer Note
  if (config.vestmentNote?.trim()) {
    if (currentY > doc.internal.pageSize.getHeight() - 24) {
      doc.addPage()
      currentY = 36
    }
    doc.setFont(style.font, 'bold')
    doc.setFontSize(style.sizes.tableBody)
    doc.setTextColor(...style.colors.textPrimary)
    const noteLines = doc.splitTextToSize(config.vestmentNote.trim(), pageWidth - leftMargin - rightMargin) as string[]
    doc.text(noteLines, leftMargin, currentY)
    currentY += noteLines.length * style.sizes.lineHeight + 2
  }

  // 5. Optional Dynamic Signatures
  if (options?.signatureConfig?.enabled && options.signatureConfig.signatories.length > 0) {
    renderPdfSignatures(doc, options.signatureConfig.signatories, currentY + style.spacing.signatureTopMargin - 4, {
      leftMargin,
      rightMargin,
      bottomMargin: 18,
      topMarginOnNewPage: 36,
      printStyle: style.settings
    })
  }

  // 6. Uniform Official Dual-Logo Header on all pages
  const totalPages = (doc as any).internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    drawUniformHeader()
  }

  // 7. Standard Uniform Footer on all pages
  const docCode = formatDocCodeWithDate('ESG', new Date())
  applyStandardPdfFooters(doc, docCode, {
    leftMargin,
    rightMargin,
    printStyle: style.settings
  })

  return doc
}

export const downloadEventServiceSchedulePdf = async (
  config: EventServiceScheduleConfig,
  members: Member[],
  options?: EventServiceSchedulePdfOptions
): Promise<void> => {
  const doc = await generateEventServiceSchedulePdfDoc(config, members, options)
  const safeTitle = (options?.documentTitle || config.title || 'Event_Service_Schedule')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 80)
  doc.save(`${safeTitle}_${new Date().toISOString().slice(0, 10)}.pdf`)
}

export const generateEventServiceSchedulePdfBlob = async (
  config: EventServiceScheduleConfig,
  members: Member[],
  options?: EventServiceSchedulePdfOptions
): Promise<Blob> => {
  const doc = await generateEventServiceSchedulePdfDoc(config, members, options)
  return doc.output('blob')
}
