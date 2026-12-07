import {
  DEFAULT_PDF_PRINT_SETTINGS,
  type PdfContrastMode,
  type PdfDensityPreset,
  type PdfFontFamily,
  type PdfPaperSize,
  type PdfPrintSettings,
  type PdfTextScale
} from '@/types/pdfPrintStyle'

export const GLOBAL_PDF_PRINT_STORAGE_KEY = 'mats_pdf_print_style_global_v1'
export const LOCAL_PDF_PRINT_OVERRIDE_KEY = 'mats_pdf_print_style_override_v1'

export type RgbTuple = [number, number, number]

export interface ResolvedPdfSizes {
  headerOrg: number
  headerSub: number
  docTitle: number
  sectionTitle: number
  body: number
  tableHead: number
  tableBody: number
  denseTableHead: number
  denseTableBody: number
  sigLabel: number
  sigName: number
  sigTitle: number
  sigOrg: number
  footer: number
  lineHeight: number
  cellPadding: number
}

export interface ResolvedPdfColors {
  textPrimary: RgbTuple
  textSecondary: RgbTuple
  textMuted: RgbTuple
  border: RgbTuple
  lineWidth: number
  headFill: RgbTuple
  headText: RgbTuple
  altRowFill: RgbTuple
  summaryFill: RgbTuple
  summaryBorder: RgbTuple
  positiveText: RgbTuple
  negativeText: RgbTuple
  accentText: RgbTuple
}

export interface ResolvedPdfPrintMetrics {
  settings: PdfPrintSettings
  font: PdfFontFamily
  format: 'a4' | 'letter' | [number, number]
  sizes: ResolvedPdfSizes
  colors: ResolvedPdfColors
  spacing: {
    sectionSpacing: number
    signatureTopMargin: number
  }
}

const VALID_FONTS: PdfFontFamily[] = ['helvetica', 'times', 'courier']
const VALID_SCALES: PdfTextScale[] = ['compact', 'standard', 'large']
const VALID_CONTRAST: PdfContrastMode[] = ['print_crisp', 'colored_headers']
const VALID_PAPERS: PdfPaperSize[] = ['a4', 'letter', 'folio']

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value * 10) / 10))
}

export function normalizePdfPrintSettings(
  input?: Partial<PdfPrintSettings> | null,
  base: PdfPrintSettings = DEFAULT_PDF_PRINT_SETTINGS
): PdfPrintSettings {
  const raw = input || {}
  return {
    fontFamily: VALID_FONTS.includes(raw.fontFamily as PdfFontFamily)
      ? (raw.fontFamily as PdfFontFamily)
      : base.fontFamily,
    textScale: VALID_SCALES.includes(raw.textScale as PdfTextScale)
      ? (raw.textScale as PdfTextScale)
      : base.textScale,
    contrastMode: VALID_CONTRAST.includes(raw.contrastMode as PdfContrastMode)
      ? (raw.contrastMode as PdfContrastMode)
      : base.contrastMode,
    paperSize: VALID_PAPERS.includes(raw.paperSize as PdfPaperSize)
      ? (raw.paperSize as PdfPaperSize)
      : base.paperSize,
    sectionSpacing: clamp(
      typeof raw.sectionSpacing === 'number' ? raw.sectionSpacing : base.sectionSpacing,
      3,
      14,
      base.sectionSpacing
    ),
    signatureTopMargin: clamp(
      typeof raw.signatureTopMargin === 'number' ? raw.signatureTopMargin : base.signatureTopMargin,
      4,
      24,
      base.signatureTopMargin
    ),
    updatedAt: raw.updatedAt ?? base.updatedAt,
    updatedBy: raw.updatedBy ?? base.updatedBy
  }
}

export function detectDensityPreset(
  sectionSpacing: number,
  signatureTopMargin: number
): PdfDensityPreset {
  if (Math.abs(sectionSpacing - 4.5) < 0.25 && Math.abs(signatureTopMargin - 6.5) < 0.25) {
    return 'compact'
  }
  if (Math.abs(sectionSpacing - 7) < 0.25 && Math.abs(signatureTopMargin - 12) < 0.25) {
    return 'standard'
  }
  if (Math.abs(sectionSpacing - 11) < 0.25 && Math.abs(signatureTopMargin - 18) < 0.25) {
    return 'spacious'
  }
  return 'custom'
}

export function getCachedGlobalPdfPrintSettings(): PdfPrintSettings {
  try {
    const raw = localStorage.getItem(GLOBAL_PDF_PRINT_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PDF_PRINT_SETTINGS }
    return normalizePdfPrintSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_PDF_PRINT_SETTINGS }
  }
}

