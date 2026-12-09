import React, { useEffect, useMemo, useState } from 'react'
import { Button, CustomSelect, DatePicker, useToast } from '@/components'
import { useAuth } from '@/features/authentication/AuthContext'
import { memberService } from '@/services/memberService'
import {
  addOneHour24h,
  autoAlternateSlotGroups,
  autoSplitMembersIntoGroups,
  buildBlankEventServiceSchedule,
  buildSimbangGabiPreset,
  eventScheduleService,
  getMemberNicknameDisplay,
  parseTimeLabelTo24h
} from '@/services/eventScheduleService'
import type { Event } from '@/types/event'
import { MEMBER_RANKS, type Member } from '@/types/member'
import {
  EVENT_GROUP_COLORS,
  EVENT_GROUP_COLOR_ORDER,
  type EventGroupColor,
  type EventServiceGroup,
  type EventServiceScheduleConfig,
  type EventServiceSlot,
  type EventSlotAssignmentType
} from '@/types/eventSchedule'
import { EventServiceScheduleExportModal } from './EventServiceScheduleExportModal'

interface EventServiceScheduleTabProps {
  event: Event
  isHeadOrCreator: boolean
}

export const EventServiceScheduleTab: React.FC<EventServiceScheduleTabProps> = ({
  event,
  isHeadOrCreator
}) => {
  const { profile, isAdmin, canAction } = useAuth()
  const { toast } = useToast()

  const canEdit =
    isHeadOrCreator ||
    isAdmin ||
    canAction('canManageEvents') ||
    canAction('canManageSchedules')
  const canSyncAttendance = isAdmin || canAction('canManageSchedules')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const [config, setConfig] = useState<EventServiceScheduleConfig>(() =>
    buildBlankEventServiceSchedule(event.id, event.title)
  )

  const [presetYear, setPresetYear] = useState<number>(() => {
    const parsed = event.startDate ? Number(event.startDate.slice(0, 4)) : NaN
    return Number.isFinite(parsed) && parsed >= 2020 ? parsed : new Date().getFullYear()
  })

  // Groupings member picker state
  const [activeGroupId, setActiveGroupId] = useState<string>('grp-1')
  const [memberSearch, setMemberSearch] = useState('')
  const [rankFilter, setRankFilter] = useState<string>('all')
  const [showAutoSplitPanel, setShowAutoSplitPanel] = useState(false)
  const [autoSplitRanks, setAutoSplitRanks] = useState<string[]>(['Chevaliers', 'Paladins', 'Squires'])

  // Active schedule section tab
  const [slotSectionFilter, setSlotSectionFilter] = useState<'main' | 'special'>('main')
  const [exportModalOpen, setExportModalOpen] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const [loadedConfig, loadedMembers] = await Promise.all([
          eventScheduleService.getEventServiceSchedule(event.id).catch(err => {
            console.warn('Event service schedule read fell back to local/blank state:', err)
            return null
          }),
          memberService.getMembers(false)
        ])
        if (!active) return
        setMembers(loadedMembers.filter(m => m.status === 'active'))
        if (loadedConfig) {
          setConfig(loadedConfig)
          if (loadedConfig.groups[0]) {
            setActiveGroupId(loadedConfig.groups[0].id)
          }
        } else {
          const initial = buildBlankEventServiceSchedule(event.id, event.title)
          setConfig(initial)
          setActiveGroupId(initial.groups[0].id)
        }
        setIsDirty(false)
      } catch (err) {
        console.error('Failed to load event service schedule:', err)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [event.id, event.title])

  const memberMap = useMemo(() => {
    const map = new Map<string, Member>()
    members.forEach(m => map.set(m.id, m))
    return map
  }, [members])

  const assignedMemberGroupMap = useMemo(() => {
    const map = new Map<string, EventServiceGroup>()
    config.groups.forEach(group => {
      group.memberIds.forEach(id => map.set(id, group))
    })
    return map
  }, [config.groups])

  const filteredPickerMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase()
    return members
      .filter(m => {
        if (rankFilter !== 'all' && m.rank !== rankFilter) return false
        if (!q) return true
        const nick = (m.nickname || '').toLowerCase()
        const full = `${m.firstName || ''} ${m.lastName || ''}`.toLowerCase()
        return nick.includes(q) || full.includes(q) || (m.order || '').toLowerCase().includes(q)
      })
      .sort((a, b) => getMemberNicknameDisplay(a).localeCompare(getMemberNicknameDisplay(b)))
  }, [members, memberSearch, rankFilter])

  const updateConfig = (updater: (prev: EventServiceScheduleConfig) => EventServiceScheduleConfig) => {
    setConfig(prev => updater(prev))
    setIsDirty(true)
  }

  const handleLoadSimbangGabiPreset = () => {
    const preset = buildSimbangGabiPreset(event.id, presetYear, config.groups)
    setConfig(preset)
    if (preset.groups[0]) setActiveGroupId(preset.groups[0].id)
    setIsDirty(true)
    toast.success(
      'Simbang Gabi Preset Loaded',
      `Generated Day 1–9 + Christmas & New Year schedule for ${presetYear}. Existing group members were kept.`
    )
  }

  const handleAddGroup = () => {
    const nextIdx = config.groups.length + 1
    const color = EVENT_GROUP_COLOR_ORDER[(nextIdx - 1) % EVENT_GROUP_COLOR_ORDER.length]
    const newGroup: EventServiceGroup = {
      id: `grp-${Date.now()}`,
      name: `Group ${nextIdx}`,
      color,
      memberIds: []
    }
    updateConfig(prev => ({ ...prev, groups: [...prev.groups, newGroup] }))
    setActiveGroupId(newGroup.id)
  }

  const handleRemoveGroup = (groupId: string) => {
    if (config.groups.length <= 1) {
      toast.warning('Minimum 1 Group', 'Keep at least one group in the schedule.')
      return
    }
    const remaining = config.groups.filter(g => g.id !== groupId)
    const fallbackGroupId = remaining[0]?.id
    updateConfig(prev => ({
      ...prev,
      groups: remaining,
      slots: prev.slots.map(s =>
        s.assignmentType === 'group' && s.groupId === groupId
          ? { ...s, groupId: fallbackGroupId }
          : s
      )
    }))
    if (activeGroupId === groupId && fallbackGroupId) {
      setActiveGroupId(fallbackGroupId)
    }
  }

  const handleAssignMemberToGroup = (memberId: string, targetGroupId: string) => {
    updateConfig(prev => ({
      ...prev,
      groups: prev.groups.map(group => {
        const withoutMember = group.memberIds.filter(id => id !== memberId)
        if (group.id === targetGroupId) {
          return { ...group, memberIds: [...withoutMember, memberId] }
        }
        return { ...group, memberIds: withoutMember }
      })
    }))
  }

  const handleRemoveMemberFromGroup = (memberId: string, groupId: string) => {
    updateConfig(prev => ({
      ...prev,
      groups: prev.groups.map(group =>
        group.id === groupId
          ? { ...group, memberIds: group.memberIds.filter(id => id !== memberId) }
          : group
      )
    }))
  }

  const handleAutoSplitMembers = () => {
    const eligible = members.filter(m =>
      autoSplitRanks.length === 0 ? true : autoSplitRanks.includes(m.rank)
    )
    if (eligible.length === 0) {
      toast.warning('No Matching Members', 'Select at least one rank with active members.')
      return
    }
    const distributed = autoSplitMembersIntoGroups(eligible, config.groups)
    updateConfig(prev => ({ ...prev, groups: distributed }))
    setShowAutoSplitPanel(false)
    toast.success(
      'Groups Auto-Split',
      `Balanced ${eligible.length} servers across ${distributed.length} groups by rank.`
    )
  }

  const handleAutoAlternateSlots = () => {
    if (config.groups.length === 0) return
    updateConfig(prev => ({
      ...prev,
      slots: autoAlternateSlotGroups(prev.slots, prev.groups)
    }))
    toast.success('Groups Alternated', 'Rotated assigned groups across all group-based Mass slots.')
  }

  const handleAddSlot = (section: 'main' | 'special') => {
    const defaultDate = event.startDate || new Date().toISOString().slice(0, 10)
    const newSlot: EventServiceSlot = {
      id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      section,
      dayNumber: section === 'main' ? '' : undefined,
      massLabel: section === 'main' ? 'Simbang Gabi' : 'Special Mass',
      date: defaultDate,
      timeLabel: '6:00 PM',
      startTime: '18:00',
      endTime: '19:00',
      assignmentType: 'group',
      groupId: config.groups[0]?.id,
      syncToAttendance: true
    }
    updateConfig(prev => ({ ...prev, slots: [...prev.slots, newSlot] }))
  }

  const handleUpdateSlot = (slotId: string, patch: Partial<EventServiceSlot>) => {
    updateConfig(prev => ({
      ...prev,
      slots: prev.slots.map(slot => {
        if (slot.id !== slotId) return slot
        const next: EventServiceSlot = { ...slot, ...patch }
        if (patch.timeLabel !== undefined) {
          const parsed = parseTimeLabelTo24h(patch.timeLabel)
          next.startTime = parsed
          next.endTime = parsed ? addOneHour24h(parsed) : undefined
          if (!parsed) next.syncToAttendance = false
        }
        if (patch.assignmentType === 'sunday_servers') {
          next.syncToAttendance = false
          next.groupId = undefined
          if (!next.customLabel) next.customLabel = 'SUNDAY SERVERS'
        } else if (patch.assignmentType === 'all_servers') {
          next.groupId = undefined
          if (!next.customLabel) next.customLabel = 'ALL SERVERS'
          if (next.startTime) next.syncToAttendance = true
        } else if (patch.assignmentType === 'group') {
          if (!next.groupId) next.groupId = prev.groups[0]?.id
          if (next.startTime) next.syncToAttendance = true
        }
        return next
      })
    }))
  }

  const handleDeleteSlot = (slotId: string) => {
    updateConfig(prev => ({
      ...prev,
      slots: prev.slots.filter(s => s.id !== slotId)
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await eventScheduleService.saveEventServiceSchedule(
        event.id,
        config,
        profile?.email || profile?.displayName || 'Admin'
      )
      setConfig(saved)
      setIsDirty(false)
      toast.success('Saved', 'Event service schedule & groupings saved.')
    } catch (err) {
      console.error('Failed to save event service schedule:', err)
      toast.error('Save Failed', 'Could not save event service schedule.')
    } finally {
      setSaving(false)
    }
  }

  const handleSyncToAttendance = async () => {
    if (!canSyncAttendance) {
      toast.warning('Permission Required', 'You need Schedule Management permission to sync to Schedules & Attendance.')
      return
    }
    setSyncing(true)
    try {
      const result = await eventScheduleService.syncEventScheduleToAttendance(
        event,
        config,
        profile?.email || profile?.displayName || 'Admin'
      )
      setConfig(result.config)
      setIsDirty(false)
      toast.success(
        'Synced to Schedules & Attendance',
        `Created ${result.created}, updated ${result.updated}, removed ${result.deleted} (${result.skipped} PDF-only).`
      )
    } catch (err) {
      console.error('Failed to sync event schedule:', err)
      toast.error('Sync Failed', err instanceof Error ? err.message : 'Failed to sync schedules.')
    } finally {
      setSyncing(false)
    }
  }

  const mainSlots = config.slots.filter(s => s.section === 'main')
  const specialSlots = config.slots.filter(s => s.section === 'special')
  const visibleSlots = slotSectionFilter === 'main' ? mainSlots : specialSlots
  const syncedSlotsCount = config.slots.filter(s => Boolean(s.linkedScheduleId)).length
  const syncEnabledCount = config.slots.filter(s => s.syncToAttendance && Boolean(s.startTime || parseTimeLabelTo24h(s.timeLabel))).length

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center text-sm font-semibold text-slate-500">
        Loading Event Service Schedule &amp; Groupings...
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Command Header */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                Isolated from Monthly Publication
              </span>
              {syncedSlotsCount > 0 && (
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {syncedSlotsCount} Synced to Attendance
                </span>
              )}
              {isDirty && (
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  Unsaved Changes
                </span>
              )}
            </div>
            <h3 className="text-base font-black text-slate-900 mt-1">
              Event Service Schedule &amp; Groupings
            </h3>
            <p className="text-xs font-medium text-slate-500">
              Encode server groupings, build Simbang Gabi or special event Mass schedules, sync to Attendance, and export official PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="dense"
                onClick={handleSave}
                loading={saving}
                disabled={saving || syncing}
              >
                Save Draft
              </Button>
            )}
            {canSyncAttendance && (
              <Button
                type="button"
                variant="success"
                size="dense"
                onClick={handleSyncToAttendance}
                loading={syncing}
                disabled={syncing || saving || config.slots.length === 0}
              >
                Sync to Schedules &amp; Attendance ({syncEnabledCount})
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="dense"
              onClick={() => setExportModalOpen(true)}
              disabled={config.slots.length === 0}
            >
              Export / Preview PDF
            </Button>
          </div>
        </div>

        {/* Title + Simbang Gabi 1-Click Preset Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-slate-100">
          <div className="lg:col-span-6">
            <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
              Schedule Title (Printed on PDF)
            </label>
            <input
              type="text"
              value={config.title}
              disabled={!canEdit}
              onChange={e => updateConfig(prev => ({ ...prev, title: e.target.value }))}
              placeholder="Schedule for Simbang Gabi and Christmas 2026"
              className="w-full p-2.5 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50/70 text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {canEdit && (
            <div className="lg:col-span-6 flex flex-wrap items-end gap-2">
              <div className="w-24">
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                  Year
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2040}
                  value={presetYear}
                  onChange={e => setPresetYear(Number(e.target.value) || new Date().getFullYear())}
                  className="w-full p-2.5 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50/70 text-slate-900"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="dense"
                onClick={handleLoadSimbangGabiPreset}
              >
                Load Simbang Gabi &amp; Christmas Preset
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 1: GROUPINGS MANAGER */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-slate-900">1. Server Groupings</h4>
            <p className="text-xs text-slate-500">
              Select a group below and click servers on the right to quickly encode your lineup (uses Nickname on PDF).
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="dense"
                onClick={() => setShowAutoSplitPanel(prev => !prev)}
              >
                {showAutoSplitPanel ? 'Close Auto-Split' : 'Auto-Split (Balanced)'}
              </Button>
              <Button type="button" variant="outline" size="dense" onClick={handleAddGroup}>
                + Add Group
              </Button>
            </div>
          )}
        </div>

        {/* Optional Auto-Split Balanced by Rank Panel */}
        {showAutoSplitPanel && canEdit && (
          <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-black text-indigo-950">
                Auto-Split Active Servers Evenly Across {config.groups.length} Groups (Balanced by Rank)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {MEMBER_RANKS.map(rank => {
                  const selected = autoSplitRanks.includes(rank)
                  return (
                    <button
                      key={rank}
                      type="button"
                      onClick={() =>
                        setAutoSplitRanks(prev =>
                          prev.includes(rank) ? prev.filter(r => r !== rank) : [...prev, rank]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                        selected
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {rank}
                    </button>
                  )
                })}
              </div>
            </div>
            <Button type="button" variant="primary" size="dense" onClick={handleAutoSplitMembers}>
              Run Balanced Split
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Group Cards */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {config.groups.map(group => {
              const colorMeta = EVENT_GROUP_COLORS[group.color] || EVENT_GROUP_COLORS.blue
              const isSelectedTarget = activeGroupId === group.id
              return (
                <div
                  key={group.id}
                  onClick={() => setActiveGroupId(group.id)}
                  className={`rounded-2xl border-2 transition overflow-hidden flex flex-col cursor-pointer ${
                    isSelectedTarget
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                      : colorMeta.cardBorderClass
                  }`}
                >
                  <div className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${colorMeta.headerBgClass}`}>
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <input
                        type="text"
                        value={group.name}
                        disabled={!canEdit}
                        onClick={e => e.stopPropagation()}
                        onChange={e =>
                          updateConfig(prev => ({
                            ...prev,
                            groups: prev.groups.map(g =>
                              g.id === group.id ? { ...g, name: e.target.value } : g
                            )
                          }))
                        }
                        className="w-full min-w-0 bg-transparent text-xs font-black focus:outline-hidden border-b border-transparent focus:border-current"
                      />
                      <span className="shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-md bg-white/80 text-slate-800">
                        {group.memberIds.length}
                      </span>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                        <CustomSelect
                          id={`group-color-${group.id}`}
                          value={group.color}
                          onChange={e =>
                            updateConfig(prev => ({
                              ...prev,
                              groups: prev.groups.map(g =>
                                g.id === group.id
                                  ? { ...g, color: e.target.value as EventGroupColor }
                                  : g
                              )
                            }))
                          }
                          options={EVENT_GROUP_COLOR_ORDER.map(c => ({
                            value: c,
                            label: EVENT_GROUP_COLORS[c].label
                          }))}
                          containerClassName="w-24"
                          className="!h-7 !text-[10px] !pl-2 !pr-6 !rounded-lg"
                        />
                        {config.groups.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveGroup(group.id)}
                            className="p-1 text-rose-600 hover:bg-rose-100 rounded-md cursor-pointer"
                            title="Delete group"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-white flex-1 space-y-1.5 max-h-64 overflow-y-auto">
                    {group.memberIds.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic py-4 text-center">
                        No servers yet. Select this card &amp; click servers on the right.
                      </p>
                    ) : (
                      group.memberIds.map((memberId, mIdx) => {
                        const member = memberMap.get(memberId)
                        const nick = member ? getMemberNicknameDisplay(member, 'nickname') : memberId
                        const full = member ? getMemberNicknameDisplay(member, 'fullname') : ''
                        return (
                          <div
                            key={memberId}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-black text-slate-900">
                                {mIdx + 1}. {nick}
                              </span>
                              {full && full.toLowerCase() !== nick.toLowerCase() && (
                                <span className="block text-[10px] text-slate-500 truncate">
                                  {full} {member?.rank ? `· ${member.rank}` : ''}
                                </span>
                              )}
                            </div>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation()
                                  handleRemoveMemberFromGroup(memberId, group.id)
                                }}
                                className="text-[11px] font-bold text-rose-500 hover:text-rose-700 px-1.5 py-0.5 rounded-md hover:bg-rose-50 cursor-pointer"
                                title="Remove from group"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Fast Manual Encode Member Picker */}
          {canEdit && (
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Add to:{' '}
                  <span className="text-indigo-700">
                    {config.groups.find(g => g.id === activeGroupId)?.name || 'Select Group'}
                  </span>
                </span>
                <span className="text-[10px] font-bold text-slate-500">
                  {filteredPickerMembers.length} active
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={memberSearch}
                  onChange={e => setMemberSearch(e.target.value)}
                  placeholder="Search nickname or name..."
                  className="flex-1 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
                <CustomSelect
                  id="event-groupings-rank-filter"
                  value={rankFilter}
                  onChange={e => setRankFilter(String(e.target.value))}
                  options={[
                    { value: 'all', label: 'All Ranks' },
                    ...MEMBER_RANKS.map(rank => ({ value: rank, label: rank }))
                  ]}
                  containerClassName="w-32 shrink-0"
                  className="!h-9 !text-xs"
                />
              </div>

              <div className="max-h-64 overflow-y-auto space-y-1 pr-0.5">
                {filteredPickerMembers.map(member => {
                  const assignedGroup = assignedMemberGroupMap.get(member.id)
                  const inActiveGroup = assignedGroup?.id === activeGroupId
                  const nick = getMemberNicknameDisplay(member, 'nickname')
                  const full = getMemberNicknameDisplay(member, 'fullname')
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        if (inActiveGroup) {
                          handleRemoveMemberFromGroup(member.id, activeGroupId)
                        } else if (activeGroupId) {
                          handleAssignMemberToGroup(member.id, activeGroupId)
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                        inActiveGroup
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                          : 'bg-white border-slate-200/80 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{nick}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {full} · {member.rank}
                        </div>
                      </div>
                      {assignedGroup ? (
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-black border ${
                            EVENT_GROUP_COLORS[assignedGroup.color]?.badgeClass || ''
                          }`}
                        >
                          {assignedGroup.name}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] font-bold text-indigo-600">+ Add</span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: MASS SCHEDULE SLOTS */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-black text-slate-900">2. Mass Schedule Slots</h4>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSlotSectionFilter('main')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  slotSectionFilter === 'main'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Main Schedule ({mainSlots.length})
              </button>
              <button
                type="button"
                onClick={() => setSlotSectionFilter('special')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  slotSectionFilter === 'special'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Special / Holidays ({specialSlots.length})
              </button>
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="dense"
                onClick={handleAutoAlternateSlots}
                disabled={config.slots.length === 0 || config.groups.length === 0}
              >
                Auto-Alternate Groups
              </Button>
              <Button
                type="button"
                variant="primary"
                size="dense"
                onClick={() => handleAddSlot(slotSectionFilter)}
              >
                + Add Mass Slot
              </Button>
            </div>
          )}
        </div>

        {visibleSlots.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
            <p className="text-xs font-bold text-slate-600">
              No Mass slots in this section yet.
            </p>
            {canEdit && (
              <p className="text-[11px] text-slate-500">
                Click <strong>Load Simbang Gabi &amp; Christmas Preset</strong> above or <strong>+ Add Mass Slot</strong> to build your own.
              </p>
            )}
          </div>
        ) : (
          <div className="border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-600 border-b border-slate-200">
                  {slotSectionFilter === 'main' && <th className="p-2.5 w-16 text-center">Day</th>}
                  <th className="p-2.5">Mass / Occasion</th>
                  <th className="p-2.5 w-36">Date</th>
                  <th className="p-2.5 w-36">Time</th>
                  <th className="p-2.5 w-48">Assigned Servers</th>
                  <th className="p-2.5 w-28 text-center">Attendance Sync</th>
                  {canEdit && <th className="p-2.5 w-20 text-center">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSlots.map(slot => {
                  const hasValidTime = Boolean(slot.startTime || parseTimeLabelTo24h(slot.timeLabel))
                  const assignedGroup =
                    slot.assignmentType === 'group'
                      ? config.groups.find(g => g.id === slot.groupId)
                      : undefined
                  return (
                    <tr key={slot.id} className="hover:bg-slate-50/60">
                      {slotSectionFilter === 'main' && (
                        <td className="p-2 text-center">
                          <input
                            type="text"
                            value={slot.dayNumber || ''}
                            disabled={!canEdit}
                            onChange={e => handleUpdateSlot(slot.id, { dayNumber: e.target.value })}
                            placeholder="1"
                            className="w-12 text-center p-1.5 text-xs font-bold border border-slate-200 rounded-lg bg-white"
                          />
                        </td>
                      )}
                      <td className="p-2">
                        <input
                          type="text"
                          value={slot.massLabel}
                          disabled={!canEdit}
                          onChange={e => handleUpdateSlot(slot.id, { massLabel: e.target.value })}
                          className="w-full p-1.5 text-xs font-bold border border-slate-200 rounded-lg bg-white"
                        />
                      </td>
                      <td className="p-2">
                        <DatePicker
                          value={slot.date}
                          disabled={!canEdit}
                          onChange={val => handleUpdateSlot(slot.id, { date: val })}
                          size="dense"
                          placeholder="Select date"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={slot.timeLabel}
                          disabled={!canEdit}
                          onChange={e => handleUpdateSlot(slot.id, { timeLabel: e.target.value })}
                          placeholder="6:00 PM"
                          className="w-full p-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white"
                        />
                      </td>
                      <td className="p-2">
                        <CustomSelect
                          id={`slot-assign-${slot.id}`}
                          disabled={!canEdit}
                          value={
                            slot.assignmentType === 'group'
                              ? `group:${slot.groupId || ''}`
                              : slot.assignmentType
                          }
                          onChange={e => {
                            const val = String(e.target.value)
                            if (val.startsWith('group:')) {
                              handleUpdateSlot(slot.id, {
                                assignmentType: 'group',
                                groupId: val.slice(6)
                              })
                            } else {
                              handleUpdateSlot(slot.id, {
                                assignmentType: val as EventSlotAssignmentType
                              })
                            }
                          }}
                          options={[
                            ...config.groups.map(g => ({
                              value: `group:${g.id}`,
                              label: `${g.name} (${g.memberIds.length})`
                            })),
                            { value: 'all_servers', label: 'ALL SERVERS' },
                            { value: 'sunday_servers', label: 'SUNDAY SERVERS (PDF Only)' },
                            { value: 'custom', label: 'Custom Label' }
                          ]}
                          className={`!h-9 !text-xs !font-bold ${
                            assignedGroup
                              ? EVENT_GROUP_COLORS[assignedGroup.color]?.badgeClass || ''
                              : ''
                          }`}
                        />
                        {slot.assignmentType === 'custom' && (
                          <input
                            type="text"
                            value={slot.customLabel || ''}
                            disabled={!canEdit}
                            onChange={e => handleUpdateSlot(slot.id, { customLabel: e.target.value })}
                            placeholder="Custom label..."
                            className="mt-1 w-full p-1 text-[11px] font-semibold border border-slate-200 rounded-md bg-white"
                          />
                        )}
                      </td>
                      <td className="p-2 text-center">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEdit || !hasValidTime}
                            checked={slot.syncToAttendance && hasValidTime}
                            onChange={e =>
                              handleUpdateSlot(slot.id, { syncToAttendance: e.target.checked })
                            }
                            className="accent-indigo-600 rounded cursor-pointer"
                          />
                          <span className="text-[10px] font-bold text-slate-600">
                            {!hasValidTime
                              ? 'PDF only'
                              : slot.syncToAttendance
                                ? slot.linkedScheduleId
                                  ? 'Synced'
                                  : 'Will sync'
                                : 'PDF only'}
                          </span>
                        </label>
                      </td>
                      {canEdit && (
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteSlot(slot.id)}
                            className="inline-flex items-center justify-center p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete slot"
                            aria-label="Delete slot"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Vestment / Footer Note */}
        <div className="pt-2">
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
            PDF Bottom Note (e.g. Vestment Guide)
          </label>
          <input
            type="text"
            value={config.vestmentNote}
            disabled={!canEdit}
            onChange={e => updateConfig(prev => ({ ...prev, vestmentNote: e.target.value }))}
            placeholder="NOTE: VESTMENT - Simbang Gabi ACV || Misa De Gallo SSV"
            className="w-full p-2.5 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50/70 text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Uniform PDF Export & 1:1 Live Preview Modal */}
      <EventServiceScheduleExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        config={config}
        members={members}
      />
    </div>
  )
}
