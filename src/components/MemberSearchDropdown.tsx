import React, { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import type { Member } from '@/types/member'

export interface MemberOptionItem {
  id: string
  name: string
  subtitle?: string
  rawMember?: Member
}

interface MemberSearchDropdownProps {
  members?: Member[]
  options?: MemberOptionItem[]
  value?: string // member id or selected name
  onChange: (value: string, selectedItem?: MemberOptionItem) => void
  placeholder?: string
  title?: string
  disabled?: boolean
  className?: string
  allowClear?: boolean
  formatDisplayName?: (m: Member) => string
  mode?: 'id' | 'name' // whether value represents member.id or member full name
  placement?: 'auto' | 'top' | 'bottom'
}

export const MemberSearchDropdown: React.FC<MemberSearchDropdownProps> = ({
  members = [],
  options,
  value = '',
  onChange,
  placeholder = 'Click to search / select name...',
  title = 'Select Member',
  disabled = false,
  className = '',
  allowClear = true,
  formatDisplayName,
  mode = 'id',
  placement = 'auto'
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({})
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const updatePopoverPosition = () => {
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

    const desiredWidth = Math.max(rect.width, 300)
    const width = Math.max(220, Math.min(desiredWidth, viewportWidth - margin * 2))
    const left = Math.max(
      viewportLeft + margin,
      Math.min(rect.left, viewportLeft + viewportWidth - width - margin)
    )

    const spaceBelow = viewportTop + viewportHeight - rect.bottom - gap - margin
    const spaceAbove = rect.top - viewportTop - gap - margin
    const estimatedHeight = panelRef.current?.scrollHeight
      ? Math.min(panelRef.current.scrollHeight, 340)
      : 320

    let opensBelow = true
    if (placement === 'top') {
      opensBelow = false
    } else if (placement === 'bottom') {
      opensBelow = true
    } else {
      opensBelow = spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove
    }

    const availableVertical = Math.max(180, opensBelow ? spaceBelow : spaceAbove)
    const maxHeight = Math.min(availableVertical, viewportHeight - margin * 2)
    const actualHeight = Math.min(estimatedHeight, maxHeight)
    const top = Math.max(
      viewportTop + margin,
      Math.min(
        opensBelow ? rect.bottom + gap : rect.top - gap - actualHeight,
        viewportTop + viewportHeight - actualHeight - margin
      )
    )

    setPopoverStyle({
      position: 'fixed',
      left,
      top,
      width,
      maxHeight
    })
  }

  // Normalize options
  const normalizedOptions = useMemo<MemberOptionItem[]>(() => {
    if (options && options.length > 0) {
      return options
    }

    return members.map(m => {
      const displayName = formatDisplayName 
        ? formatDisplayName(m)
        : `${m.lastName}, ${m.firstName}`
      
      const sub = [m.order, m.rank, m.position].filter(Boolean).join(' • ')

      return {
        id: m.id,
        name: displayName,
        subtitle: sub || 'Altar Server',
        rawMember: m
      }
    }).sort((a, b) => a.name.localeCompare(b.name))
  }, [members, options, formatDisplayName])

  // Find currently selected item (including custom non-member names in 'name' mode)
  const selectedItem = useMemo(() => {
    const trimmed = value?.trim()
    if (!trimmed) return null
    if (mode === 'id') {
      return normalizedOptions.find(o => o.id === value) || null
    }
    const matched = normalizedOptions.find(
      o => o.name.toLowerCase() === trimmed.toLowerCase() || o.id === value
    )
    if (matched) return matched
    return {
      id: trimmed,
      name: trimmed,
      subtitle: 'Custom / Preset Name'
    }
  }, [normalizedOptions, value, mode])

  // Filter options by search query
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return normalizedOptions
    const q = searchQuery.toLowerCase().trim()
    return normalizedOptions.filter(item => {
      const nameMatch = item.name.toLowerCase().includes(q)
      const subMatch = (item.subtitle || '').toLowerCase().includes(q)
      return nameMatch || subMatch
    })
  }, [normalizedOptions, searchQuery])

  // Click outside & Escape listener
  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        !containerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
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

  // Reposition on open, resize, scroll, or visualViewport changes
  useLayoutEffect(() => {
    if (!isOpen) return
    updatePopoverPosition()
    window.addEventListener('resize', updatePopoverPosition)
    window.addEventListener('scroll', updatePopoverPosition, true)
    window.visualViewport?.addEventListener('resize', updatePopoverPosition)
    window.visualViewport?.addEventListener('scroll', updatePopoverPosition)
    return () => {
      window.removeEventListener('resize', updatePopoverPosition)
      window.removeEventListener('scroll', updatePopoverPosition, true)
      window.visualViewport?.removeEventListener('resize', updatePopoverPosition)
      window.visualViewport?.removeEventListener('scroll', updatePopoverPosition)
    }
  }, [isOpen, placement, searchQuery, filteredOptions.length])

  const handleToggle = () => {
    if (disabled) return
    if (!isOpen) {
      setIsOpen(true)
      setSearchQuery('')
    } else {
      setIsOpen(false)
    }
  }

  const handleSelect = (item: MemberOptionItem) => {
    const returnValue = mode === 'id' ? item.id : item.name
    onChange(returnValue, item)
    setIsOpen(false)
    setSearchQuery('')
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('', undefined)
    setIsOpen(false)
    setSearchQuery('')
  }

  return (
    <div ref={containerRef} className={`relative ${isOpen ? 'z-50' : 'z-0'} ${className}`}>
      {/* TRIGGER BUTTON (Always in document flow) */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={`w-full p-2.5 sm:p-3 border rounded-2xl flex items-center justify-between text-left transition-all cursor-pointer ${
          disabled ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200' : ''
        } ${
          isOpen
            ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
            : selectedItem
            ? 'bg-indigo-50/80 border-indigo-400 text-indigo-900 shadow-xs'
            : 'bg-slate-50 border-slate-200 hover:border-indigo-400 text-slate-600'
        }`}
      >
        {selectedItem ? (
          <div className="flex items-center justify-between w-full gap-2 min-w-0">
            <div className="truncate min-w-0">
              <span className="block text-xs font-black text-slate-900 truncate">
                {selectedItem.name}
              </span>
              {selectedItem.subtitle && (
                <span className="text-[10px] text-indigo-700 font-bold block truncate">
                  {selectedItem.subtitle}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {allowClear && (
                <span
                  onClick={handleClear}
                  title="Clear selection"
                  className="text-[10px] font-bold text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition cursor-pointer flex items-center justify-center"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </span>
              )}
              <span className="text-[10px] font-extrabold text-indigo-600 bg-white px-2.5 py-1 rounded-xl border border-indigo-200 shadow-xs">
                {isOpen ? 'Close' : 'Change'}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold text-slate-400 truncate">
              {placeholder}
            </span>
            <svg
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 ml-1 transition-transform duration-200 ${isOpen ? 'rotate-180 text-indigo-600' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        )}
      </button>

      {/* PORTALED FLOATING EXPANDED SEARCH & PICKER PANEL */}
      {isOpen && createPortal(
        <div
          ref={panelRef}
          style={popoverStyle}
          className="fixed z-[120] p-3.5 sm:p-4 bg-white border-2 border-indigo-600 rounded-2xl shadow-2xl flex flex-col gap-2.5 animate-in fade-in zoom-in-95 duration-150 overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 shrink-0">
            <span className="text-xs font-black text-slate-900">{title}</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700 px-2 py-0.5 rounded-md flex items-center gap-1 cursor-pointer"
            >
              <span>Close</span>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Type to search name, rank, or order..."
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none font-medium shrink-0"
          />

          <div className="space-y-1.5 flex-1 min-h-0 max-h-56 overflow-y-auto pr-1">
            {filteredOptions.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 italic">
                No matching members found.
              </div>
            ) : (
              filteredOptions.map(item => {
                const isSelected = selectedItem?.id === item.id || (mode === 'name' && selectedItem?.name === item.name)
                return (
                  <div
                    key={item.id}
                    onClick={() => handleSelect(item)}
                    className={`flex items-center justify-between p-2.5 border rounded-xl cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-950 font-bold shadow-xs'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {item.name}
                      </div>
                      {item.subtitle && (
                        <div className="text-[10px] text-slate-500 font-medium truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
