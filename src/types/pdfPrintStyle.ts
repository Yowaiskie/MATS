export type PdfFontFamily = 'helvetica' | 'times' | 'courier'
export type PdfTextScale = 'compact' | 'standard' | 'large'
export type PdfContrastMode = 'print_crisp' | 'colored_headers'
export type PdfPaperSize = 'a4' | 'letter' | 'folio'
export type PdfDensityPreset = 'compact' | 'standard' | 'spacious' | 'custom'

export interface PdfPrintSettings {
  fontFamily: PdfFontFamily
  textScale: PdfTextScale
  contrastMode: PdfContrastMode
  paperSize: PdfPaperSize
  sectionSpacing: number
  signatureTopMargin: number
  updatedAt?: unknown
  updatedBy?: string
}

export const DEFAULT_PDF_PRINT_SETTINGS: PdfPrintSettings = {
  fontFamily: 'helvetica',
  textScale: 'standard',
  contrastMode: 'print_crisp',
  paperSize: 'a4',
  sectionSpacing: 7,
  signatureTopMargin: 12
}

export const PDF_FONT_LABELS: Record<PdfFontFamily, string> = {
  helvetica: 'Helvetica (Sans)',
  times: 'Times (Serif)',
  courier: 'Courier (Mono)'
}

export const PDF_TEXT_SCALE_LABELS: Record<PdfTextScale, string> = {
  compact: 'Compact (9.5pt)',
  standard: 'Standard (11pt)',
  large: 'Large (12pt)'
}

export const PDF_CONTRAST_LABELS: Record<PdfContrastMode, string> = {
  print_crisp: 'Crisp Print',
  colored_headers: 'Colored Headers'
}

export const PDF_PAPER_LABELS: Record<PdfPaperSize, string> = {
  a4: 'A4',
  letter: 'Short (Letter)',
  folio: 'Long (Folio)'
}

export const PDF_DENSITY_PRESETS: Record<
  Exclude<PdfDensityPreset, 'custom'>,
  { label: string; sectionSpacing: number; signatureTopMargin: number }
> = {
  compact: { label: 'Compact', sectionSpacing: 4.5, signatureTopMargin: 6.5 },
  standard: { label: 'Standard', sectionSpacing: 7, signatureTopMargin: 12 },
  spacious: { label: 'Spacious', sectionSpacing: 11, signatureTopMargin: 18 }
}
