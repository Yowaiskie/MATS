export type CalendarEventColorId =
  | 'green'
  | 'white'
  | 'purple'
  | 'red'
  | 'rose'
  | 'blue'
  | 'indigo'
  | 'teal'
  | 'orange'
  | 'slate'

export type CalendarEventColorGroup = 'liturgical' | 'other'

export interface CalendarEventColorPreset {
  id: CalendarEventColorId
  group: CalendarEventColorGroup
  label: string
  shortLabel: string
  description: string
  hex: string
  dotClass: string
  borderClass: string
  badgeClass: string
  ringClass: string
}

export const DEFAULT_CALENDAR_EVENT_COLOR: CalendarEventColorId = 'indigo'

export const CALENDAR_EVENT_COLORS: readonly CalendarEventColorPreset[] = [
  // Liturgical Year presets (aligned with PublicationFormModal LITURGICAL_COLORS)
  {
    id: 'green',
    group: 'liturgical',
    label: 'Green',
    shortLabel: 'Ordinary Time',
    description: 'Ordinary Time (Karaniwang Panahon)',
    hex: '#059669',
    dotClass: 'bg-emerald-600',
    borderClass: 'border-l-emerald-600',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    ringClass: 'ring-emerald-500/40 border-emerald-500 bg-emerald-50/70'
  },
  {
    id: 'white',
    group: 'liturgical',
    label: 'White / Gold',
    shortLabel: 'White / Gold',
    description: 'Easter, Christmas, Feasts of the Lord & Mary',
    hex: '#eab308',
    dotClass: 'bg-amber-400',
    borderClass: 'border-l-amber-400',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    ringClass: 'ring-amber-400/50 border-amber-500 bg-amber-50/80'
  },
  {
    id: 'purple',
    group: 'liturgical',
    label: 'Violet / Purple',
    shortLabel: 'Violet / Purple',
    description: 'Advent, Lent, Penitential & Memorials',
    hex: '#9333ea',
    dotClass: 'bg-purple-600',
    borderClass: 'border-l-purple-600',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    ringClass: 'ring-purple-500/40 border-purple-500 bg-purple-50/70'
  },
  {
    id: 'red',
    group: 'liturgical',
    label: 'Red',
    shortLabel: 'Red',
    description: 'Pentecost, Palm Sunday, Good Friday, Martyrs',
    hex: '#e11d48',
    dotClass: 'bg-rose-600',
    borderClass: 'border-l-rose-600',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    ringClass: 'ring-rose-500/40 border-rose-500 bg-rose-50/70'
  },
  {
    id: 'rose',
    group: 'liturgical',
    label: 'Rose / Pink',
    shortLabel: 'Rose / Pink',
    description: 'Gaudete & Laetare Sundays',
    hex: '#ec4899',
    dotClass: 'bg-pink-500',
    borderClass: 'border-l-pink-500',
    badgeClass: 'bg-pink-100 text-pink-800 border-pink-200',
    ringClass: 'ring-pink-400/40 border-pink-500 bg-pink-50/70'
  },
  {
    id: 'blue',
    group: 'liturgical',
    label: 'Blue',
    shortLabel: 'Marian Blue',
    description: 'Marian Feasts & Solemnities',
    hex: '#0284c7',
    dotClass: 'bg-sky-600',
    borderClass: 'border-l-sky-600',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    ringClass: 'ring-sky-500/40 border-sky-500 bg-sky-50/70'
  },
  // Curated Other colors
  {
    id: 'indigo',
    group: 'other',
    label: 'Indigo (Default)',
    shortLabel: 'Ministry Event',
    description: 'General Ministry Event',
    hex: '#4f46e5',
    dotClass: 'bg-indigo-600',
    borderClass: 'border-l-indigo-500',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    ringClass: 'ring-indigo-500/40 border-indigo-500 bg-indigo-50/70'
  },
  {
    id: 'teal',
    group: 'other',
    label: 'Teal',
    shortLabel: 'Formation',
    description: 'Formation, Workshop & Training',
    hex: '#0d9488',
    dotClass: 'bg-teal-600',
    borderClass: 'border-l-teal-600',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    ringClass: 'ring-teal-500/40 border-teal-500 bg-teal-50/70'
  },
  {
    id: 'orange',
    group: 'other',
    label: 'Orange',
    shortLabel: 'Fellowship',
    description: 'Fellowship, Youth & Outreach',
    hex: '#ea580c',
    dotClass: 'bg-orange-600',
    borderClass: 'border-l-orange-500',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    ringClass: 'ring-orange-500/40 border-orange-500 bg-orange-50/70'
  },
  {
    id: 'slate',
    group: 'other',
    label: 'Slate',
    shortLabel: 'Admin Note',
    description: 'Administrative & Internal Note',
    hex: '#475569',
    dotClass: 'bg-slate-600',
    borderClass: 'border-l-slate-500',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    ringClass: 'ring-slate-400/40 border-slate-500 bg-slate-100/80'
  }
] as const

export const LITURGICAL_CALENDAR_EVENT_COLORS = CALENDAR_EVENT_COLORS.filter(
  c => c.group === 'liturgical'
)

export const OTHER_CALENDAR_EVENT_COLORS = CALENDAR_EVENT_COLORS.filter(
  c => c.group === 'other'
)

const COLOR_MAP = new Map<CalendarEventColorId, CalendarEventColorPreset>(
  CALENDAR_EVENT_COLORS.map(preset => [preset.id, preset])
)

export function isValidCalendarEventColor(value?: string | null): value is CalendarEventColorId {
  if (!value) return false
  return COLOR_MAP.has(value as CalendarEventColorId)
}

export function getCalendarEventColorPreset(color?: string | null): CalendarEventColorPreset {
  if (isValidCalendarEventColor(color)) {
    return COLOR_MAP.get(color)!
  }
  return COLOR_MAP.get(DEFAULT_CALENDAR_EVENT_COLOR)!
}
