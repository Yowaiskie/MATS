import React, { useMemo, useState } from 'react'
import type { EventFormQuestion, EventFormResponse } from '@/types/eventForm'
import type { Member } from '@/types/member'

interface PublicFormResponseLookupProps {
  questions: EventFormQuestion[]
  responses: EventFormResponse[]
  members: Member[]
  titleLabel?: string
  loading?: boolean
  onRefresh?: () => void
}

function isSafeHttpUrl(text: string): boolean {
  try {
    const url = new URL(text.trim())
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function renderValueWithSafeLinks(raw: string): React.ReactNode {
  const parts = raw.split(/(https?:\/\/[^\s]+)/gi)
  return parts.map((part, idx) => {
    if (isSafeHttpUrl(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-600 hover:text-indigo-800 underline break-all font-semibold"
        >
          {part}
        </a>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

function formatAnswerText(
  question: EventFormQuestion,
  value: unknown,
  memberById: Map<string, Member>
): string {
  if (value === undefined || value === null || value === '') return ''
  if (question.type === 'member_selector' && typeof value === 'string') {
    const m = memberById.get(value)
    if (m) {
      const full = `${m.firstName} ${m.lastName}`.trim()
      return m.nickname?.trim() ? `${m.nickname.trim()} (${full})` : full
    }
    return value
  }
  if (Array.isArray(value)) {
    return value
      .map(item => (typeof item === 'object' && item && 'name' in item ? String((item as { name: string }).name) : String(item)))
      .filter(Boolean)
      .join(', ')
  }
  if (typeof value === 'object' && value !== null && 'timeRange' in value) {
    const slot = value as { date?: string; timeRange?: string; slotLabel?: string }
    return `${slot.date || ''} ${slot.timeRange || ''}${slot.slotLabel ? ` (${slot.slotLabel})` : ''}`.trim()
  }
  return String(value).trim()
}

export const PublicFormResponseLookup: React.FC<PublicFormResponseLookupProps> = ({
  questions,
  responses,
  members,
  titleLabel = 'View Wishlist',
  loading = false,
  onRefresh
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedResponseId, setSelectedResponseId] = useState<string | null>(null)
  const [copiedCount, setCopiedCount] = useState<number | null>(null)

  const memberById = useMemo(() => {
    const map = new Map<string, Member>()
    members.forEach(m => map.set(m.id, m))
    return map
  }, [members])

  const sortedQuestions = useMemo(
    () => [...questions].filter(q => q.type !== 'section_header').sort((a, b) => a.order - b.order),
    [questions]
  )

  const nameQuestionIds = useMemo(
    () =>
      new Set(
        sortedQuestions
          .filter(q => q.type === 'member_selector' || q.type === 'name_selector')
          .map(q => q.id)
      ),
    [sortedQuestions]
  )

  const entries = useMemo(() => {
    // Keep latest response per participant key so re-submissions show the freshest wishlist
    const deduped = new Map<
      string,
      {
        id: string
        displayName: string
        nickname: string
        subtitle: string
        searchHaystack: string
        response: EventFormResponse
      }
    >()

    const ordered = [...responses].sort((a, b) => {
      const timeA =
        a.submittedAt && typeof a.submittedAt === 'object' && 'seconds' in a.submittedAt
          ? (a.submittedAt as { seconds: number }).seconds
          : new Date(String(a.submittedAt || 0)).getTime() / 1000
      const timeB =
        b.submittedAt && typeof b.submittedAt === 'object' && 'seconds' in b.submittedAt
          ? (b.submittedAt as { seconds: number }).seconds
          : new Date(String(b.submittedAt || 0)).getTime() / 1000
      return timeA - timeB
    })

    ordered.forEach(resp => {
      const memberQuestion = sortedQuestions.find(q => q.type === 'member_selector')
      const nameQuestion = sortedQuestions.find(q => q.type === 'name_selector')

      const memberIdVal =
        (memberQuestion && typeof resp.answers?.[memberQuestion.id] === 'string'
          ? String(resp.answers[memberQuestion.id])
          : '') ||
        resp.respondentMemberUid ||
        ''

      const member = memberIdVal ? memberById.get(memberIdVal) : undefined
      let displayName = ''
      let nickname = ''
      let subtitle = ''

      if (member) {
        const full = `${member.firstName} ${member.lastName}`.trim()
        nickname = member.nickname?.trim() || member.firstName?.trim() || full
        displayName = full
        subtitle = [member.rank, member.order].filter(Boolean).join(' · ')
      } else {
        const rawName =
          (nameQuestion && resp.answers?.[nameQuestion.id] ? String(resp.answers[nameQuestion.id]) : '') ||
          resp.respondentMemberName ||
          (memberIdVal && !memberIdVal.includes(' ') ? '' : memberIdVal) ||
          'Participant'
        displayName = rawName.replace(/\s*\([^)]*\)/g, '').trim() || 'Participant'
        nickname = displayName
      }

      const key = member ? `member:${member.id}` : `name:${displayName.toLowerCase()}`
      deduped.set(key, {
        id: resp.id || key,
        displayName,
        nickname,
        subtitle,
        searchHaystack: `${nickname} ${displayName} ${subtitle}`.toLowerCase(),
        response: resp
      })
    })

    return Array.from(deduped.values()).sort((a, b) => a.nickname.localeCompare(b.nickname))
  }, [responses, sortedQuestions, memberById])

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return entries
    return entries.filter(e => e.searchHaystack.includes(q))
  }, [entries, searchQuery])

  const selectedEntry = useMemo(
    () => entries.find(e => e.id === selectedResponseId) || null,
    [entries, selectedResponseId]
  )

  const contentQuestions = useMemo(
    () => sortedQuestions.filter(q => !nameQuestionIds.has(q.id)),
    [sortedQuestions, nameQuestionIds]
  )

  const handleCopyNicknames = async () => {
    if (entries.length === 0) return
    const text = `${titleLabel} — Responded (${entries.length}):\n${entries
      .map((e, i) => `${i + 1}. ${e.nickname}`)
      .join('\n')}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedCount(entries.length)
      window.setTimeout(() => setCopiedCount(null), 2500)
    } catch (err) {
      console.error('Failed to copy names:', err)
    }
  }

  return (
    <div className="bg-white/95 backdrop-blur-2xl rounded-2xl sm:rounded-3xl shadow-xl p-5 sm:p-7 border border-white/80 ring-1 ring-slate-900/5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900">{titleLabel}</h2>
          <p className="text-xs text-slate-500">
            Search the name or nickname of the person you drew to see their submitted wishlist.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleCopyNicknames}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition cursor-pointer"
              title="Copy numbered list of responded nicknames to clipboard"
            >
              {copiedCount !== null ? `✓ Copied (${copiedCount})` : 'Copy Names'}
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-50 transition cursor-pointer"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      {/* Selected Participant Wishlist Card */}
      {selectedEntry && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/40 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex items-start justify-between gap-3 border-b border-indigo-100 pb-3">
            <div>
              <span className="inline-block text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-100/80 px-2 py-0.5 rounded-md">
                Submitted Wishlist
              </span>
              <h3 className="text-lg font-black text-slate-900 mt-1">
                {selectedEntry.nickname}
                {selectedEntry.displayName.toLowerCase() !== selectedEntry.nickname.toLowerCase() && (
                  <span className="text-xs font-semibold text-slate-500 ml-2">
                    ({selectedEntry.displayName})
                  </span>
                )}
              </h3>
              {selectedEntry.subtitle && (
                <p className="text-[11px] font-semibold text-slate-500">{selectedEntry.subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedResponseId(null)}
              className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="space-y-3">
            {contentQuestions.map((q, idx) => {
              const ans = formatAnswerText(q, selectedEntry.response.answers?.[q.id], memberById)
              if (!ans) return null
              return (
                <div
                  key={q.id}
                  className="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs space-y-1"
                >
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                    {idx + 1}. {q.question}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 whitespace-pre-wrap break-words">
                    {renderValueWithSafeLinks(ans)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Search & Participant List */}
      <div className="space-y-3">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search nickname or full name..."
            className="w-full pl-9 pr-4 py-2.5 text-sm font-semibold border border-slate-300 rounded-xl bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
          <svg
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
        </div>

        {loading && entries.length === 0 ? (
          <div className="py-10 text-center text-xs font-semibold text-slate-500">
            Loading submitted wishlists...
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-dashed border-slate-300 space-y-1">
            <p className="text-sm font-bold text-slate-700">
              {entries.length === 0 ? 'No submissions yet.' : 'No matching participant found.'}
            </p>
            <p className="text-xs text-slate-500">
              {entries.length === 0
                ? 'Be the first to submit your wishlist on the Fill Out Form tab!'
                : 'Check the spelling or ask them to submit their wishlist first.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-96 overflow-y-auto pr-0.5">
            {filteredEntries.map(entry => {
              const isSelected = entry.id === selectedResponseId
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedResponseId(entry.id)}
                  className={`text-left p-3 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                      : 'bg-slate-50/80 border-slate-200 hover:bg-indigo-50/60 hover:border-indigo-300 text-slate-900'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black truncate">{entry.nickname}</div>
                    {entry.displayName.toLowerCase() !== entry.nickname.toLowerCase() && (
                      <div
                        className={`text-[11px] truncate ${
                          isSelected ? 'text-indigo-100' : 'text-slate-500'
                        }`}
                      >
                        {entry.displayName}
                      </div>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-white border border-slate-200 text-indigo-700'
                    }`}
                  >
                    View
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
