import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore'
import { db } from '@/firebase/config'
import { auditService } from '@/services/auditService'
import type { Event } from '@/types/event'
import type { Member } from '@/types/member'
import type {
  EventServiceGroup,
  EventServiceScheduleConfig,
  EventServiceSlot
} from '@/types/eventSchedule'

const EVENT_SERVICE_SCHEDULES_COLLECTION = 'eventServiceSchedules'
const SCHEDULES_COLLECTION = 'schedules'

export function parseTimeLabelTo24h(timeLabel: string): string | undefined {
  const cleaned = (timeLabel || '').trim().toUpperCase()
  const match = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/)
  if (!match) {
    const raw24 = cleaned.match(/^(\d{1,2}):(\d{2})$/)
    if (!raw24) return undefined
    const h = Number(raw24[1])
    const m = Number(raw24[2])
    if (h < 0 || h > 23 || m < 0 || m > 59) return undefined
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  let hour = Number(match[1])
  const minute = Number(match[2])
  const meridian = match[3]
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return undefined
  if (meridian === 'AM') {
    if (hour === 12) hour = 0
  } else {
    if (hour !== 12) hour += 12
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function addOneHour24h(startTime?: string): string {
  if (!startTime) return '00:00'
  const [hStr, mStr] = startTime.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (isNaN(h) || isNaN(m)) return startTime
  const nextH = (h + 1) % 24
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatTime24hToLabel(time24?: string): string {
  if (!time24) return ''
  const [hStr, mStr] = time24.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (isNaN(h) || isNaN(m)) return time24
  const meridian = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${meridian}`
}

export function getMemberNicknameDisplay(member: Member, mode: 'nickname' | 'fullname' = 'nickname'): string {
  if (mode === 'fullname') {
    const first = member.firstName?.trim() || ''
    const last = member.lastName?.trim() || ''
    return `${first} ${last}`.trim() || member.nickname?.trim() || 'Unnamed'
  }
  const nick = member.nickname?.trim()
  if (nick) return nick
  const first = member.firstName?.trim()
  if (first) return first.split(/\s+/)[0]
  return member.lastName?.trim() || 'Server'
}

export function resolveSlotServerLabel(
  slot: EventServiceSlot,
  groups: EventServiceGroup[]
): string {
  if (slot.assignmentType === 'group') {
    const found = groups.find(g => g.id === slot.groupId)
    return found?.name || 'Unassigned'
  }
  if (slot.assignmentType === 'all_servers') {
    return slot.customLabel?.trim() || 'ALL SERVERS'
  }
  if (slot.assignmentType === 'sunday_servers') {
    return slot.customLabel?.trim() || 'SUNDAY SERVERS'
  }
  return slot.customLabel?.trim() || 'Custom'
}

export function resolveSlotAssignedMembers(
  slot: EventServiceSlot,
  groups: EventServiceGroup[]
): string[] {
  if (slot.assignmentType === 'group') {
    const found = groups.find(g => g.id === slot.groupId)
    return found ? Array.from(new Set(found.memberIds)) : []
  }
  if (slot.assignmentType === 'all_servers') {
    const allIds = groups.flatMap(g => g.memberIds)
    return Array.from(new Set(allIds))
  }
  if (slot.assignmentType === 'custom') {
    return Array.from(new Set(slot.customMemberIds || []))
  }
  return []
}

export function buildBlankEventServiceSchedule(
  eventId: string,
  eventTitle: string
): EventServiceScheduleConfig {
  return {
    eventId,
    title: `Schedule for ${eventTitle}`,
    vestmentNote: '',
    groups: [
      { id: 'grp-1', name: 'Group 1', color: 'blue', memberIds: [] },
      { id: 'grp-2', name: 'Group 2', color: 'green', memberIds: [] }
    ],
    slots: []
  }
}

export function buildSimbangGabiPreset(
  eventId: string,
  year: number,
  existingGroups?: EventServiceGroup[]
): EventServiceScheduleConfig {
  const groups: EventServiceGroup[] =
    existingGroups && existingGroups.length >= 2
      ? existingGroups
      : [
          { id: 'grp-1', name: 'Group 1', color: 'blue', memberIds: existingGroups?.[0]?.memberIds || [] },
          { id: 'grp-2', name: 'Group 2', color: 'green', memberIds: existingGroups?.[1]?.memberIds || [] }
        ]

  const g1 = groups[0].id
  const g2 = groups[1].id
  const nextYear = year + 1

  const pad = (n: number) => String(n).padStart(2, '0')
  const dec = (day: number) => `${year}-12-${pad(day)}`

  const slots: EventServiceSlot[] = []
  let idx = 0
  const pushSlot = (
    section: 'main' | 'special',
    dayNumber: string | undefined,
    massLabel: string,
    date: string,
    timeLabel: string,
    assignmentType: EventServiceSlot['assignmentType'],
    groupId?: string,
    customLabel?: string,
    syncToAttendance = true
  ) => {
    idx += 1
    const startTime = parseTimeLabelTo24h(timeLabel)
    slots.push({
      id: `slot-${section}-${idx}`,
      section,
      dayNumber,
      massLabel,
      date,
      timeLabel,
      startTime,
      endTime: startTime ? addOneHour24h(startTime) : undefined,
      assignmentType,
      groupId,
      customLabel,
      syncToAttendance: syncToAttendance && Boolean(startTime)
    })
  }

  // Day 1 - Dec 15 (Simbang Gabi 6pm, 8pm) + Dec 16 (Misa de Gallo 4:30am)
  // Pattern follows uploaded schedule: alternating Group 1 / Group 2 across novena days
  let toggle = 0
  const nextGroup = () => {
    const id = toggle % 2 === 0 ? g1 : g2
    toggle += 1
    return id
  }

  for (let dayNum = 1; dayNum <= 9; dayNum++) {
    const eveDay = 14 + dayNum // Dec 15 .. Dec 23
    const dawnDay = 15 + dayNum // Dec 16 .. Dec 24

    pushSlot('main', String(dayNum), 'Simbang Gabi', dec(eveDay), '7:00 PM', 'group', nextGroup())
    pushSlot('main', String(dayNum), 'Simbang Gabi', dec(eveDay), '9:00 PM', 'group', nextGroup())
    pushSlot('main', String(dayNum), 'Misa de Gallo', dec(dawnDay), '4:00 AM', 'group', nextGroup())
  }

  // Special Holiday Masses (Image 2)
  pushSlot('special', undefined, 'CHRISTMAS EVE', dec(24), '6:00 PM', 'group', g2)
  pushSlot('special', undefined, 'CHRISTMAS EVE', dec(24), '8:00 PM', 'group', g1)
  pushSlot('special', undefined, 'CHRISTMAS DAY', dec(25), 'SUNDAY SCHEDULE', 'sunday_servers', undefined, 'SUNDAY SERVERS', false)

  pushSlot('special', undefined, "NEW YEAR'S EVE", dec(31), '5:00 PM', 'all_servers', undefined, 'ALL SERVERS', true)
  pushSlot('special', undefined, "NEW YEAR'S EVE", dec(31), '6:30 PM', 'group', g2)
  pushSlot('special', undefined, "NEW YEAR'S EVE", dec(31), '8:00 PM', 'group', g1)
  pushSlot('special', undefined, "NEW YEAR'S DAY", `${nextYear}-01-01`, 'SUNDAY SCHEDULE', 'sunday_servers', undefined, 'SUNDAY SERVERS', false)

  return {
    eventId,
    title: `Schedule for Simbang Gabi and Christmas ${year}`,
    vestmentNote: 'NOTE: VESTMENT - Simbang Gabi ACV || Misa De Gallo SSV',
    groups,
    slots
  }
}

/**
 * Balanced distribution of members across groups by rank (Chevaliers, Paladins, Squires, etc.).
 */
export function autoSplitMembersIntoGroups(
  members: Member[],
  groups: EventServiceGroup[]
): EventServiceGroup[] {
  if (groups.length === 0) return groups

  const buckets = new Map<string, Member[]>()
  members.forEach(m => {
    const rankKey = (m.rank || 'Other').trim()
    const list = buckets.get(rankKey) || []
    list.push(m)
    buckets.set(rankKey, list)
  })

  const nextGroups: EventServiceGroup[] = groups.map(g => ({ ...g, memberIds: [] }))
  let pointer = 0

  Array.from(buckets.values()).forEach(rankMembers => {
    const sorted = [...rankMembers].sort((a, b) =>
      getMemberNicknameDisplay(a).localeCompare(getMemberNicknameDisplay(b))
    )
    sorted.forEach(m => {
      nextGroups[pointer % nextGroups.length].memberIds.push(m.id)
      pointer += 1
    })
  })

  return nextGroups
}

/**
 * Alternates group assignments cleanly across all slots whose assignmentType is 'group'.
 */
export function autoAlternateSlotGroups(
  slots: EventServiceSlot[],
  groups: EventServiceGroup[]
): EventServiceSlot[] {
  if (groups.length === 0) return slots
  let idx = 0
  return slots.map(slot => {
    if (slot.assignmentType !== 'group') return slot
    const assignedGroup = groups[idx % groups.length]
    idx += 1
    return { ...slot, groupId: assignedGroup.id }
  })
}

export interface SyncEventScheduleResult {
  created: number
  updated: number
  deleted: number
  skipped: number
  config: EventServiceScheduleConfig
}

function sanitizeSlotForFirestore(slot: EventServiceSlot): EventServiceSlot {
  const clean: EventServiceSlot = {
    id: slot.id,
    section: slot.section,
    massLabel: slot.massLabel || '',
    date: slot.date || '',
    timeLabel: slot.timeLabel || '',
    assignmentType: slot.assignmentType,
    syncToAttendance: Boolean(slot.syncToAttendance)
  }
  if (slot.dayNumber !== undefined) clean.dayNumber = slot.dayNumber
  if (slot.startTime !== undefined) clean.startTime = slot.startTime
  if (slot.endTime !== undefined) clean.endTime = slot.endTime
  if (slot.groupId !== undefined) clean.groupId = slot.groupId
  if (slot.customLabel !== undefined) clean.customLabel = slot.customLabel
  if (slot.customMemberIds !== undefined) clean.customMemberIds = slot.customMemberIds
  if (slot.linkedScheduleId !== undefined) clean.linkedScheduleId = slot.linkedScheduleId
  return clean
}

export const eventScheduleService = {
  async getEventServiceSchedule(eventId: string): Promise<EventServiceScheduleConfig | null> {
    const ref = doc(db, EVENT_SERVICE_SCHEDULES_COLLECTION, eventId)
    const snap = await getDoc(ref)
    if (!snap.exists()) return null
    const data = snap.data() as Partial<EventServiceScheduleConfig>
    return {
      eventId,
      title: data.title || 'Event Service Schedule',
      vestmentNote: data.vestmentNote || '',
      groups: Array.isArray(data.groups) ? data.groups : [],
      slots: Array.isArray(data.slots) ? data.slots : [],
      lastSyncedAt: data.lastSyncedAt,
      updatedAt: data.updatedAt,
      updatedBy: data.updatedBy
    }
  },

  async saveEventServiceSchedule(
    eventId: string,
    config: EventServiceScheduleConfig,
    performedBy = 'Admin'
  ): Promise<EventServiceScheduleConfig> {
    const ref = doc(db, EVENT_SERVICE_SCHEDULES_COLLECTION, eventId)
    const sanitizedGroups = config.groups.map(g => ({
      id: g.id,
      name: g.name,
      color: g.color,
      memberIds: Array.isArray(g.memberIds) ? g.memberIds : []
    }))
    const sanitizedSlots = config.slots.map(sanitizeSlotForFirestore)
    const payload = {
      eventId,
      title: config.title.trim() || 'Event Service Schedule',
      vestmentNote: config.vestmentNote || '',
      groups: sanitizedGroups,
      slots: sanitizedSlots,
      lastSyncedAt: config.lastSyncedAt || null,
      updatedAt: serverTimestamp(),
      updatedBy: performedBy
    }
    await setDoc(ref, payload, { merge: true })
    return {
      ...config,
      eventId,
      groups: sanitizedGroups,
      slots: sanitizedSlots,
      updatedBy: performedBy
    }
  },

  /**
   * Idempotently syncs enabled event mass slots into the `schedules` collection
   * with `eventId` set and `publicationId` omitted (keeping Monthly Publications untouched).
   */
  async syncEventScheduleToAttendance(
    event: Pick<Event, 'id' | 'title' | 'location'>,
    config: EventServiceScheduleConfig,
    performedBy = 'Admin'
  ): Promise<SyncEventScheduleResult> {
    const existingQuery = query(
      collection(db, SCHEDULES_COLLECTION),
      where('eventId', '==', event.id)
    )
    const existingSnap = await getDocs(existingQuery)
    const existingById = new Map<string, { id: string; eventSlotId?: string }>()
    const existingBySlotId = new Map<string, string>()

    existingSnap.docs.forEach(d => {
      const data = d.data() as { eventSlotId?: string }
      existingById.set(d.id, { id: d.id, eventSlotId: data.eventSlotId })
      if (data.eventSlotId) {
        existingBySlotId.set(data.eventSlotId, d.id)
      }
    })

    let created = 0
    let updated = 0
    let deleted = 0
    let skipped = 0
    const retainedScheduleIds = new Set<string>()
    const updatedSlots: EventServiceSlot[] = []

    for (const slot of config.slots) {
      const resolvedStart = slot.startTime || parseTimeLabelTo24h(slot.timeLabel)
      const resolvedEnd = slot.endTime || (resolvedStart ? addOneHour24h(resolvedStart) : undefined)

      if (!slot.syncToAttendance || !slot.date || !resolvedStart) {
        skipped += 1
        updatedSlots.push({ ...slot, linkedScheduleId: undefined })
        continue
      }

      const assignedMembers = resolveSlotAssignedMembers(slot, config.groups)
      const groupLabel = resolveSlotServerLabel(slot, config.groups)
      const dayPrefix = slot.dayNumber ? `Day ${slot.dayNumber} - ` : ''
      const scheduleTitle = `${dayPrefix}${slot.massLabel} (${groupLabel})`

      const existingId =
        (slot.linkedScheduleId && existingById.has(slot.linkedScheduleId)
          ? slot.linkedScheduleId
          : undefined) || existingBySlotId.get(slot.id)

      const scheduleData = {
        eventId: event.id,
        eventTitle: event.title,
        eventGroupLabel: groupLabel,
        eventSlotId: slot.id,
        title: scheduleTitle,
        category: 'mass_special' as const,
        date: slot.date,
        startTime: resolvedStart,
        endTime: resolvedEnd || addOneHour24h(resolvedStart),
        location: event.location || 'Parish Church',
        assignedMembers,
        updatedAt: serverTimestamp()
      }

      if (existingId) {
        await updateDoc(doc(db, SCHEDULES_COLLECTION, existingId), scheduleData)
        retainedScheduleIds.add(existingId)
        updated += 1
        updatedSlots.push({
          ...slot,
          startTime: resolvedStart,
          endTime: resolvedEnd,
          linkedScheduleId: existingId
        })
      } else {
        const createdRef = await addDoc(collection(db, SCHEDULES_COLLECTION), {
          ...scheduleData,
          status: 'upcoming',
          createdAt: serverTimestamp()
        })
        retainedScheduleIds.add(createdRef.id)
        created += 1
        updatedSlots.push({
          ...slot,
          startTime: resolvedStart,
          endTime: resolvedEnd,
          linkedScheduleId: createdRef.id
        })
      }
    }

    // Remove previously synced event schedules for slots that were removed or toggled off
    for (const [docId] of existingById) {
      if (!retainedScheduleIds.has(docId)) {
        await deleteDoc(doc(db, SCHEDULES_COLLECTION, docId))
        deleted += 1
      }
    }

    const syncedConfig: EventServiceScheduleConfig = {
      ...config,
      slots: updatedSlots,
      lastSyncedAt: new Date().toISOString()
    }

    await this.saveEventServiceSchedule(event.id, syncedConfig, performedBy)

    await auditService.logAction(
      'SCHEDULE_UPDATE',
      'schedule',
      `Synced Event Service Schedule for "${event.title}" (Created: ${created}, Updated: ${updated}, Removed: ${deleted}, PDF-only: ${skipped})`,
      performedBy,
      { eventId: event.id, created, updated, deleted, skipped }
    )

    return { created, updated, deleted, skipped, config: syncedConfig }
  }
}
