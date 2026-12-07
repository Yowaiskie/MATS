import React, { useEffect, useState } from 'react'
import {
  DEFAULT_PDF_PRINT_SETTINGS,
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
  resolvePdfPrintMetrics
} from '@/utils/pdfPrintStyle'
import { settingsService } from '@/services/settingsService'
import { useAuth } from '@/features/authentication/AuthContext'

export const PdfPrintSettingsCard: React.FC = () => {
  const { profile } = useAuth()
  const [settings, setSettings] = useState<PdfPrintSettings>(DEFAULT_PDF_PRINT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let active = true
    settingsService
      .getPdfPrintSettings()
      .then(loaded => {
        if (active) setSettings(loaded)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const densityPreset = detectDensityPreset(settings.sectionSpacing, settings.signatureTopMargin)
  const metrics = resolvePdfPrintMetrics(settings)

  const handleSave = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      const saved = await settingsService.savePdfPrintSettings(
        settings,
        profile?.email || profile?.displayName || 'Admin'
      )
      clearLocalPdfPrintOverride()
      setSettings(saved)
      setFeedback({
        type: 'success',
        text: 'Global PDF Print Style saved. All PDF exports will use this setup by default.'
      })
    } catch (err) {
      console.error('Failed to save PDF print settings:', err)
      setFeedback({
        type: 'error',
        text: 'Failed to save PDF print settings. Please check your permissions and try again.'
      })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    setSettings({ ...DEFAULT_PDF_PRINT_SETTINGS })
    setFeedback(null)
  }

  const previewFontClass =
    settings.fontFamily === 'times'
      ? 'font-serif'
      : settings.fontFamily === 'courier'
        ? 'font-mono'
        : 'font-sans'

  const previewBodySize =
    settings.textScale === 'compact'
      ? 'text-[11px]'
      : settings.textScale === 'large'
        ? 'text-[13.5px]'
        : 'text-[12.5px]'

  const isCrisp = settings.contrastMode === 'print_crisp'

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-sm font-semibold text-slate-500">
        Loading PDF Print Style settings...
      </div>
    )
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
            Global Print Standard
          </span>
          <h3 className="text-lg font-black text-slate-900 mt-1">PDF Print Style &amp; Typography</h3>
          <p className="text-xs font-medium text-slate-500 mt-0.5">
            Set the default font, readable print size, ink contrast, paper size, and section spacing for all PDF downloads.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Reset Recommended
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-xs font-black text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-xs transition cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Global Default'}
          </button>
        </div>
      </div>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Column */}
        <div className="lg:col-span-7 space-y-5">
          {feedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Font Family */}
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
              Font Family
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(PDF_FONT_LABELS) as PdfFontFamily[]).map(font => {
                const active = settings.fontFamily === font
                return (
                  <button
                    key={font}
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, fontFamily: font }))}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {PDF_FONT_LABELS[font]}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Text Size */}
          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
              Print Text Size
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(PDF_TEXT_SCALE_LABELS) as PdfTextScale[]).map(scale => {
                const active = settings.textScale === scale
                return (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setSettings(prev => ({ ...prev, textScale: scale }))}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {PDF_TEXT_SCALE_LABELS[scale]}
                  </button>
                )
              })}
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Body: <span className="font-bold text-slate-700">{metrics.sizes.body}pt</span> · Tables:{' '}
              <span className="font-bold text-slate-700">{metrics.sizes.tableBody}pt</span> · Signatures:{' '}
              <span className="font-bold text-slate-700">{metrics.sizes.sigName}pt</span>
            </p>
          </div>

          {/* Contrast & Paper Size */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
                Ink &amp; Print Contrast
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(PDF_CONTRAST_LABELS) as PdfContrastMode[]).map(mode => {
                  const active = settings.contrastMode === mode
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSettings(prev => ({ ...prev, contrastMode: mode }))}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {PDF_CONTRAST_LABELS[mode]}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
                Default Paper Size
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(PDF_PAPER_LABELS) as PdfPaperSize[]).map(paper => {
                  const active = settings.paperSize === paper
                  return (
                    <button
                      key={paper}
                      type="button"
                      onClick={() => setSettings(prev => ({ ...prev, paperSize: paper }))}
                      className={`px-2 py-2.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {PDF_PAPER_LABELS[paper]}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Spacing & Density */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                Default Page Spacing &amp; Density
              </span>
              <div className="flex items-center gap-1.5">
                {(['compact', 'standard', 'spacious'] as const).map(presetKey => {
                  const preset = PDF_DENSITY_PRESETS[presetKey]
                  const active = densityPreset === presetKey
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() =>
                        setSettings(prev => ({
                          ...prev,
                          sectionSpacing: preset.sectionSpacing,
                          signatureTopMargin: preset.signatureTopMargin
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                  <span>Section Spacing</span>
                  <span className="font-mono text-indigo-700">{settings.sectionSpacing.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={14}
                  step={0.5}
                  value={settings.sectionSpacing}
                  onChange={e =>
                    setSettings(prev => ({ ...prev, sectionSpacing: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                  <span>Signature Top Gap</span>
                  <span className="font-mono text-indigo-700">{settings.signatureTopMargin.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={24}
                  step={0.5}
                  value={settings.signatureTopMargin}
                  onChange={e =>
                    setSettings(prev => ({ ...prev, signatureTopMargin: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Miniature Paper Preview Column */}
        <div className="lg:col-span-5 flex flex-col">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
            Paper Output Preview ({PDF_PAPER_LABELS[settings.paperSize]})
          </span>
          <div
            className={`flex-1 rounded-2xl border-2 border-slate-300 bg-white p-5 text-black shadow-inner flex flex-col justify-between ${previewFontClass}`}
          >
            <div>
              {/* Sample Header */}
              <div className="border-b-2 border-black pb-2 mb-3">
                <div className="font-bold text-sm leading-tight">Ministry of Altar Servers</div>
                <div className="text-[10px] font-bold">Sacred Heart of Jesus Parish - MBS</div>
                <div className="text-[10px] font-normal">
                  Pilar Rd., Morning Breeze Subdivision, Caloocan City
                </div>
              </div>

              {/* Sample Body */}
              <div className={`${previewBodySize} space-y-1`} style={{ marginBottom: `${Math.round(settings.sectionSpacing * 1.3)}px` }}>
                <div>
                  <span className="font-bold">From:</span> The MINISTRY OF ALTAR SERVERS
                </div>
                <div>
                  <span className="font-bold">Purpose:</span> Annual Formation &amp; Liturgical Supplies
                </div>
              </div>

              {/* Sample Table */}
              <table className="w-full border-collapse text-left" style={{ fontSize: `${Math.max(10, metrics.sizes.tableBody + 1)}px` }}>
                <thead>
                  <tr
                    className={
                      isCrisp
                        ? 'bg-slate-100 text-black border border-slate-800'
                        : 'bg-slate-800 text-white border border-slate-700'
                    }
                  >
                    <th className="px-2 py-1 font-bold border border-slate-700">Item Description</th>
                    <th className="px-2 py-1 font-bold text-right border border-slate-700">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-2 py-1 border border-slate-700">Candles &amp; Incense Set</td>
                    <td className="px-2 py-1 text-right border border-slate-700">P 1,250.00</td>
                  </tr>
                  <tr className="bg-slate-50/70">
                    <td className="px-2 py-1 font-bold border border-slate-700">TOTAL</td>
                    <td className="px-2 py-1 font-bold text-right border border-slate-700">P 1,250.00</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Sample Signature */}
            <div style={{ marginTop: `${Math.round(settings.signatureTopMargin * 1.2)}px` }}>
              <div className="text-[10px] font-bold mb-4">Approved by:</div>
              <div className="border-t border-black pt-1 w-44">
                <div className="text-[11px] font-bold">REV. FR. PARISH PRIEST</div>
                <div className="text-[10px] font-normal">Parish Priest</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
