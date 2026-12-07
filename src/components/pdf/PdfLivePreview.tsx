import React, { useCallback, useEffect, useRef, useState } from 'react'

export interface PdfLivePreviewProps {
  isOpen: boolean
  generateBlob: () => Promise<Blob>
  refreshKey: string
  title?: string
  onClose?: () => void
}

export const PdfLivePreview: React.FC<PdfLivePreviewProps> = ({
  isOpen,
  generateBlob,
  refreshKey,
  title = '1:1 Print Preview',
  onClose
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const activeUrlRef = useRef<string | null>(null)
  const generateRef = useRef(generateBlob)
  generateRef.current = generateBlob

  const revokeActiveUrl = useCallback(() => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current)
      activeUrlRef.current = null
    }
  }, [])

  const renderPreview = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const blob = await generateRef.current()
      const nextUrl = URL.createObjectURL(blob)
      revokeActiveUrl()
      activeUrlRef.current = nextUrl
      setBlobUrl(nextUrl)
    } catch (err) {
      console.error('Failed to generate live PDF preview:', err)
      setError(err instanceof Error ? err.message : 'Failed to render PDF preview.')
    } finally {
      setLoading(false)
    }
  }, [revokeActiveUrl])

  useEffect(() => {
    if (!isOpen) {
      revokeActiveUrl()
      setBlobUrl(null)
      return
    }

    const timer = window.setTimeout(() => {
      void renderPreview()
    }, 220)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isOpen, refreshKey, renderPreview, revokeActiveUrl])

  useEffect(() => {
    return () => {
      revokeActiveUrl()
    }
  }, [revokeActiveUrl])

  if (!isOpen) return null

  const handlePrint = () => {
    try {
      const win = iframeRef.current?.contentWindow
      if (win) {
        win.focus()
        win.print()
        return
      }
    } catch {
      // Fallback to opening in new tab
    }
    if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <div className="rounded-2xl border border-indigo-200/80 bg-slate-900/95 overflow-hidden shadow-sm">
      <div className="px-3.5 py-2.5 bg-slate-800/90 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
          <span className="text-xs font-black text-white">{title}</span>
          <span className="text-[10px] font-semibold text-slate-400">
            Actual PDF output (matches print 1:1)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void renderPreview()}
            disabled={loading}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-700 hover:bg-slate-600 text-slate-100 disabled:opacity-50 transition cursor-pointer"
          >
            {loading ? 'Updating...' : 'Refresh'}
          </button>
          {blobUrl && (
            <>
              <button
                type="button"
                onClick={handlePrint}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer"
              >
                Print
              </button>
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-700 hover:bg-slate-600 text-slate-100 transition"
              >
                Open Tab
              </a>
            </>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div className="relative h-[62vh] min-h-[420px] bg-slate-950">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs">
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-100">
              <svg className="animate-spin h-4 w-4 text-indigo-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>Rendering 1:1 PDF Preview...</span>
            </div>
          </div>
        )}

        {error ? (
          <div className="h-full flex items-center justify-center p-6 text-center">
            <div className="max-w-sm space-y-2">
              <p className="text-xs font-bold text-rose-400">{error}</p>
              <button
                type="button"
                onClick={() => void renderPreview()}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer"
              >
                Retry Preview
              </button>
            </div>
          </div>
        ) : blobUrl ? (
          <iframe
            ref={iframeRef}
            src={`${blobUrl}#toolbar=1&navpanes=0&view=FitH`}
            title={title}
            className="w-full h-full border-0 bg-white"
          />
        ) : null}
      </div>
    </div>
  )
}
