import React, { useState } from 'react'
import { Modal, Button, useToast } from '@/components'
import { DynamicSignatureConfig } from '@/components/signatures/DynamicSignatureConfig'
import { PdfPrintStyleBar } from '@/components/pdf/PdfPrintStyleBar'
import { PdfLivePreview } from '@/components/pdf/PdfLivePreview'
import type { Member } from '@/types/member'
import type { EventServiceScheduleConfig } from '@/types/eventSchedule'
import type { SignatureConfig } from '@/types/signature'
import { DEFAULT_MINISTRY_NAME, DEFAULT_PARISH_NAME } from '@/types/signature'
import type { PdfPaperSize, PdfPrintSettings } from '@/types/pdfPrintStyle'
import { getActivePdfPrintSettings, saveLocalPdfPrintOverride } from '@/utils/pdfPrintStyle'
import {
  downloadEventServiceSchedulePdf,
  generateEventServiceSchedulePdfBlob
} from '@/utils/eventServiceSchedulePdf'

interface EventServiceScheduleExportModalProps {
  isOpen: boolean
  onClose: () => void
  config: EventServiceScheduleConfig
  members: Member[]
}

export const EventServiceScheduleExportModal: React.FC<EventServiceScheduleExportModalProps> = ({
  isOpen,
  onClose,
  config,
  members
}) => {
  const { toast } = useToast()
  const [documentTitle, setDocumentTitle] = useState(config.title || 'Event Service Schedule')
  const [nameDisplayMode, setNameDisplayMode] = useState<'nickname' | 'fullname'>('nickname')
  const [printStyle, setPrintStyle] = useState<PdfPrintSettings>(() => ({
    ...getActivePdfPrintSettings(),
    contrastMode: 'colored_headers'
  }))
  const [showPreview, setShowPreview] = useState(false)
  const [signatureConfig, setSignatureConfig] = useState<SignatureConfig>({
    enabled: false,
    signatories: [
      {
        id: 'esg-sig-1',
        label: 'Prepared by:',
        name: 'Bro. BENAIKA LORENZO PARONABLE',
        title: `Admin Officer, ${DEFAULT_MINISTRY_NAME}`,
        organization: DEFAULT_PARISH_NAME,
        column: 1
      },
      {
        id: 'esg-sig-2',
        label: 'Noted by:',
        name: 'Bro. KYLE VINCENT MADRIAGA',
        title: `Coordinator, ${DEFAULT_MINISTRY_NAME}`,
        organization: DEFAULT_PARISH_NAME,
        column: 2
      }
    ]
  })
  const [isGenerating, setIsGenerating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!isOpen) return null

  const pdfOptions = {
    documentTitle: documentTitle.trim() || config.title || 'Event Service Schedule',
    nameDisplayMode,
    signatureConfig: signatureConfig.enabled ? signatureConfig : undefined,
    printStyle
  }

  const handleDownload = async () => {
    setIsGenerating(true)
    setErrorMsg(null)
    try {
      await downloadEventServiceSchedulePdf(config, members, pdfOptions)
      toast.success('PDF Export Ready', 'Event service schedule & groupings PDF downloaded.')
      onClose()
    } catch (err) {
      console.error('Failed to generate Event Service Schedule PDF:', err)
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate PDF document.')
    } finally {
      setIsGenerating(false)
    }
  }

  const totalMembersGrouped = config.groups.reduce((sum, g) => sum + g.memberIds.length, 0)

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Export Event Service Schedule PDF"
      subtitle="Official MATS dual-logo PDF with merged Mass schedule & color-coded Groupings"
      badge="Service Schedule PDF"
      icon={
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      }
      maxWidth="3xl"
      footer={
        <>
          <Button type="button" variant="outline" size="dense" onClick={onClose} disabled={isGenerating}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="dense"
            onClick={handleDownload}
            loading={isGenerating}
            disabled={isGenerating || config.slots.length === 0}
          >
            Generate &amp; Download PDF
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-xs">
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-bold text-xs">
            {errorMsg}
          </div>
        )}

        {/* Overview & Title */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                MATS Official Dual-Logo Header
              </span>
              <h4 className="text-xs font-black text-slate-800 mt-1">{config.title}</h4>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-black">
                {config.slots.length} Mass Slots
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-black">
                {config.groups.length} Groups ({totalMembersGrouped} Servers)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Document Title
              </label>
              <input
                type="text"
                value={documentTitle}
                onChange={e => setDocumentTitle(e.target.value)}
                placeholder="Schedule for Simbang Gabi and Christmas 2026"
                className="w-full p-2.5 text-xs font-bold border border-slate-200 rounded-xl bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Paper Size
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'a4', label: 'A4' },
                    { id: 'letter', label: 'Short' },
                    { id: 'folio', label: 'Long' }
                  ] as { id: PdfPaperSize; label: string }[]
                ).map(paper => (
                  <button
                    key={paper.id}
                    type="button"
                    onClick={() => {
                      const next = { ...printStyle, paperSize: paper.id }
                      saveLocalPdfPrintOverride(next)
                      setPrintStyle(next)
                    }}
                    className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                      printStyle.paperSize === paper.id
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {paper.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Name Display
              </label>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setNameDisplayMode('nickname')}
                  className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    nameDisplayMode === 'nickname'
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Nickname
                </button>
                <button
                  type="button"
                  onClick={() => setNameDisplayMode('fullname')}
                  className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    nameDisplayMode === 'fullname'
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Full
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Uniform Print Style, Spacing Sliders & 1:1 Live Preview */}
        <PdfPrintStyleBar
          value={printStyle}
          onChange={setPrintStyle}
          onOpenPreview={() => setShowPreview(prev => !prev)}
          isPreviewOpen={showPreview}
        />

        <PdfLivePreview
          isOpen={showPreview}
          title="Event Service Schedule — 1:1 Print Preview"
          generateBlob={() => generateEventServiceSchedulePdfBlob(config, members, pdfOptions)}
          refreshKey={JSON.stringify(pdfOptions)}
          onClose={() => setShowPreview(false)}
        />

        {/* Optional Dynamic Signatures */}
        <DynamicSignatureConfig
          value={signatureConfig}
          onChange={setSignatureConfig}
          defaultPresetName="General"
        />
      </div>
    </Modal>
  )
}
