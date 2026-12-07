import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/firebase/config'
import { auditService } from '@/services/auditService'
import type { PermissionPreset } from '@/types/auth'
import type { SignaturePreset } from '@/types/signature'
import { DEFAULT_SIGNATURE_PRESETS } from '@/types/signature'
import type { QualificationPreset } from '@/types/attendanceCategory'
import { DEFAULT_QUALIFICATION_PRESETS } from '@/types/attendanceCategory'
import type { OrderRotationSettings } from '@/types/orderRotation'
import { DEFAULT_ORDER_ROTATION_SETTINGS } from '@/types/orderRotation'
import type { ExcusePolicySettings } from '@/types/excuse'
import { DEFAULT_EXCUSE_POLICY_SETTINGS } from '@/types/excuse'
import type { PdfPrintSettings } from '@/types/pdfPrintStyle'
import {
  getCachedGlobalPdfPrintSettings,
  normalizePdfPrintSettings,
  setCachedGlobalPdfPrintSettings
} from '@/utils/pdfPrintStyle'

const SETTINGS_COLLECTION = 'settings'
const REPORT_TEMPLATE_DOC = 'communityReport'
const REMINDER_TEMPLATE_DOC = 'reminderTemplate'
const POLICY_DOC = 'suspensionPolicy'
const SIGNATURE_PRESETS_DOC = 'signaturePresets'
const QUALIFICATION_PRESETS_DOC = 'qualificationPresets'
const ORDER_ROTATION_DOC = 'orderRotation'
const EXCUSE_POLICY_DOC = 'excusePolicy'
const PAX_TECUM_LANDING_DOC = 'paxTecumLanding'
const PDF_PRINT_STYLE_DOC = 'pdfPrintStyle'
const LOCAL_STORAGE_PRESETS_KEY = 'mats_dynamic_signature_presets_v2'
const LOCAL_STORAGE_QUALIFICATION_KEY = 'mats_qualification_presets_v1'
const LOCAL_STORAGE_ORDER_ROTATION_KEY = 'mats_order_rotation_settings_v1'
const LOCAL_STORAGE_EXCUSE_POLICY_KEY = 'mats_excuse_policy_settings_v1'

export interface PaxTecumLandingSettings {
  enabled: boolean
  linkedFormId: string
  linkedFormSlug?: string
  linkedFormTitle?: string
  updatedAt?: any
  updatedBy?: string
}

export const DEFAULT_PAX_TECUM_LANDING_SETTINGS: PaxTecumLandingSettings = {
  enabled: true,
  linkedFormId: '',
  linkedFormSlug: '',
  linkedFormTitle: ''
}

export const DEFAULT_REPORT_TEMPLATE = `{{dayOfWeek}}, {{scheduleDate}} ({{scheduleTitle}}, {{startTime}})

{{assignedMembers}}

Squires:
{{squires}}

Other Servers:
{{otherServers}}`

export const DEFAULT_REMINDER_TEMPLATE = `PAALALA: HINDI PA NAKUKUHA ANG ATTENDANCE / PENDING SCHEDULES
{{ministryName}}

Paalala po sa mga may pending na attendance sa mga sumusunod na schedule:

{{schedules}}

{{customNote}}

Paki-record po ang inyong attendance sa MATS Portal o ipaalam po sa Ministry Officers kung may concern sa inyong attendance.

Portal Link: {{portalUrl}}

Thank you po!`

export interface ReportSettings {
  template: string
  updatedAt?: any
}

export interface ReminderSettings {
  template: string
  updatedAt?: any
}

export interface SuspensionPolicySettings {
  warningAbsenceThreshold: number // default 2 (or 3 for 2-months)
  suspensionAbsenceThreshold: number // default 3 (or 5 for 2-months)
  evaluationMonths: number // default 1 (0 = All Time, 2 = 2-Month Publication Cycle)
  evaluationMonthStr?: string // e.g. "2026-07"
  includeSundays: boolean // default true
  includeWeekdays: boolean // default false
  includeMeetings: boolean // default true
  
  // Dynamic Unsuspension / Clearance Settings
  unsuspensionRequiresMeeting?: boolean // default true (must attend monthly meeting)
  unsuspensionRequiredMeetingMonths?: number // default 1 (number of distinct meeting months)
  unsuspensionRequiredMeetingCount?: number // backwards compatibility
  unsuspensionRequiresFormation?: boolean // default false
  unsuspensionRequiredFormationCount?: number // default 1
  autoPromptOnSchedulingSuspended?: boolean // default true
  excludeSuspendedFromAutoAssign?: boolean // default true
  updatedAt?: any
}

export interface PolicyPreset {
  id: string
  name: string
  description: string
  warningAbsenceThreshold: number
  suspensionAbsenceThreshold: number
  evaluationMonths: number
  badge: string
}

