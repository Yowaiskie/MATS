export type EventGroupColor = 'blue' | 'green' | 'amber' | 'purple' | 'rose' | 'slate'

export interface EventServiceGroup {
  id: string
  name: string
  color: EventGroupColor
  memberIds: string[]
}

export type EventSlotAssignmentType = 'group' | 'all_servers' | 'sunday_servers' | 'custom'

export interface EventServiceSlot {
  id: string
  section: 'main' | 'special'
  dayNumber?: string
  massLabel: string
  date: string // YYYY-MM-DD
  timeLabel: string // e.g. '6:00 PM', '4:30 AM', 'SUNDAY SCHEDULE'
  startTime?: string // HH:MM (24h) used when syncing to schedules collection
  endTime?: string // HH:MM (24h)
  assignmentType: EventSlotAssignmentType
  groupId?: string
  customLabel?: string
  customMemberIds?: string[]
  syncToAttendance: boolean
  linkedScheduleId?: string
}

export interface EventServiceScheduleConfig {
  eventId: string
  title: string
  vestmentNote: string
  groups: EventServiceGroup[]
  slots: EventServiceSlot[]
  lastSyncedAt?: string
  updatedAt?: unknown
  updatedBy?: string
}

export interface EventGroupColorMeta {
  label: string
  badgeClass: string
  cardBorderClass: string
  headerBgClass: string
  pdfFill: [number, number, number]
  pdfCrispFill: [number, number, number]
}

export const EVENT_GROUP_COLORS: Record<EventGroupColor, EventGroupColorMeta> = {
  blue: {
    label: 'Blue',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    cardBorderClass: 'border-blue-300/80',
    headerBgClass: 'bg-blue-50/90 text-blue-900',
    pdfFill: [157, 195, 230],
    pdfCrispFill: [224, 236, 248]
  },
  green: {
    label: 'Green',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    cardBorderClass: 'border-emerald-300/80',
    headerBgClass: 'bg-emerald-50/90 text-emerald-900',
    pdfFill: [169, 209, 142],
    pdfCrispFill: [229, 242, 220]
  },
  amber: {
    label: 'Amber',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    cardBorderClass: 'border-amber-300/80',
    headerBgClass: 'bg-amber-50/90 text-amber-900',
    pdfFill: [255, 230, 153],
    pdfCrispFill: [254, 245, 215]
  },
  purple: {
    label: 'Purple',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-300',
    cardBorderClass: 'border-purple-300/80',
    headerBgClass: 'bg-purple-50/90 text-purple-900',
    pdfFill: [217, 194, 240],
    pdfCrispFill: [241, 234, 249]
  },
  rose: {
    label: 'Rose',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    cardBorderClass: 'border-rose-300/80',
    headerBgClass: 'bg-rose-50/90 text-rose-900',
    pdfFill: [248, 203, 212],
    pdfCrispFill: [253, 235, 239]
  },
  slate: {
    label: 'Gray',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    cardBorderClass: 'border-slate-300/80',
    headerBgClass: 'bg-slate-100/90 text-slate-900',
    pdfFill: [226, 232, 240],
    pdfCrispFill: [241, 245, 249]
  }
}

export const EVENT_GROUP_COLOR_ORDER: EventGroupColor[] = [
  'blue',
  'green',
  'amber',
  'purple',
  'rose',
  'slate'
]
