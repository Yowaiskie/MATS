import React, { useState } from 'react'
import {
  PDF_CONTRAST_LABELS,
  PDF_DENSITY_PRESETS,
  PDF_FONT_LABELS,
  PDF_PAPER_LABELS,
  PDF_TEXT_SCALE_LABELS,
  type PdfContrastMode,
  type PdfFontFamily,
  type PdfPaperSize,
  type PdfPrintSettings,
  type PdfTextScale
} from '@/types/pdfPrintStyle'
import {
  clearLocalPdfPrintOverride,
  detectDensityPreset,
  getCachedGlobalPdfPrintSettings,
  saveLocalPdfPrintOverride
} from '@/utils/pdfPrintStyle'

export interface PdfPrintStyleBarProps {
  value: PdfPrintSettings
  onChange: (next: PdfPrintSettings) => void
  onOpenPreview?: () => void
  isPreviewOpen?: boolean
  hidePaperSize?: boolean
  className?: string
}

export const PdfPrintStyleBar: React.FC<PdfPrintStyleBarProps> = ({
  value,
  onChange,
  onOpenPreview,
  isPreviewOpen = false,
  hidePaperSize = false,
  className = ''
}) => {
  const [expanded, setExpanded] = useState(false)
  const densityPreset = detectDensityPreset(value.sectionSpacing, value.signatureTopMargin)

  const update = (patch: Partial<PdfPrintSettings>) => {
    const next: PdfPrintSettings = { ...value, ...patch }
    saveLocalPdfPrintOverride(next)
    onChange(next)
  }

  const handleResetToGlobal = () => {
    clearLocalPdfPrintOverride()
    const globalSettings = getCachedGlobalPdfPrintSettings()
    onChange(globalSettings)
  }

  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-slate-50/90 overflow-hidden ${className}`}>
      {/* Compact 1-row summary bar */}
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded-md">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6v-8z" />
            </svg>
            Print Style
          </span>
          <span className="text-[11px] font-bold text-slate-700 truncate">
            {PDF_FONT_LABELS[value.fontFamily].split(' ')[0]} · {PDF_TEXT_SCALE_LABELS[value.textScale]} ·{' '}
            {PDF_CONTRAST_LABELS[value.contrastMode]}
            {!hidePaperSize ? ` · ${PDF_PAPER_LABELS[value.paperSize]}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
              expanded
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>{expanded ? 'Hide Options' : 'Customize'}</span>
            <svg
              className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {onOpenPreview && (
            <button
              type="button"
              onClick={onOpenPreview}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black border transition cursor-pointer ${
                isPreviewOpen
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              <span>{isPreviewOpen ? 'Close Preview' : 'Preview PDF'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable uniform style + spacing controls */}
      {expanded && (
        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200/80 space-y-3 bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Font Family */}
            <div>
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Font
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(PDF_FONT_LABELS) as PdfFontFamily[]).map(font => (
                  <button
                    key={font}
                    type="button"
                    onClick={() => update({ fontFamily: font })}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      value.fontFamily === font
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {PDF_FONT_LABELS[font].split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Size */}
            <div>
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Text Size
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(PDF_TEXT_SCALE_LABELS) as PdfTextScale[]).map(scale => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => update({ textScale: scale })}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      value.textScale === scale
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {scale === 'compact' ? '9.5pt' : scale === 'large' ? '12pt' : '11pt'}
                  </button>
                ))}
              </div>
            </div>

            {/* Print Contrast */}
            <div>
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Ink Contrast
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(PDF_CONTRAST_LABELS) as PdfContrastMode[]).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => update({ contrastMode: mode })}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      value.contrastMode === mode
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {PDF_CONTRAST_LABELS[mode]}
                  </button>
                ))}
              </div>
            </div>

            {/* Paper Size */}
            {!hidePaperSize && (
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                  Paper Size
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(Object.keys(PDF_PAPER_LABELS) as PdfPaperSize[]).map(paper => (
                    <button
                      key={paper}
                      type="button"
                      onClick={() => update({ paperSize: paper })}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        value.paperSize === paper
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {paper === 'a4' ? 'A4' : paper === 'letter' ? 'Short' : 'Long'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Uniform Spacing & Layout Density Sliders */}
          <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Page Spacing &amp; Density
              </span>
              <div className="flex items-center gap-1">
                {(['compact', 'standard', 'spacious'] as const).map(presetKey => {
                  const preset = PDF_DENSITY_PRESETS[presetKey]
                  const active = densityPreset === presetKey
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() =>
                        update({
                          sectionSpacing: preset.sectionSpacing,
                          signatureTopMargin: preset.signatureTopMargin
                        })
                      }
                      className={`px-2 py-1 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
                <button
                  type="button"
                  onClick={handleResetToGlobal}
                  className="ml-1 px-2 py-1 rounded-md text-[10px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                  title="Reset to Global Settings Default"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-600 mb-0.5">
                  <span>Section Spacing</span>
                  <span className="font-mono text-indigo-700">{value.sectionSpacing.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={14}
                  step={0.5}
                  value={value.sectionSpacing}
                  onChange={e => update({ sectionSpacing: parseFloat(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-bold text-slate-600 mb-0.5">
                  <span>Signature Top Gap</span>
                  <span className="font-mono text-indigo-700">{value.signatureTopMargin.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  step={0.5}
                  value={value.signatureTopMargin}
                  onChange={e => update({ signatureTopMargin: parseFloat(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