export const POLICY_PRESETS: PolicyPreset[] = [
  {
    id: 'preset_1_month',
    name: '1-Month Standard Cycle',
    description: 'Warning: 2 absences • Suspension: 3 absences (Monthly)',
    warningAbsenceThreshold: 2,
    suspensionAbsenceThreshold: 3,
    evaluationMonths: 1,
    badge: '1 Month'
  },
  {
    id: 'preset_2_months',
    name: '2-Month Publication Cycle',
    description: 'Warning: 3 absences • Suspension: 5 absences (Bi-Monthly Publication)',
    warningAbsenceThreshold: 3,
    suspensionAbsenceThreshold: 5,
    evaluationMonths: 2,
    badge: '2 Months (Recommended)'
  },
  {
    id: 'preset_3_months',
    name: '3-Month Quarterly Cycle',
    description: 'Warning: 4 absences • Suspension: 7 absences (Quarterly)',
    warningAbsenceThreshold: 4,
    suspensionAbsenceThreshold: 7,
    evaluationMonths: 3,
    badge: '3 Months'
  }
]

export const DEFAULT_POLICY_SETTINGS: SuspensionPolicySettings = {
  warningAbsenceThreshold: 2,
  suspensionAbsenceThreshold: 3,
  evaluationMonths: 1,
  evaluationMonthStr: '',
  includeSundays: true,
  includeWeekdays: false,
  includeMeetings: true,
  unsuspensionRequiresMeeting: true,
  unsuspensionRequiredMeetingMonths: 1,
  unsuspensionRequiredMeetingCount: 1,
  unsuspensionRequiresFormation: false,
  unsuspensionRequiredFormationCount: 1,
  autoPromptOnSchedulingSuspended: true,
  excludeSuspendedFromAutoAssign: true
}

const PRESETS_DOC = 'permissionPresets'
const PUBLIC_SCHEDULE_DOC = 'publicSchedule'

export interface PublicScheduleSettings {
  enabledMonth: number
  enabledYear: number
}

export const DEFAULT_PUBLIC_SCHEDULE_SETTINGS: PublicScheduleSettings = {
  enabledMonth: new Date().getMonth() + 1,
  enabledYear: new Date().getFullYear()
}