export function setCachedGlobalPdfPrintSettings(settings: PdfPrintSettings): void {
  try {
    localStorage.setItem(GLOBAL_PDF_PRINT_STORAGE_KEY, JSON.stringify(normalizePdfPrintSettings(settings)))
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalPdfPrintOverride(): Partial<PdfPrintSettings> | null {
  try {
    const raw = localStorage.getItem(LOCAL_PDF_PRINT_OVERRIDE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as Partial<PdfPrintSettings>
  } catch {
    return null
  }
}

export function saveLocalPdfPrintOverride(settings: Partial<PdfPrintSettings>): void {
  try {
    const globalBase = getCachedGlobalPdfPrintSettings()
    const normalized = normalizePdfPrintSettings(settings, globalBase)
    localStorage.setItem(LOCAL_PDF_PRINT_OVERRIDE_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalPdfPrintOverride(): void {
  try {
    localStorage.removeItem(LOCAL_PDF_PRINT_OVERRIDE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function getActivePdfPrintSettings(
  explicitOverride?: Partial<PdfPrintSettings>
): PdfPrintSettings {
  const globalBase = getCachedGlobalPdfPrintSettings()
  const localOverride = getLocalPdfPrintOverride()
  const withLocal = localOverride ? normalizePdfPrintSettings(localOverride, globalBase) : globalBase
  return explicitOverride ? normalizePdfPrintSettings(explicitOverride, withLocal) : withLocal
}

export function resolvePdfPageFormat(paperSize: PdfPaperSize): 'a4' | 'letter' | [number, number] {
  if (paperSize === 'letter') return 'letter'
  if (paperSize === 'folio') return [215.9, 330.2]
  return 'a4'
}

const SIZE_PRESETS: Record<PdfTextScale, ResolvedPdfSizes> = {
  compact: {
    headerOrg: 14,
    headerSub: 9,
    docTitle: 13,
    sectionTitle: 10.5,
    body: 9.5,
    tableHead: 9,
    tableBody: 8.5,
    denseTableHead: 8.5,
    denseTableBody: 8,
    sigLabel: 9,
    sigName: 9.5,
    sigTitle: 8.5,
    sigOrg: 8,
    footer: 9,
    lineHeight: 4.8,
    cellPadding: 1.8
  },
  standard: {
    headerOrg: 15,
    headerSub: 9.5,
    docTitle: 14.5,
    sectionTitle: 11.5,
    body: 11,
    tableHead: 10,
    tableBody: 9.5,
    denseTableHead: 9.5,
    denseTableBody: 9,
    sigLabel: 9.5,
    sigName: 10,
    sigTitle: 9,
    sigOrg: 8.5,
    footer: 9.5,
    lineHeight: 5.4,
    cellPadding: 2.2
  },
  large: {
    headerOrg: 16.5,
    headerSub: 10.5,
    docTitle: 16,
    sectionTitle: 12.5,
    body: 12,
    tableHead: 11,
    tableBody: 10.5,
    denseTableHead: 10,
    denseTableBody: 9.5,
    sigLabel: 10.5,
    sigName: 11,
    sigTitle: 10,
    sigOrg: 9.5,
    footer: 10,
    lineHeight: 6.0,
    cellPadding: 2.6
  }
}

export function resolvePdfPrintMetrics(
  override?: Partial<PdfPrintSettings>,
  accentHeadFill: RgbTuple = [30, 41, 59]
): ResolvedPdfPrintMetrics {
  const settings = getActivePdfPrintSettings(override)
  const sizes = SIZE_PRESETS[settings.textScale]
  const isCrisp = settings.contrastMode === 'print_crisp'

  const colors: ResolvedPdfColors = isCrisp
    ? {
        textPrimary: [0, 0, 0],
        textSecondary: [15, 15, 15],
        textMuted: [45, 45, 45],
        border: [40, 40, 40],
        lineWidth: 0.25,
        headFill: [241, 245, 249],
        headText: [0, 0, 0],
        altRowFill: [250, 250, 250],
        summaryFill: [248, 250, 252],
        summaryBorder: [40, 40, 40],
        positiveText: [0, 0, 0],
        negativeText: [0, 0, 0],
        accentText: [0, 0, 0]
      }
    : {
        textPrimary: [0, 0, 0],
        textSecondary: [15, 23, 42],
        textMuted: [51, 65, 85],
        border: [100, 116, 139],
        lineWidth: 0.25,
        headFill: accentHeadFill,
        headText: [255, 255, 255],
        altRowFill: [248, 250, 252],
        summaryFill: [248, 250, 252],
        summaryBorder: [148, 163, 184],
        positiveText: [21, 128, 61],
        negativeText: [185, 28, 28],
        accentText: [37, 99, 235]
      }

  return {
    settings,
    font: settings.fontFamily,
    format: resolvePdfPageFormat(settings.paperSize),
    sizes,
    colors,
    spacing: {
      sectionSpacing: settings.sectionSpacing,
      signatureTopMargin: settings.signatureTopMargin
    }
  }
}
