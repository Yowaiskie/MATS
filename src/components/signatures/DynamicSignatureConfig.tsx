import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { SignatoryItem, SignatureConfig, SignaturePreset } from '@/types/signature'
import {
  COMMON_SIGNATURE_LABELS,
  DEFAULT_PARISH_NAME,
  DEFAULT_MINISTRY_NAME,
  DEFAULT_PARISH_PRIEST_NAME,
  DEFAULT_PARISH_PRIEST_TITLE,
  DEFAULT_COORDINATOR_NAME,
  DEFAULT_COORDINATOR_TITLE,
  DEFAULT_TREASURER_NAME,
  DEFAULT_TREASURER_TITLE,
  DEFAULT_SIGNATURE_PRESETS
} from '@/types/signature'
import { memberService } from '@/services/memberService'
import { settingsService } from '@/services/settingsService'
import type { Member } from '@/types/member'
import { MemberSearchDropdown } from '@/components/MemberSearchDropdown'
import { Button } from '@/components/Button'

interface RoleSelectDropdownProps {
  value: string
  onChange: (val: string) => void
  onCustomMode: () => void
}

const RoleSelectDropdown: React.FC<RoleSelectDropdownProps> = ({
  value,
  onChange,
  onCustomMode
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({})
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  useLayoutEffect(() => {
    if (!isOpen) return
    const updatePosition = () => {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const viewport = window.visualViewport
      const viewportLeft = viewport?.offsetLeft ?? 0
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportWidth = viewport?.width ?? window.innerWidth
      const viewportHeight = viewport?.height ?? window.innerHeight
      const margin = 8
      const gap = 6
      const width = Math.min(240, Math.max(rect.width, 220), viewportWidth - margin * 2)
      const left = Math.max(
        viewportLeft + margin,
        Math.min(rect.left, viewportLeft + viewportWidth - width - margin)
      )
      const spaceBelow = viewportTop + viewportHeight - rect.bottom - gap - margin
      const spaceAbove = rect.top - viewportTop - gap - margin
      const opensBelow = spaceBelow >= 220 || spaceBelow >= spaceAbove
      const maxHeight = Math.min(256, Math.max(140, opensBelow ? spaceBelow : spaceAbove))
      const top = Math.max(
        viewportTop + margin,
        Math.min(
          opensBelow ? rect.bottom + gap : rect.top - gap - maxHeight,
          viewportTop + viewportHeight - maxHeight - margin
        )
      )
      setPopoverStyle({ position: 'fixed', left, top, width, maxHeight })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [isOpen])

  const isStandard = (COMMON_SIGNATURE_LABELS as readonly string[]).includes(value)
  const displayLabel = isStandard ? value : (value ? `Custom: ${value}` : 'Select Role...')

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`h-8 px-3 rounded-xl border bg-white flex items-center justify-between gap-2 text-xs font-bold transition shadow-2xs cursor-pointer select-none min-w-[170px] ${
          isOpen
            ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/30 text-indigo-950'
            : 'border-slate-200/90 text-slate-800 hover:border-indigo-300 hover:bg-slate-50/60'
        }`}
      >
        <div className="flex items-center gap-1.5 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
          <span className="truncate">{displayLabel}</span>
        </div>
        <svg
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-indigo-600' : ''
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {isOpen && createPortal(
        <div
          ref={menuRef}
          style={popoverStyle}
          className="fixed z-[120] bg-white rounded-2xl border border-slate-200 shadow-2xl p-1.5 overflow-y-auto space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-2.5 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
            Signatory Role
          </div>
          {COMMON_SIGNATURE_LABELS.map((lbl) => {
            const isSelected = value === lbl
            return (
              <button
                key={lbl}
                type="button"
                onClick={() => {
                  onChange(lbl)
                  setIsOpen(false)
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50 text-indigo-950 font-bold'
                    : 'text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                <span>{lbl}</span>
                {isSelected && (
                  <svg className="w-3.5 h-3.5 text-indigo-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                )}
              </button>
            )
          })}
          <div className="border-t border-slate-100 pt-1 mt-1">
            <button
              type="button"
              onClick={() => {
                onCustomMode()
                setIsOpen(false)
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                !isStandard
                  ? 'bg-indigo-50 text-indigo-950 font-bold'
                  : 'text-indigo-600 hover:bg-indigo-50 font-semibold'
              }`}
            >
              <span>Custom Role Label...</span>
              {!isStandard && (
                <svg className="w-3.5 h-3.5 text-indigo-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              )}
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

interface DynamicSignatureConfigProps {
  value: SignatureConfig
  onChange: (config: SignatureConfig) => void
  defaultPresetName?: string
}

export const COMMON_POSITION_SUGGESTIONS = [
  `Coordinator, ${DEFAULT_MINISTRY_NAME}`,
  `Assistant Coordinator, ${DEFAULT_MINISTRY_NAME}`,
  `Treasurer, ${DEFAULT_MINISTRY_NAME}`,
  `Auditor, ${DEFAULT_MINISTRY_NAME}`,
  `Admin Officer, ${DEFAULT_MINISTRY_NAME}`,
  `Secretary, ${DEFAULT_MINISTRY_NAME}`,
  `Chevalier, ${DEFAULT_MINISTRY_NAME}`,
  `Paladin, ${DEFAULT_MINISTRY_NAME}`,
  `Squire, ${DEFAULT_MINISTRY_NAME}`,
  `Altar Server, ${DEFAULT_MINISTRY_NAME}`,
  'Parish Priest',
  'Parochial Vicar',
  'Spiritual Director'
]

// Priority common role pills for quick 1-click selection
export const POPULAR_ROLE_PILLS = [
  'Prepared by:',
  'Noted by:',
  'Approved by:',
  'Requesting officer:',
  'Checked by:',
  'Verified by:',
  'Audited by:',
  'Released by:',
  'Received by:'
]

/**
 * Smart matching helper to find a matching preset by ID, name, or keyword
 */
const findMatchingPreset = (
  presets: SignaturePreset[],
  target?: string
): SignaturePreset | undefined => {
  if (!target || !target.trim()) return undefined
  const t = target.trim().toLowerCase()

  // 1. Match by exact ID
  const byId = presets.find(p => p.id.toLowerCase() === t)
  if (byId) return byId

  // 2. Match by exact name
  const byName = presets.find(p => p.name.toLowerCase() === t)
  if (byName) return byName

  // 3. Match by keyword inclusion
  const byKeyword = presets.find(p => {
    const pName = p.name.toLowerCase()
    const pId = p.id.toLowerCase()
    return (
      pName.includes(t) ||
      t.includes(pName) ||
      (t.includes('req') && (pId.includes('req') || pName.includes('req'))) ||
      (t.includes('liq') && (pId.includes('liq') || pName.includes('liq'))) ||
      ((t.includes('treasury') || t.includes('finance')) && (pId.includes('finance') || pName.includes('treasury'))) ||
      ((t.includes('gen') || t.includes('qual') || t.includes('member') || t.includes('contrib')) && (pId.includes('general') || pName.includes('general')))
    )
  })

  return byKeyword
}

/**
 * Generates a clean human-readable preview of the roles in a preset
 */
const getPresetRoleChain = (preset: SignaturePreset): string => {
  if (!preset.signatories || preset.signatories.length === 0) return 'No signatures'
  const roles = preset.signatories.map(s => (s.label || 'Sig').replace(/:$/, '').trim())
  return roles.join(' → ')
}

export const DynamicSignatureConfig: React.FC<DynamicSignatureConfigProps> = ({
  value,
  onChange,
  defaultPresetName
}) => {
  const [members, setMembers] = useState<Member[]>([])
  const [savedPresets, setSavedPresets] = useState<SignaturePreset[]>(DEFAULT_SIGNATURE_PRESETS)
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null)
  const [newPresetName, setNewPresetName] = useState('')
  const [showSavePresetModal, setShowSavePresetModal] = useState(false)
  const [isSavingPreset, setIsSavingPreset] = useState(false)
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit')
  const [presetsExpanded, setPresetsExpanded] = useState(false)

  // Load presets from settingsService (Firestore + localStorage)
  useEffect(() => {
    let isMounted = true
    const fetchPresets = async () => {
      try {
        const fetched = await settingsService.getSignaturePresets()
        const presetsList = fetched && fetched.length > 0 ? fetched : DEFAULT_SIGNATURE_PRESETS

        // Strict deduplication
        const seenIds = new Set<string>()
        const seenNames = new Set<string>()
        const deduplicated: SignaturePreset[] = []
        for (const p of presetsList) {
          const normName = p.name.trim().toLowerCase()
          if (!seenIds.has(p.id) && !seenNames.has(normName)) {
            seenIds.add(p.id)
            seenNames.add(normName)
            deduplicated.push(p)
          }
        }

        if (!isMounted) return
        setSavedPresets(deduplicated)

        // Find initial preset matching
        const matched = findMatchingPreset(deduplicated, defaultPresetName) || deduplicated[0]
        if (matched) {
          setSelectedPresetId(matched.id)

          // If the parent modal didn't supply any initial signatories, load from matched preset
          if (!value.signatories || value.signatories.length === 0) {
            onChange({
              enabled: true,
              signatories: matched.signatories.map(s => ({
                ...s,
                id: `sig-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`
              }))
            })
          }
        }
      } catch (err) {
        console.warn('Could not load signature presets:', err)
      }
    }

    fetchPresets()
    return () => {
      isMounted = false
    }
  }, [defaultPresetName])

  // Load active members for search & auto-fill dropdown
  useEffect(() => {
    const fetchMembers = async () => {
      try {
        const list = await memberService.getMembers(false)
        setMembers(list)
      } catch (err) {
        console.warn('Failed to load members for signatures:', err)
      }
    }
    fetchMembers()
  }, [])

  const handleToggleEnabled = (enabled: boolean) => {
    onChange({
      ...value,
      enabled
    })
  }

  const handleAddSignatory = (column: 1 | 2 = 2) => {
    const newSig: SignatoryItem = {
      id: `sig-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      label: column === 1 ? 'Prepared by:' : 'Approved by:',
      name: '',
      title: DEFAULT_MINISTRY_NAME,
      organization: DEFAULT_PARISH_NAME,
      column
    }
    setSelectedPresetId(null) // Custom state
    onChange({
      ...value,
      signatories: [...value.signatories, newSig]
    })
  }

  const handleUpdateSignatory = (id: string, updates: Partial<SignatoryItem>) => {
    onChange({
      ...value,
      signatories: value.signatories.map(s => (s.id === id ? { ...s, ...updates } : s))
    })
  }

  const handleRemoveSignatory = (id: string) => {
    setSelectedPresetId(null)
    onChange({
      ...value,
      signatories: value.signatories.filter(s => s.id !== id)
    })
  }

  const handleMoveSignatory = (index: number, direction: 'up' | 'down') => {
    const newItems = [...value.signatories]
    const targetIdx = direction === 'up' ? index - 1 : index + 1
    if (targetIdx < 0 || targetIdx >= newItems.length) return
    const temp = newItems[index]
    newItems[index] = newItems[targetIdx]
    newItems[targetIdx] = temp
    onChange({ ...value, signatories: newItems })
  }

  const handleFillParishPriest = (sigId: string) => {
    handleUpdateSignatory(sigId, {
      label: 'Approved by:',
      name: DEFAULT_PARISH_PRIEST_NAME,
      title: DEFAULT_PARISH_PRIEST_TITLE,
      organization: DEFAULT_PARISH_NAME,
      column: 2
    })
  }

  const handleFillCoordinator = (sigId: string) => {
    handleUpdateSignatory(sigId, {
      label: 'Noted by:',
      name: DEFAULT_COORDINATOR_NAME,
      title: DEFAULT_COORDINATOR_TITLE,
      organization: DEFAULT_PARISH_NAME,
      column: 2
    })
  }

  const handleFillTreasurer = (sigId: string) => {
    handleUpdateSignatory(sigId, {
      label: 'Prepared by:',
      name: DEFAULT_TREASURER_NAME,
      title: DEFAULT_TREASURER_TITLE,
      organization: DEFAULT_PARISH_NAME,
      column: 1
    })
  }

  const handleSelectMember = (sigId: string, member: Member) => {
    const prefix = 'Bro. '
    const fullName = `${prefix}${member.firstName} ${member.lastName}`.toUpperCase()

    // Format position title
    let positionTitle = member.position || member.rank || 'Altar Server'
    if (positionTitle && !positionTitle.toLowerCase().includes('ministry')) {
      positionTitle = `${positionTitle}, ${DEFAULT_MINISTRY_NAME}`
    }

    handleUpdateSignatory(sigId, {
      name: fullName,
      title: positionTitle,
      organization: DEFAULT_PARISH_NAME
    })
  }

  const handleApplyPreset = (preset: SignaturePreset) => {
    setSelectedPresetId(preset.id)
    setPresetsExpanded(false)
    onChange({
      enabled: true,
      signatories: preset.signatories.map(s => ({
        id: `sig-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        label: s.label || 'Prepared by:',
        name: s.name || '',
        title: s.title || DEFAULT_MINISTRY_NAME,
        organization: s.organization || DEFAULT_PARISH_NAME,
        column: s.column === 1 ? 1 : 2,
        signatureImageUrl: s.signatureImageUrl
      }))
    })
  }

  const handleSavePreset = async () => {
    const trimmedName = newPresetName.trim()
    if (!trimmedName || isSavingPreset) return

    setIsSavingPreset(true)
    try {
      const existingIndex = savedPresets.findIndex(
        p => p.name.trim().toLowerCase() === trimmedName.toLowerCase()
      )

      let updated: SignaturePreset[]

      if (existingIndex >= 0) {
        // Overwrite existing preset with current signatories
        updated = savedPresets.map((p, idx) =>
          idx === existingIndex
            ? { ...p, signatories: value.signatories }
            : p
        )
        setSelectedPresetId(savedPresets[existingIndex].id)
      } else {
        const newPreset: SignaturePreset = {
          id: `custom-preset-${Date.now()}`,
          name: trimmedName,
          signatories: value.signatories.map(s => ({
            id: s.id,
            label: s.label,
            name: s.name,
            title: s.title,
            organization: s.organization,
            column: s.column,
            signatureImageUrl: s.signatureImageUrl
          }))
        }
        updated = [...savedPresets, newPreset]
        setSelectedPresetId(newPreset.id)
      }

      setSavedPresets(updated)
      await settingsService.saveSignaturePresets(updated)

      setNewPresetName('')
      setShowSavePresetModal(false)
    } catch (err) {
      console.warn('Failed to save preset to settingsService:', err)
    } finally {
      setIsSavingPreset(false)
    }
  }

  const handleDeletePreset = async (presetId: string) => {
    const updated = savedPresets.filter(p => p.id !== presetId)
    setSavedPresets(updated)
    if (selectedPresetId === presetId) {
      setSelectedPresetId(updated[0]?.id || null)
    }
    try {
      await settingsService.saveSignaturePresets(updated)
    } catch (err) {
      console.warn('Failed to delete preset in settingsService:', err)
    }
  }

  const leftSignatories = value.signatories.filter(s => s.column === 1 || !s.column)
  const rightSignatories = value.signatories.filter(s => s.column === 2)
  const activePreset = savedPresets.find(p => p.id === selectedPresetId) || null
  const currentRoleChain = value.signatories
    .map(s => (s.label || 'Signatory').replace(/:$/, '').trim())
    .filter(Boolean)
    .join(' → ')

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
      {/* Header with Enable Switch & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5 sm:mt-0">
            <input
              type="checkbox"
              checked={value.enabled}
              onChange={e => handleToggleEnabled(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-10 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
          </label>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black text-slate-800 tracking-tight whitespace-nowrap">
                Document Signatures
              </span>
              {value.enabled && (
                <span className="px-2 py-0.5 text-[10px] font-black rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
                  {value.signatories.length} Active
                </span>
              )}
            </div>
            <p className="text-[11px] font-medium text-slate-400 leading-snug mt-0.5">
              Customize sign-off lines (Prepared by, Noted by, Approved by, etc.)
            </p>
          </div>
        </div>

        {value.enabled && (
          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`px-3 py-1.5 text-[11px] font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'edit'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              <span>Editor ({value.signatories.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 text-[11px] font-black rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'preview'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              <span>Live Preview</span>
            </button>
          </div>
        )}
      </div>

      {value.enabled && (
        <>
          {/* Compact Collapsible Signature Presets Bar */}
          <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Signature Preset
                </span>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                  <span className="text-xs font-black text-slate-800">
                    {activePreset ? activePreset.name : 'Custom Signatories'}
                  </span>
                  {currentRoleChain && (
                    <span className="text-[11px] font-medium text-slate-500 truncate">
                      ({currentRoleChain})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setPresetsExpanded(prev => !prev)}
                  aria-expanded={presetsExpanded}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:text-indigo-700 bg-white hover:bg-indigo-50/50 rounded-xl border border-slate-200 hover:border-indigo-200 transition shadow-2xs cursor-pointer whitespace-nowrap"
                >
                  <span>{presetsExpanded ? 'Hide Presets' : `Browse Presets (${savedPresets.length})`}</span>
                  <svg
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${presetsExpanded ? 'rotate-180 text-indigo-600' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNewPresetName('')
                    setShowSavePresetModal(true)
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold text-indigo-600 hover:text-indigo-700 bg-white hover:bg-indigo-50/50 rounded-xl border border-indigo-200 transition shadow-2xs cursor-pointer whitespace-nowrap"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Save Preset</span>
                </button>
              </div>
            </div>

            {/* Collapsible 2-Column Presets Drawer (full readable titles) */}
            {presetsExpanded && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 animate-in fade-in duration-150">
                {savedPresets.map(preset => {
                  const isSelected = selectedPresetId === preset.id
                  const isCustom = preset.id.startsWith('custom-')
                  const roleChain = getPresetRoleChain(preset)

                  return (
                    <div
                      key={preset.id}
                      onClick={() => handleApplyPreset(preset)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative group flex flex-col justify-between gap-1 ${
                        isSelected
                          ? 'bg-indigo-50/90 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                          : 'bg-white border-slate-200/90 hover:border-indigo-300 hover:bg-slate-50/80 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                          <span className={`text-xs font-black leading-snug ${isSelected ? 'text-indigo-900' : 'text-slate-800'}`}>
                            {preset.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isCustom && (
                            <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                              Custom
                            </span>
                          )}
                          <span className="text-[10px] font-mono font-bold text-slate-400">
                            ({preset.signatories?.length || 0})
                          </span>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeletePreset(preset.id)
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition cursor-pointer"
                              title="Delete custom preset"
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="text-[11px] font-medium text-slate-500 pl-4 leading-snug">
                        {roleChain}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Tab 1: Edit Mode */}
          {activeTab === 'edit' && (
            <div className="space-y-3.5">
              {value.signatories.length === 0 ? (
                <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  <p className="text-xs font-bold text-slate-500 mb-2">No signatories configured.</p>
                  <button
                    type="button"
                    onClick={() => handleAddSignatory(1)}
                    className="px-4 py-2 text-xs font-black text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs cursor-pointer"
                  >
                    + Add First Signatory
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {value.signatories.map((sig, idx) => {
                    const isStandardLabel = (COMMON_SIGNATURE_LABELS as readonly string[]).includes(sig.label)

                    return (
                        <div
                          key={sig.id}
                          className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-all space-y-3 shadow-2xs"
                        >
                          {/* Top Bar: Order #, Role Dropdown, Column Toggle, Move, Delete */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2.5">
                            {/* Role Label Selector / Editor */}
                            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                              <span className="w-5 h-5 flex items-center justify-center rounded-lg bg-indigo-100 text-[10px] font-black text-indigo-700 shrink-0">
                                {idx + 1}
                              </span>
                              <RoleSelectDropdown
                                value={sig.label}
                                onChange={(val) => handleUpdateSignatory(sig.id, { label: val })}
                                onCustomMode={() => handleUpdateSignatory(sig.id, { label: '' })}
                              />

                              {!isStandardLabel && (
                                <input
                                  type="text"
                                  value={sig.label}
                                  onChange={e => handleUpdateSignatory(sig.id, { label: e.target.value })}
                                  placeholder="Type custom role..."
                                  className="h-8 px-3 text-xs font-bold border border-slate-200 rounded-xl bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 flex-1 min-w-[140px] shadow-2xs"
                                  autoFocus
                                />
                              )}
                            </div>

                            {/* Column Switch, Up/Down, Delete */}
                            <div className="flex items-center gap-2 shrink-0">
                              {/* Left/Right Column Toggle */}
                              <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[10px] font-bold shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSignatory(sig.id, { column: 1 })}
                                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                                    sig.column === 1 || !sig.column
                                      ? 'bg-indigo-600 text-white font-black'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Left
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSignatory(sig.id, { column: 2 })}
                                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                                    sig.column === 2
                                      ? 'bg-indigo-600 text-white font-black'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Right
                                </button>
                              </div>

                              {/* Move Up / Down Buttons */}
                              <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => handleMoveSignatory(idx, 'up')}
                                  disabled={idx === 0}
                                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer rounded"
                                  title="Move Up"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                                  </svg>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveSignatory(idx, 'down')}
                                  disabled={idx === value.signatories.length - 1}
                                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer rounded"
                                  title="Move Down"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                  </svg>
                                </button>
                              </div>

                              {/* Remove Signatory */}
                              <button
                                type="button"
                                onClick={() => handleRemoveSignatory(sig.id)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition cursor-pointer"
                                title="Remove Signatory"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </div>
                          </div>

                          {/* Signatory Body Form */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            {/* Signatory Name */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                  Signatory Name <span className="text-rose-500">*</span>
                                </label>
                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-600">
                                  <button
                                    type="button"
                                    onClick={() => handleFillParishPriest(sig.id)}
                                    className="hover:underline cursor-pointer"
                                  >
                                    Priest
                                  </button>
                                  <span className="text-slate-300">•</span>
                                  <button
                                    type="button"
                                    onClick={() => handleFillCoordinator(sig.id)}
                                    className="hover:underline cursor-pointer"
                                  >
                                    Coord
                                  </button>
                                  <span className="text-slate-300">•</span>
                                  <button
                                    type="button"
                                    onClick={() => handleFillTreasurer(sig.id)}
                                    className="hover:underline cursor-pointer"
                                  >
                                    Treas
                                  </button>
                                  <span className="text-slate-300">•</span>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateSignatory(sig.id, { name: '' })}
                                    title="Leave signatory name blank (position only)"
                                    className="text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Blank
                                  </button>
                                </div>
                              </div>

                              <MemberSearchDropdown
                                members={members}
                                value={sig.name}
                                mode="name"
                                title="Select Officer / Altar Server"
                                placeholder="Search officer or type name..."
                                formatDisplayName={(m) => `Bro. ${m.firstName} ${m.lastName}`.toUpperCase()}
                                onChange={(val, item) => {
                                  if (item?.rawMember) {
                                    handleSelectMember(sig.id, item.rawMember)
                                  } else {
                                    handleUpdateSignatory(sig.id, { name: val })
                                  }
                                }}
                              />
                            </div>

                            {/* Position / Title Line 1 */}
                            <div className="space-y-1">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Position / Title (Line 1)
                              </label>
                              <input
                                type="text"
                                value={sig.title}
                                onChange={e => handleUpdateSignatory(sig.id, { title: e.target.value })}
                                placeholder="e.g. Treasurer, Ministry of Altar Servers"
                                className="w-full h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 shadow-2xs"
                              />
                            </div>

                            {/* Parish / Organization Line 2 */}
                            <div className="sm:col-span-2 space-y-1">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Parish / Organization (Line 2)
                              </label>
                              <input
                                type="text"
                                value={sig.organization || ''}
                                onChange={e => handleUpdateSignatory(sig.id, { organization: e.target.value })}
                                placeholder={DEFAULT_PARISH_NAME}
                                className="w-full h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 shadow-2xs"
                              />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                </div>
              )}

              {/* Add Signatory Toolbar */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddSignatory(1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-black text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer shadow-2xs"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    <span>Add to Left Column</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSignatory(2)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-black text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition cursor-pointer shadow-2xs"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    <span>Add to Right Column</span>
                  </button>
                </div>
                <span className="text-[11px] font-extrabold text-slate-500">
                  Total: {value.signatories.length} ({leftSignatories.length} Left, {rightSignatories.length} Right)
                </span>
              </div>
            </div>
          )}

          {/* Tab 2: Visual Live Preview */}
          {activeTab === 'preview' && (
            <div className="p-4 sm:p-5 bg-slate-100/80 rounded-2xl border border-slate-200">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-3 text-center">
                Document Signatures Layout Preview
              </div>

              <div className="bg-white p-5 sm:p-7 rounded-2xl shadow-xs border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-8 text-slate-900 font-sans">
                {/* Left Column Preview */}
                <div className="space-y-6">
                  {leftSignatories.length > 0 ? (
                    leftSignatories.map(sig => (
                      <div key={sig.id} className="space-y-1">
                        <p className="text-xs font-semibold text-slate-600">{sig.label || 'Signature:'}</p>
                        <div className="h-8 border-b border-slate-800 flex items-end pb-1 w-full max-w-[260px]" />
                        {sig.name?.trim() && (
                          <p className="text-xs font-black uppercase tracking-tight text-slate-900 pt-0.5">
                            {sig.name.trim()}
                          </p>
                        )}
                        {sig.title && <p className="text-[11px] text-slate-600 font-medium leading-tight">{sig.title}</p>}
                        {sig.organization && (
                          <p className="text-[11px] text-slate-400 font-normal leading-tight">{sig.organization}</p>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="h-20 border border-dashed border-slate-200 rounded-xl flex items-center justify-center text-[11px] text-slate-400 font-bold">
                      No left column signatures
                    </div>
                  )}
                </div>

                {/* Right Column Preview */}
                <div className="space-y-6">
                  {rightSignatories.length > 0 ? (
                    rightSignatories.map(sig => (
                      <div key={sig.id} className="space-y-1">
                        <p className="text-xs font-semibold text-slate-600">{sig.label || 'Signature:'}</p>
                        <div className="h-8 border-b border-slate-800 flex items-end pb-1 w-full max-w-[260px]" />
                        {sig.name?.trim() && (
                          <p className="text-xs font-black uppercase tracking-tight text-slate-900 pt-0.5">
                            {sig.name.trim()}
                          </p>
                        )}
                        {sig.title && <p className="text-[11px] text-slate-600 font-medium leading-tight">{sig.title}</p>}
                        {sig.organization && (
                          <p className="text-[11px] text-slate-400 font-normal leading-tight">{sig.organization}</p>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="h-20 border border-dashed border-slate-200 rounded-xl flex items-center justify-center text-[11px] text-slate-400 font-bold">
                      No right column signatures
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Save Preset Dialog */}
      {showSavePresetModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[80] flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-sm w-full space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center font-black">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                </svg>
              </div>
              <h4 className="text-sm font-black text-slate-900">Save Signature Preset</h4>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Enter a name for this template. Saved presets can be reused anytime across all export modals.
            </p>

            <input
              type="text"
              value={newPresetName}
              onChange={e => setNewPresetName(e.target.value)}
              placeholder="e.g. Audit & Verified Approval"
              className="w-full px-3.5 py-2 text-xs font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 shadow-2xs"
              autoFocus
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="dense"
                onClick={() => setShowSavePresetModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="dense"
                onClick={handleSavePreset}
                disabled={!newPresetName.trim() || isSavingPreset}
                loading={isSavingPreset}
                loadingText="Saving..."
              >
                Save Preset
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