export const DEFAULT_PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: 'preset_attendance_taker',
    name: 'Attendance Taker',
    description: 'Take & save attendance only',
    icon: 'clipboard',
    role: 'user',
    allowedModules: ['dashboard', 'schedules', 'attendance'],
    canTakeAttendance: true,
    canFinalizeAttendance: false,
    canViewSchedules: true,
    canManageSchedules: false,
    canViewReports: false,
    canExportReports: false,
    canViewFinanceDashboard: false,
    canAddIncome: false,
    canEditIncome: false,
    canDeleteIncome: false,
    canCreateFundRequest: false,
    canApproveFundRequest: false,
    canRejectFundRequest: false,
    canReleaseFunds: false,
    canSubmitLiquidation: false,
    canReviewLiquidation: false,
    canViewFinanceReports: false,
    canExportFinanceReports: false,
    canManageFinanceCategories: false,
    canCloseFinancePeriod: false,
    canReopenFinancePeriod: false,
    canManageEvents: false,
    canViewProjects: false,
    canCreateProjects: false,
    canEditProjects: false,
    canDeleteProjects: false,
    canDeleteEvents: false,
    canAssignTasks: false,
    canManageAssignments: false,
    canUpdateOwnTasks: false,
    canUpdateAnyTask: false,
    canDeleteTasks: false,
    canCommentProjects: false,
    canUploadProjectFiles: false,
    canViewProjectReports: false,
    canArchiveProjects: false,
    canViewEventFinance: false,
    canAddEventIncome: false,
    canAddEventExpense: false,
    canEditEventFinance: false,
    canVoidEventFinance: false,
    canTransferEventFunds: false,
    canManageEventFinanceCategories: false,
    canViewEventForms: false,
    canCreateEventForms: false,
    canEditEventForms: false,
    canPublishEventForms: false,
    canViewEventFormResponses: false,
    canExportEventFormResponses: false,
    canArchiveEventForms: false,
    canViewEventContributions: false,
    canAddEventContributions: false,
    canEditEventContributions: false,
    canVoidEventContributions: false,
    canManageEventContributionPurposes: false,
    canExportEventContributions: false,
    canViewInventory: false,
    canManageInventory: false,
    canViewMembers: true,
    canManageMembers: false,
    canDeleteMembers: false,
    canReviewExcuses: false,
    canApproveExcuses: false,
    canDeleteExcuses: false
  },
  {
    id: 'preset_order_leader',
    name: 'Order Leader',
    description: 'Reports scoped to assigned order',
    icon: 'users',
    role: 'order_leader',
    allowedModules: ['dashboard', 'schedules', 'attendance', 'reports'],
    canTakeAttendance: true,
    canFinalizeAttendance: false,
    canViewSchedules: true,
    canManageSchedules: false,
    canViewReports: true,
    canExportReports: true,
    canViewFinanceDashboard: false,
    canAddIncome: false,
    canEditIncome: false,
    canDeleteIncome: false,
    canCreateFundRequest: false,
    canApproveFundRequest: false,
    canRejectFundRequest: false,
    canReleaseFunds: false,
    canSubmitLiquidation: false,
    canReviewLiquidation: false,
    canViewFinanceReports: false,
    canExportFinanceReports: false,
    canManageFinanceCategories: false,
    canCloseFinancePeriod: false,
    canReopenFinancePeriod: false,
    canManageEvents: false,
    canViewProjects: false,
    canCreateProjects: false,
    canEditProjects: false,
    canDeleteProjects: false,
    canDeleteEvents: false,
    canAssignTasks: false,
    canManageAssignments: false,
    canUpdateOwnTasks: false,
    canUpdateAnyTask: false,
    canDeleteTasks: false,
    canCommentProjects: false,
    canUploadProjectFiles: false,
    canViewProjectReports: false,
    canArchiveProjects: false,
    canViewEventFinance: false,
    canAddEventIncome: false,
    canAddEventExpense: false,
    canEditEventFinance: false,
    canVoidEventFinance: false,
    canTransferEventFunds: false,
    canManageEventFinanceCategories: false,
    canViewEventForms: false,
    canCreateEventForms: false,
    canEditEventForms: false,
    canPublishEventForms: false,
    canViewEventFormResponses: false,
    canExportEventFormResponses: false,
    canArchiveEventForms: false,
    canViewEventContributions: false,
    canAddEventContributions: false,
    canEditEventContributions: false,
    canVoidEventContributions: false,
    canManageEventContributionPurposes: false,
    canExportEventContributions: false,
    canViewInventory: false,
    canManageInventory: false,
    canViewMembers: true,
    canManageMembers: false,
    canDeleteMembers: false,
    canReviewExcuses: false,
    canApproveExcuses: false,
    canDeleteExcuses: false
  },
  {
    id: 'preset_admin',
    name: 'Full Admin',
    description: 'Full system control and configuration',
    icon: 'shield',
    role: 'admin',
    allowedModules: ['dashboard', 'schedules', 'attendance', 'reports', 'members', 'finance', 'events', 'inventory', 'excuses', 'users', 'settings', 'audit', 'changePassword'],
    canTakeAttendance: true,
    canFinalizeAttendance: true,
    canViewSchedules: true,
    canManageSchedules: true,
    canViewReports: true,
    canExportReports: true,
    canViewFinanceDashboard: true,
    canAddIncome: true,
    canEditIncome: true,
    canDeleteIncome: true,
    canCreateFundRequest: true,
    canApproveFundRequest: true,
    canRejectFundRequest: true,
    canReleaseFunds: true,
    canSubmitLiquidation: true,
    canReviewLiquidation: true,
    canViewFinanceReports: true,
    canExportFinanceReports: true,
    canManageFinanceCategories: true,
    canCloseFinancePeriod: true,
    canReopenFinancePeriod: true,
    canManageEvents: true,
    canViewProjects: true,
    canCreateProjects: true,
    canEditProjects: true,
    canDeleteProjects: true,
    canDeleteEvents: true,
    canAssignTasks: true,
    canManageAssignments: true,
    canUpdateOwnTasks: true,
    canUpdateAnyTask: true,
    canDeleteTasks: true,
    canCommentProjects: true,
    canUploadProjectFiles: true,
    canViewProjectReports: true,
    canArchiveProjects: true,
    canViewEventFinance: true,
    canAddEventIncome: true,
    canAddEventExpense: true,
    canEditEventFinance: true,
    canVoidEventFinance: true,
    canTransferEventFunds: true,
    canManageEventFinanceCategories: true,
    canViewEventForms: true,
    canCreateEventForms: true,
    canEditEventForms: true,
    canPublishEventForms: true,
    canViewEventFormResponses: true,
    canExportEventFormResponses: true,
    canArchiveEventForms: true,
    canViewEventContributions: true,
    canAddEventContributions: true,
    canEditEventContributions: true,
    canVoidEventContributions: true,
    canManageEventContributionPurposes: true,
    canExportEventContributions: true,
    canViewInventory: true,
    canManageInventory: true,
    canViewMembers: true,
    canManageMembers: true,
    canDeleteMembers: true,
    canReviewExcuses: true,
    canApproveExcuses: true,
    canDeleteExcuses: true
  }
]

const deduplicatePresets = (list: SignaturePreset[]): SignaturePreset[] => {
  const seenIds = new Set<string>()
  const seenNames = new Set<string>()
  const result: SignaturePreset[] = []

  for (const item of list) {
    if (!item || !item.name) continue
    const normName = item.name.trim().toLowerCase()
    if (seenIds.has(item.id) || seenNames.has(normName)) {
      continue
    }
    seenIds.add(item.id)
    seenNames.add(normName)
    result.push(item)
  }

  return result
}

export const settingsService = {
  /**
   * Fetches custom permission presets from Firestore.
   */
  async getPermissionPresets(): Promise<PermissionPreset[]> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PRESETS_DOC)
      const docSnap = await getDoc(docRef)
      if (docSnap.exists() && docSnap.data().presets) {
        const storedPresets = docSnap.data().presets as PermissionPreset[]
        const adminDefault = DEFAULT_PERMISSION_PRESETS.find(p => p.id === 'preset_admin') || DEFAULT_PERMISSION_PRESETS[2]
        return storedPresets.map(preset => {
          if (preset.role === 'admin' || preset.id === 'preset_admin') {
            return {
              ...adminDefault,
              ...preset,
              allowedModules: Array.from(new Set([...(preset.allowedModules || []), ...adminDefault.allowedModules])),
              ...Object.fromEntries(
                Object.entries(adminDefault).filter(([k]) => k.startsWith('can') && (adminDefault as any)[k] === true)
              )
            }
          }
          return preset
        })
      }
      return DEFAULT_PERMISSION_PRESETS
    } catch (err) {
      console.error('Failed to load permission presets:', err)
      return DEFAULT_PERMISSION_PRESETS
    }
  },

  /**
   * Saves updated permission presets to Firestore.
   */
  async savePermissionPresets(presets: PermissionPreset[], performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, PRESETS_DOC)
    await setDoc(docRef, {
      presets,
      updatedAt: serverTimestamp()
    }, { merge: true })

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated dynamic system permission presets (${presets.length} presets)`,
      performedBy,
      { presetsCount: presets.length }
    )
  },

  /**
   * Fetches the custom report template from Firestore.
   * If it doesn't exist, returns the default template.
   * Auto-migrates old templates that use {{scheduleDate}} without {{dayOfWeek}}
   * by prepending {{dayOfWeek}}, before each {{scheduleDate}} occurrence.
   */
  async getReportTemplate(): Promise<string> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, REPORT_TEMPLATE_DOC)
      const docSnap = await getDoc(docRef)
      
      if (docSnap.exists()) {
        const data = docSnap.data() as ReportSettings
        if (data.template !== undefined) {
          let template = data.template

          // Auto-migration: prepend {{dayOfWeek}}, before {{scheduleDate}} if not already present
          if (template.includes('{{scheduleDate}}') && !template.includes('{{dayOfWeek}}')) {
            template = template.replace(/\{\{scheduleDate\}\}/g, '{{dayOfWeek}}, {{scheduleDate}}')
            // Save the migrated template back to Firestore silently
            await setDoc(docRef, { template, updatedAt: serverTimestamp() }, { merge: true })
          }

          return template
        }
      }
      return DEFAULT_REPORT_TEMPLATE;
    } catch (err) {
      console.error('Failed to get report template settings:', err)
      return DEFAULT_REPORT_TEMPLATE;
    }
  },

  /**
   * Saves the custom report template to Firestore.
   */
  async saveReportTemplate(template: string, performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, REPORT_TEMPLATE_DOC)
    await setDoc(docRef, {
      template,
      updatedAt: serverTimestamp(),
    }, { merge: true })

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      'Updated Facebook community report template in settings',
      performedBy,
      { template }
    )
  },

  /**
   * Fetches the custom untaken schedule reminder template from Firestore.
   * If it doesn't exist, returns the default reminder template.
   */
  async getReminderTemplate(): Promise<string> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, REMINDER_TEMPLATE_DOC)
      const docSnap = await getDoc(docRef)
      
      if (docSnap.exists()) {
        const data = docSnap.data() as ReminderSettings
        if (data.template !== undefined && data.template.trim() !== '') {
          return data.template
        }
      }
      return DEFAULT_REMINDER_TEMPLATE
    } catch (err) {
      console.error('Failed to get reminder template settings:', err)
      return DEFAULT_REMINDER_TEMPLATE
    }
  },

  /**
   * Saves the custom untaken schedule reminder template to Firestore.
   */
  async saveReminderTemplate(template: string, performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, REMINDER_TEMPLATE_DOC)
    await setDoc(docRef, {
      template,
      updatedAt: serverTimestamp(),
    }, { merge: true })

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      'Updated pending attendance reminder template in settings',
      performedBy,
      { template }
    )
  },

  /**
   * Fetches the dynamic attendance & suspension policy settings from Firestore.
   */
  async getPolicySettings(): Promise<SuspensionPolicySettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, POLICY_DOC)
      const docSnap = await getDoc(docRef)

      if (docSnap.exists()) {
        const data = docSnap.data()
        return {
          warningAbsenceThreshold: data.warningAbsenceThreshold ?? DEFAULT_POLICY_SETTINGS.warningAbsenceThreshold,
          suspensionAbsenceThreshold: data.suspensionAbsenceThreshold ?? DEFAULT_POLICY_SETTINGS.suspensionAbsenceThreshold,
          evaluationMonths: data.evaluationMonths ?? DEFAULT_POLICY_SETTINGS.evaluationMonths,
          evaluationMonthStr: data.evaluationMonthStr ?? DEFAULT_POLICY_SETTINGS.evaluationMonthStr,
          includeSundays: data.includeSundays ?? DEFAULT_POLICY_SETTINGS.includeSundays,
          includeWeekdays: data.includeWeekdays ?? DEFAULT_POLICY_SETTINGS.includeWeekdays,
          includeMeetings: data.includeMeetings ?? DEFAULT_POLICY_SETTINGS.includeMeetings,
          unsuspensionRequiresMeeting: data.unsuspensionRequiresMeeting ?? DEFAULT_POLICY_SETTINGS.unsuspensionRequiresMeeting,
          unsuspensionRequiredMeetingMonths: data.unsuspensionRequiredMeetingMonths ?? DEFAULT_POLICY_SETTINGS.unsuspensionRequiredMeetingMonths,
          unsuspensionRequiredMeetingCount: data.unsuspensionRequiredMeetingCount ?? DEFAULT_POLICY_SETTINGS.unsuspensionRequiredMeetingCount,
          unsuspensionRequiresFormation: data.unsuspensionRequiresFormation ?? DEFAULT_POLICY_SETTINGS.unsuspensionRequiresFormation,
          unsuspensionRequiredFormationCount: data.unsuspensionRequiredFormationCount ?? DEFAULT_POLICY_SETTINGS.unsuspensionRequiredFormationCount,
          autoPromptOnSchedulingSuspended: data.autoPromptOnSchedulingSuspended ?? DEFAULT_POLICY_SETTINGS.autoPromptOnSchedulingSuspended,
          excludeSuspendedFromAutoAssign: data.excludeSuspendedFromAutoAssign ?? DEFAULT_POLICY_SETTINGS.excludeSuspendedFromAutoAssign
        }
      }
      return DEFAULT_POLICY_SETTINGS
    } catch (err) {
      console.error('Failed to get policy settings:', err)
      return DEFAULT_POLICY_SETTINGS
    }
  },

  /**
   * Saves the dynamic attendance & suspension policy settings to Firestore.
   */
  async savePolicySettings(settings: SuspensionPolicySettings, performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, POLICY_DOC)
    const payload = {
      warningAbsenceThreshold: Number(settings.warningAbsenceThreshold),
      suspensionAbsenceThreshold: Number(settings.suspensionAbsenceThreshold),
      evaluationMonths: Number(settings.evaluationMonths),
      evaluationMonthStr: settings.evaluationMonthStr || '',
      includeSundays: Boolean(settings.includeSundays),
      includeWeekdays: Boolean(settings.includeWeekdays),
      includeMeetings: Boolean(settings.includeMeetings),
      unsuspensionRequiresMeeting: Boolean(settings.unsuspensionRequiresMeeting ?? true),
      unsuspensionRequiredMeetingMonths: Number(settings.unsuspensionRequiredMeetingMonths ?? 1),
      unsuspensionRequiredMeetingCount: Number(settings.unsuspensionRequiredMeetingCount ?? 1),
      unsuspensionRequiresFormation: Boolean(settings.unsuspensionRequiresFormation ?? false),
      unsuspensionRequiredFormationCount: Number(settings.unsuspensionRequiredFormationCount ?? 1),
      autoPromptOnSchedulingSuspended: Boolean(settings.autoPromptOnSchedulingSuspended ?? true),
      excludeSuspendedFromAutoAssign: Boolean(settings.excludeSuspendedFromAutoAssign ?? true),
      updatedAt: serverTimestamp()
    }

    await setDoc(docRef, payload, { merge: true })

    const categories = [settings.includeSundays && 'Sun', settings.includeWeekdays && 'Weekday', settings.includeMeetings && 'Meeting'].filter(Boolean).join(', ')
    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated attendance suspension policy (Warning: ${settings.warningAbsenceThreshold}, Suspension: ${settings.suspensionAbsenceThreshold}, Duration: ${settings.evaluationMonths}m, Categories: ${categories})`,
      performedBy,
      payload
    )
  },

  /**
   * Fetches the public schedule configuration from Firestore.
   */
  async getPublicScheduleSettings(): Promise<PublicScheduleSettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PUBLIC_SCHEDULE_DOC)
      const docSnap = await getDoc(docRef)

      if (docSnap.exists()) {
        const data = docSnap.data()
        return {
          enabledMonth: data.enabledMonth ?? DEFAULT_PUBLIC_SCHEDULE_SETTINGS.enabledMonth,
          enabledYear: data.enabledYear ?? DEFAULT_PUBLIC_SCHEDULE_SETTINGS.enabledYear
        }
      }
      return DEFAULT_PUBLIC_SCHEDULE_SETTINGS
    } catch (err) {
      console.error('Failed to get public schedule settings:', err)
      return DEFAULT_PUBLIC_SCHEDULE_SETTINGS
    }
  },

  /**
   * Saves the public schedule configuration to Firestore.
   */
  async savePublicScheduleSettings(settings: PublicScheduleSettings, performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, PUBLIC_SCHEDULE_DOC)
    const payload = {
      enabledMonth: Number(settings.enabledMonth),
      enabledYear: Number(settings.enabledYear),
      updatedAt: serverTimestamp()
    }

    await setDoc(docRef, payload, { merge: true })

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated public schedule settings (Month: ${settings.enabledMonth}, Year: ${settings.enabledYear})`,
      performedBy,
      payload
    )
  },

  /**
   * Fetches the dynamic signature presets from Firestore (with localStorage fallback).
   */
  async getSignaturePresets(): Promise<SignaturePreset[]> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, SIGNATURE_PRESETS_DOC)
      const docSnap = await getDoc(docRef)

      let rawList: SignaturePreset[] = []

      if (docSnap.exists()) {
        const data = docSnap.data()
        if (data.presets && Array.isArray(data.presets) && data.presets.length > 0) {
          rawList = data.presets
        }
      }

      if (rawList.length === 0) {
        try {
          const stored = localStorage.getItem(LOCAL_STORAGE_PRESETS_KEY)
          if (stored) {
            const parsed = JSON.parse(stored)
            if (Array.isArray(parsed) && parsed.length > 0) {
              rawList = parsed
            }
          }
        } catch {}
      }

      // Combine defaults with custom presets cleanly without duplicates
      const combined = [...DEFAULT_SIGNATURE_PRESETS, ...rawList]
      const deduplicated = deduplicatePresets(combined)

      try {
        localStorage.setItem(LOCAL_STORAGE_PRESETS_KEY, JSON.stringify(deduplicated))
      } catch {}

      return deduplicated
    } catch (err) {
      console.error('Failed to get signature presets from Firestore:', err)
      return DEFAULT_SIGNATURE_PRESETS
    }
  },

  /**
   * Saves dynamic signature presets to Firestore and localStorage with strict deduplication.
   */
  async saveSignaturePresets(presets: SignaturePreset[], performedBy = 'System'): Promise<void> {
    const deduplicated = deduplicatePresets(presets)
    const docRef = doc(db, SETTINGS_COLLECTION, SIGNATURE_PRESETS_DOC)
    const payload = {
      presets: deduplicated,
      updatedAt: serverTimestamp()
    }

    await setDoc(docRef, payload, { merge: true })

    try {
      localStorage.setItem(LOCAL_STORAGE_PRESETS_KEY, JSON.stringify(deduplicated))
    } catch {}

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated dynamic signature presets (${deduplicated.length} presets configured)`,
      performedBy,
      payload
    )
  },

  /**
   * Retrieves qualification presets from Firestore with fallback to localStorage & defaults.
   */
  async getQualificationPresets(): Promise<QualificationPreset[]> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, QUALIFICATION_PRESETS_DOC)
      const docSnap = await getDoc(docRef)
      let customList: QualificationPreset[] = []

      if (docSnap.exists() && docSnap.data().presets) {
        customList = docSnap.data().presets as QualificationPreset[]
      } else {
        try {
          const cached = localStorage.getItem(LOCAL_STORAGE_QUALIFICATION_KEY)
          if (cached) {
            customList = JSON.parse(cached)
          }
        } catch {}
      }

      // Merge defaults with custom presets by unique ID
      const map = new Map<string, QualificationPreset>()
      DEFAULT_QUALIFICATION_PRESETS.forEach(p => map.set(p.id, p))
      customList.forEach(p => map.set(p.id, p))

      const result = Array.from(map.values())
      try {
        localStorage.setItem(LOCAL_STORAGE_QUALIFICATION_KEY, JSON.stringify(result))
      } catch {}

      return result
    } catch (err) {
      console.error('Failed to get qualification presets:', err)
      return DEFAULT_QUALIFICATION_PRESETS
    }
  },

  /**
   * Saves qualification presets to Firestore and localStorage.
   */
  async saveQualificationPresets(presets: QualificationPreset[], performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, QUALIFICATION_PRESETS_DOC)
    const payload = {
      presets,
      updatedAt: serverTimestamp()
    }

    await setDoc(docRef, payload, { merge: true })

    try {
      localStorage.setItem(LOCAL_STORAGE_QUALIFICATION_KEY, JSON.stringify(presets))
    } catch {}

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated qualification criteria presets (${presets.length} presets saved)`,
      performedBy,
      payload
    )
  },

  /**
   * Retrieves order rotation settings from Firestore with fallback to localStorage & defaults.
   */
  async getOrderRotationSettings(): Promise<OrderRotationSettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, ORDER_ROTATION_DOC)
      const docSnap = await getDoc(docRef)
      if (docSnap.exists()) {
        const data = docSnap.data() as Partial<OrderRotationSettings>
        return {
          enabled: data.enabled !== undefined ? data.enabled : DEFAULT_ORDER_ROTATION_SETTINGS.enabled,
          rotationSequence: data.rotationSequence && data.rotationSequence.length > 0
            ? data.rotationSequence
            : DEFAULT_ORDER_ROTATION_SETTINGS.rotationSequence,
          targetKeywords: data.targetKeywords && data.targetKeywords.length > 0
            ? data.targetKeywords
            : DEFAULT_ORDER_ROTATION_SETTINGS.targetKeywords,
          targetCategories: data.targetCategories && data.targetCategories.length > 0
            ? data.targetCategories
            : DEFAULT_ORDER_ROTATION_SETTINGS.targetCategories,
          includeSuspended: Boolean(data.includeSuspended)
        }
      }

      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_ORDER_ROTATION_KEY)
        if (cached) {
          const parsed = JSON.parse(cached)
          return {
            ...DEFAULT_ORDER_ROTATION_SETTINGS,
            ...parsed
          }
        }
      } catch {}

      return DEFAULT_ORDER_ROTATION_SETTINGS
    } catch (err) {
      console.error('Failed to get order rotation settings:', err)
      return DEFAULT_ORDER_ROTATION_SETTINGS
    }
  },

  /**
   * Saves order rotation settings to Firestore and localStorage.
   */
  async saveOrderRotationSettings(settings: OrderRotationSettings, performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, ORDER_ROTATION_DOC)
    const payload = {
      enabled: Boolean(settings.enabled),
      rotationSequence: settings.rotationSequence,
      targetKeywords: settings.targetKeywords,
      targetCategories: settings.targetCategories,
      includeSuspended: Boolean(settings.includeSuspended),
      updatedAt: serverTimestamp()
    }

    await setDoc(docRef, payload, { merge: true })

    try {
      localStorage.setItem(LOCAL_STORAGE_ORDER_ROTATION_KEY, JSON.stringify(payload))
    } catch {}

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated order group rotation settings (Sequence: ${settings.rotationSequence.join(' -> ')})`,
      performedBy,
      payload
    )
  },

  /**
   * Retrieves excuse policy settings from Firestore with fallback to localStorage & defaults.
   */
  async getExcusePolicySettings(): Promise<ExcusePolicySettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, EXCUSE_POLICY_DOC)
      const docSnap = await getDoc(docRef)
      if (docSnap.exists()) {
        const data = docSnap.data() as Partial<ExcusePolicySettings>
        const settings: ExcusePolicySettings = {
          allowPublicPastExcuses: data.allowPublicPastExcuses !== undefined ? Boolean(data.allowPublicPastExcuses) : DEFAULT_EXCUSE_POLICY_SETTINGS.allowPublicPastExcuses,
          publicPastWindowDays: typeof data.publicPastWindowDays === 'number' && data.publicPastWindowDays > 0 ? data.publicPastWindowDays : DEFAULT_EXCUSE_POLICY_SETTINGS.publicPastWindowDays,
          requireReason: data.requireReason !== undefined ? Boolean(data.requireReason) : DEFAULT_EXCUSE_POLICY_SETTINGS.requireReason,
          minimumReasonLength: typeof data.minimumReasonLength === 'number' ? data.minimumReasonLength : DEFAULT_EXCUSE_POLICY_SETTINGS.minimumReasonLength,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy
        }
        try {
          localStorage.setItem(LOCAL_STORAGE_EXCUSE_POLICY_KEY, JSON.stringify(settings))
        } catch {}
        return settings
      }

      try {
        const local = localStorage.getItem(LOCAL_STORAGE_EXCUSE_POLICY_KEY)
        if (local) {
          const parsed = JSON.parse(local)
          return {
            ...DEFAULT_EXCUSE_POLICY_SETTINGS,
            ...parsed
          }
        }
      } catch {}

      return { ...DEFAULT_EXCUSE_POLICY_SETTINGS }
    } catch (err) {
      console.error('Failed to get excuse policy settings:', err)
      try {
        const local = localStorage.getItem(LOCAL_STORAGE_EXCUSE_POLICY_KEY)
        if (local) {
          return {
            ...DEFAULT_EXCUSE_POLICY_SETTINGS,
            ...JSON.parse(local)
          }
        }
      } catch {}
      return { ...DEFAULT_EXCUSE_POLICY_SETTINGS }
    }
  },

  /**
   * Saves excuse policy settings to Firestore and localStorage with audit logging.
   */
  async saveExcusePolicySettings(settings: ExcusePolicySettings, performedBy = 'System'): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, EXCUSE_POLICY_DOC)
    const payload = {
      allowPublicPastExcuses: Boolean(settings.allowPublicPastExcuses),
      publicPastWindowDays: Math.max(1, Math.min(90, Number(settings.publicPastWindowDays) || 7)),
      requireReason: Boolean(settings.requireReason),
      minimumReasonLength: typeof settings.minimumReasonLength === 'number' && !isNaN(settings.minimumReasonLength)
        ? Math.max(0, settings.minimumReasonLength)
        : 5,
      updatedAt: serverTimestamp(),
      updatedBy: performedBy
    }

    await setDoc(docRef, payload, { merge: true })

    try {
      localStorage.setItem(LOCAL_STORAGE_EXCUSE_POLICY_KEY, JSON.stringify(payload))
    } catch {}

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated excuse policy (Public Past Excuses: ${payload.allowPublicPastExcuses ? 'Allowed' : 'Disabled'}, Window: ${payload.publicPastWindowDays} days)`,
      performedBy,
      payload
    )
  },

  /**
   * Fetches public Pax Tecum landing page settings (linked event form and visibility).
   */
  async getPaxTecumLandingSettings(): Promise<PaxTecumLandingSettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PAX_TECUM_LANDING_DOC)
      const snap = await getDoc(docRef)
      if (snap.exists()) {
        const data = snap.data() as Partial<PaxTecumLandingSettings>
        return {
          ...DEFAULT_PAX_TECUM_LANDING_SETTINGS,
          enabled: typeof data.enabled === 'boolean' ? data.enabled : true,
          linkedFormId: typeof data.linkedFormId === 'string' ? data.linkedFormId : '',
          linkedFormSlug: typeof data.linkedFormSlug === 'string' ? data.linkedFormSlug : '',
          linkedFormTitle: typeof data.linkedFormTitle === 'string' ? data.linkedFormTitle : '',
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy
        }
      }
      return { ...DEFAULT_PAX_TECUM_LANDING_SETTINGS }
    } catch (err) {
      console.error('Failed to fetch Pax Tecum landing settings:', err)
      return { ...DEFAULT_PAX_TECUM_LANDING_SETTINGS }
    }
  },

  /**
   * Saves Pax Tecum landing page settings (Admin/Coordinator only) with audit logging.
   */
  async savePaxTecumLandingSettings(
    settings: Pick<PaxTecumLandingSettings, 'enabled' | 'linkedFormId' | 'linkedFormSlug' | 'linkedFormTitle'>,
    performedBy = 'System'
  ): Promise<void> {
    const docRef = doc(db, SETTINGS_COLLECTION, PAX_TECUM_LANDING_DOC)
    const payload = {
      enabled: Boolean(settings.enabled),
      linkedFormId: (settings.linkedFormId || '').trim(),
      linkedFormSlug: (settings.linkedFormSlug || '').trim(),
      linkedFormTitle: (settings.linkedFormTitle || '').trim(),
      updatedAt: serverTimestamp(),
      updatedBy: performedBy
    }

    await setDoc(docRef, payload, { merge: true })

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated Pax Tecum landing page settings (Enabled: ${payload.enabled ? 'Yes' : 'No'}, Form: ${payload.linkedFormTitle || payload.linkedFormId || 'None'})`,
      performedBy,
      payload
    )
  },

  /**
   * Fetches global default PDF print style & spacing settings (with localStorage cache).
   */
  async getPdfPrintSettings(): Promise<PdfPrintSettings> {
    try {
      const docRef = doc(db, SETTINGS_COLLECTION, PDF_PRINT_STYLE_DOC)
      const snap = await getDoc(docRef)
      if (snap.exists()) {
        const normalized = normalizePdfPrintSettings(snap.data() as Partial<PdfPrintSettings>)
        setCachedGlobalPdfPrintSettings(normalized)
        return normalized
      }
      return getCachedGlobalPdfPrintSettings()
    } catch (err) {
      console.error('Failed to fetch PDF print style settings:', err)
      return getCachedGlobalPdfPrintSettings()
    }
  },

  /**
   * Saves global default PDF print style & spacing settings (Admin only) with audit logging.
   */
  async savePdfPrintSettings(
    settings: Partial<PdfPrintSettings>,
    performedBy = 'System'
  ): Promise<PdfPrintSettings> {
    const docRef = doc(db, SETTINGS_COLLECTION, PDF_PRINT_STYLE_DOC)
    const normalized = normalizePdfPrintSettings(settings)
    const payload = {
      fontFamily: normalized.fontFamily,
      textScale: normalized.textScale,
      contrastMode: normalized.contrastMode,
      paperSize: normalized.paperSize,
      sectionSpacing: normalized.sectionSpacing,
      signatureTopMargin: normalized.signatureTopMargin,
      updatedAt: serverTimestamp(),
      updatedBy: performedBy
    }

    await setDoc(docRef, payload, { merge: true })
    setCachedGlobalPdfPrintSettings({ ...normalized, updatedBy: performedBy })

    await auditService.logAction(
      'SETTINGS_UPDATE',
      'settings',
      `Updated global PDF Print Style (${normalized.fontFamily}, ${normalized.textScale}, ${normalized.contrastMode}, ${normalized.paperSize})`,
      performedBy,
      payload
    )

    return { ...normalized, updatedBy: performedBy }
  }
}



