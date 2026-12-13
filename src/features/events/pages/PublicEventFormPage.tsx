import { FormInput } from '@/components/FormInput'
import { ValidatedForm, FormTextarea } from '@/components/ValidatedForm'
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { eventFormService } from '@/services/eventFormService'
import { eventFormQuestionService } from '@/services/eventFormQuestionService'
import { eventFormResponseService } from '@/services/eventFormResponseService'
import { eventService } from '@/services/eventService'
import { memberService } from '@/services/memberService'
import { useAuth } from '@/features/authentication/AuthContext'
import type {
  EventForm,
  EventFormQuestion,
  EventFormResponse,
  CompanionEntry,
  AppointmentSlotAnswer,
  AppointmentDateConfig
} from '@/types/eventForm'
import type { Event } from '@/types/event'
import type { Member } from '@/types/member'
import { AlertModal } from '@/components/Dialog'
import { Loading } from '@/components/Loading'
import { FormattedText } from '@/components/FormattedText'
import { CustomSelect } from '@/components'
import {
  formatContactNumber,
  detectContactType,
  getRawContactDigits,
  isValidContactNumber
} from '@/utils/contactNumberHelper'
import {
  buildAppointmentSlotKey,
  buildSlotCountMapKey,
  extractLimitedSelections,
  SlotFullError
} from '@/utils/eventFormSlots'
import { PublicFormResponseLookup } from '../components/PublicFormResponseLookup'

interface LocalSubmissionRecord {
  trackingNumber: string
  submittedAt: string
  appointment?: AppointmentSlotAnswer
}

const getLocalSubmissionKey = (id: string) => `mats_form_submitted_${id}`

export const PublicEventFormPage: React.FC = () => {
  const { formId } = useParams<{ eventId: string; formId: string }>()
  const [searchParams] = useSearchParams()
  const preselectedQuestionIdParam = searchParams.get('q') || ''
  const preselectedDateParam = searchParams.get('date') || ''
  const preselectedSlotParam = searchParams.get('slot') || ''
  const fromPaxTecum = searchParams.get('from') === 'pax-tecum'
  const { profile, user } = useAuth()
  const queryClient = useQueryClient()

  const [form, setForm] = useState<EventForm | null>(null)
  const [linkedEvent, setLinkedEvent] = useState<Event | null>(null)
  const [questions, setQuestions] = useState<EventFormQuestion[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [formResponses, setFormResponses] = useState<EventFormResponse[]>([])
  const [slotCountsMap, setSlotCountsMap] = useState<Record<string, number>>({})
  const [refreshingSlots, setRefreshingSlots] = useState(false)
  const [slotRefreshCooldown, setSlotRefreshCooldown] = useState(0)
  const [localSubmission, setLocalSubmission] = useState<LocalSubmissionRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [openMemberPickerQuestionId, setOpenMemberPickerQuestionId] = useState<string | null>(null)
  const [memberSearchQuery, setMemberSearchQuery] = useState('')
  const [hideEvaluatedMembers, setHideEvaluatedMembers] = useState(true)
  const [hoverRatingMap, setHoverRatingMap] = useState<Record<string, number>>({})
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [pageLoadError, setPageLoadError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [submittedTrackingNumber, setSubmittedTrackingNumber] = useState<string | null>(null)
  const [existingTrackingNumber, setExistingTrackingNumber] = useState<string | null>(null)
  const [publicViewMode, setPublicViewMode] = useState<'form' | 'lookup'>('form')
  const [refreshingLookup, setRefreshingLookup] = useState(false)

  // Answers State: maps questionId -> value
  const [answers, setAnswers] = useState<Record<string, any>>({})
  const [otherTextAnswers, setOtherTextAnswers] = useState<Record<string, string>>({})
  const [selectedAppointmentDates, setSelectedAppointmentDates] = useState<Record<string, string>>({})

  // Cooldown timer for manual slot refresh button
  useEffect(() => {
    if (slotRefreshCooldown <= 0) return
    const timer = window.setTimeout(() => {
      setSlotRefreshCooldown(prev => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [slotRefreshCooldown])

  const lastAutoRefreshAtRef = useRef<number>(Date.now())

  const handleRefreshLookupResponses = useCallback(async () => {
    if (!form?.id || refreshingLookup) return
    setRefreshingLookup(true)
    try {
      const freshResponses = await eventFormResponseService.getResponsesByFormId(form.id)
      setFormResponses(freshResponses)
    } catch (err) {
      console.error('Failed to refresh public lookup responses:', err)
    } finally {
      setRefreshingLookup(false)
    }
  }, [form?.id, refreshingLookup])

  const handleRefreshSlots = useCallback(async () => {
    if (!form?.id || refreshingSlots || slotRefreshCooldown > 0) return
    setRefreshingSlots(true)
    try {
      const freshCounts = await eventFormResponseService.getSlotCountsByFormId(form.id)
      setSlotCountsMap(freshCounts)
      lastAutoRefreshAtRef.current = Date.now()
      setSlotRefreshCooldown(5)
    } catch (err) {
      console.error('Failed to refresh slot availability:', err)
    } finally {
      setRefreshingSlots(false)
    }
  }, [form?.id, refreshingSlots, slotRefreshCooldown])

  // Smart auto-refresh: silently refresh slot counts when user returns to this tab after >= 30s
  useEffect(() => {
    if (!form?.id || submittedTrackingNumber) return
    const hasCapacityLimits = questions.some(
      q =>
        (q.type === 'appointment_slots' && q.appointmentConfig && q.appointmentConfig.length > 0) ||
        (q.optionLimits && Object.keys(q.optionLimits).length > 0)
    )
    if (!hasCapacityLimits) return

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return
      const elapsedMs = Date.now() - lastAutoRefreshAtRef.current
      if (elapsedMs < 30_000) return
      lastAutoRefreshAtRef.current = Date.now()
      eventFormResponseService
        .getSlotCountsByFormId(form.id!)
        .then(freshCounts => setSlotCountsMap(freshCounts))
        .catch(() => {})
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [form?.id, questions, submittedTrackingNumber])

  // Helper to compute used and remaining open slots for an option/category
  const getOptionSlotInfo = (q: EventFormQuestion, opt: string) => {
    const maxLimit = q.optionLimits?.[opt]
    if (!maxLimit || maxLimit <= 0) {
      return { hasLimit: false, maxSlots: 0, usedSlots: 0, openSlots: 0, isFull: false }
    }

    const mapKey = buildSlotCountMapKey(q.id, 'option', opt)
    let usedSlots = slotCountsMap[mapKey] ?? 0

    // If editing an existing authenticated response that already holds this option, exclude self
    if (existingTrackingNumber) {
      const existingResp = formResponses.find(r => r.trackingNumber === existingTrackingNumber)
      const prevAns = existingResp?.answers?.[q.id]
      const heldPreviously = Array.isArray(prevAns) ? prevAns.includes(opt) : prevAns === opt
      if (heldPreviously) {
        usedSlots = Math.max(0, usedSlots - 1)
      }
    }

    const openSlots = Math.max(0, maxLimit - usedSlots)
    const isFull = openSlots <= 0

    return {
      hasLimit: true,
      maxSlots: maxLimit,
      usedSlots,
      openSlots,
      isFull
    }
  }

  // Helper to compute used and remaining open slots for an appointment slot
  const getAppointmentSlotInfo = (q: EventFormQuestion, dateStr: string, slotId: string) => {
    const dateConfig = q.appointmentConfig?.find(d => d.date === dateStr)
    const slot = dateConfig?.slots.find(s => s.id === slotId)
    const maxLimit = slot?.maxCapacity

    if (!maxLimit || maxLimit <= 0) {
      return { hasLimit: false, maxSlots: 0, usedSlots: 0, openSlots: 0, isFull: false }
    }

    const slotKey = buildAppointmentSlotKey(dateStr, slotId)
    const mapKey = buildSlotCountMapKey(q.id, 'appointment', slotKey)
    let usedSlots = slotCountsMap[mapKey] ?? 0

    // If editing an existing authenticated response that already holds this slot, exclude self
    if (existingTrackingNumber) {
      const existingResp = formResponses.find(r => r.trackingNumber === existingTrackingNumber)
      const prevAns = existingResp?.answers?.[q.id]
      if (prevAns && typeof prevAns === 'object' && !Array.isArray(prevAns)) {
        const apptAns = prevAns as AppointmentSlotAnswer
        if (apptAns.date === dateStr && apptAns.slotId === slotId) {
          usedSlots = Math.max(0, usedSlots - 1)
        }
      }
    }

    const openSlots = Math.max(0, maxLimit - usedSlots)
    const isFull = openSlots <= 0

    return {
      hasLimit: true,
      maxSlots: maxLimit,
      usedSlots,
      openSlots,
      isFull
    }
  }

  useEffect(() => {
    async function loadFormAndQuestions() {
      if (!formId) {
        setPageLoadError('Invalid form link.')
        setLoading(false)
        return
      }

      setLoading(true)
      try {
        const formData = await queryClient.fetchQuery({
          queryKey: ['public-event-form', formId],
          queryFn: () => eventFormService.getFormById(formId),
          staleTime: 1000 * 60
        })
        if (!formData || !formData.id) {
          setPageLoadError('Event form not found.')
          setLoading(false)
          return
        }

        setForm(formData)

        // Check local browser duplicate guard for single-response public forms
        let parsedLocalSubmission: LocalSubmissionRecord | null = null
        if (!formData.allowMultipleResponses) {
          try {
            const rawSaved = localStorage.getItem(getLocalSubmissionKey(formData.id))
            if (rawSaved) {
              parsedLocalSubmission = JSON.parse(rawSaved) as LocalSubmissionRecord
              setLocalSubmission(parsedLocalSubmission)
            } else {
              setLocalSubmission(null)
            }
          } catch {
            setLocalSubmission(null)
          }
        } else {
          setLocalSubmission(null)
        }

        // Load linked event details only when authenticated (events collection requires auth)
        if (formData.eventId && user) {
          try {
            const ev = await queryClient.fetchQuery({
              queryKey: ['event-details-public', formData.eventId],
              queryFn: () => eventService.getEventById(formData.eventId),
              staleTime: 1000 * 60 * 5
            })
            setLinkedEvent(ev)
          } catch (err) {
            console.error('Failed to load linked event for banner:', err)
          }
        }

        const canViewClosedLookup =
          formData.status === 'closed' && Boolean(formData.allowPublicResponseLookup)

        if (formData.status !== 'published' && !canViewClosedLookup) {
          setPageLoadError(formData.status === 'draft' ? 'draft' : 'closed')
          setLoading(false)
          return
        }

        if (canViewClosedLookup) {
          setPublicViewMode('lookup')
        }

        if (!formData.isPublic && !user) {
          setPageLoadError('auth_required')
          setLoading(false)
          return
        }

        const realFormId: string = formData.id
        const qs = await queryClient.fetchQuery({
          queryKey: ['event-form-questions', realFormId],
          queryFn: () => eventFormQuestionService.getQuestionsByFormId(realFormId),
          staleTime: 1000 * 60
        })
        setQuestions(qs)

        // Fetch lightweight per-slot counter documents only (zero PII, O(slots) reads instead of O(responses))
        const hasCapacityLimits = qs.some(
          q =>
            (q.type === 'appointment_slots' && q.appointmentConfig && q.appointmentConfig.length > 0) ||
            (q.optionLimits && Object.keys(q.optionLimits).length > 0)
        )
        if (hasCapacityLimits && formData.status === 'published') {
          try {
            const counts = await eventFormResponseService.getSlotCountsByFormId(realFormId)
            setSlotCountsMap(counts)
          } catch (err) {
            console.error('Failed to load slot counts:', err)
          }
        }

        // Fetch responses when public lookup is enabled OR when authenticated and needed for evaluation/single-response edit
        const needsPublicLookup = Boolean(formData.allowPublicResponseLookup)
        const needsAuthResponses =
          Boolean(user) &&
          (qs.some(q => q.type === 'member_selector') || !formData.allowMultipleResponses)
        if (needsPublicLookup || needsAuthResponses) {
          try {
            const existingResponses = await queryClient.fetchQuery({
              queryKey: ['public-form-submissions', realFormId],
              queryFn: () => eventFormResponseService.getResponsesByFormId(realFormId),
              staleTime: 1000 * 30
            })
            setFormResponses(existingResponses)

            // If an officer reset/deleted this device's previous response, auto-unlock local submission guard
            if (parsedLocalSubmission) {
              const stillExists = existingResponses.some(
                r => r.trackingNumber === parsedLocalSubmission!.trackingNumber
              )
              if (!stillExists) {
                try {
                  localStorage.removeItem(getLocalSubmissionKey(realFormId))
                } catch {}
                parsedLocalSubmission = null
                setLocalSubmission(null)
              }
            }

            // If user/device already submitted on a single-response form with public lookup enabled, default to Lookup tab
            if (needsPublicLookup && !formData.allowMultipleResponses) {
              const hasAuthPrev = Boolean(
                user?.uid && existingResponses.some(r => r.respondentMemberUid === user.uid)
              )
              if (hasAuthPrev || Boolean(parsedLocalSubmission)) {
                setPublicViewMode('lookup')
              }
            }
          } catch (err) {
            console.error('Failed to load form responses:', err)
          }
        }

        // Load active members list if form has a member selector OR public lookup is enabled (to show nicknames/ranks)
        if (qs.some(q => q.type === 'member_selector') || needsPublicLookup) {
          try {
            const allMembers = await queryClient.fetchQuery({
              queryKey: ['members', 'active-for-public-form'],
              queryFn: () => memberService.getMembers(),
              staleTime: 1000 * 60 * 10 // 10 minutes cache
            })
            const activeMembers = allMembers.filter(m => m.status === 'active')
            setMembers(activeMembers)
          } catch (err) {
            console.error('Failed to load members for selector:', err)
          }
        }
      } catch (err) {
        console.error('Error loading public form:', err)
        setPageLoadError('Failed to load form.')
      } finally {
        setLoading(false)
      }
    }

    loadFormAndQuestions()
  }, [formId, user, queryClient])

  // Do not automatically load previous tracking number on mount to ensure new entries are separate
  useEffect(() => {
    // Clean slate on initial page load
    setExistingTrackingNumber(null)
  }, [form?.id])

  // Pre-select appointment date, time slot (and parent street condition if applicable) when arriving from /pax-tecum
  useEffect(() => {
    if (!preselectedDateParam || !preselectedSlotParam || questions.length === 0) return

    const appointmentQs = questions.filter(
      q => q.type === 'appointment_slots' && q.appointmentConfig && q.appointmentConfig.length > 0
    )
    if (appointmentQs.length === 0) return

    const apptQ =
      (preselectedQuestionIdParam
        ? appointmentQs.find(q => q.id === preselectedQuestionIdParam)
        : undefined) ||
      appointmentQs.find(q =>
        q.appointmentConfig?.some(
          d => d.date === preselectedDateParam && d.slots.some(s => s.id === preselectedSlotParam)
        )
      )
    if (!apptQ || !apptQ.appointmentConfig) return

    const dateCfg = apptQ.appointmentConfig.find(d => d.date === preselectedDateParam)
    const slotCfg = dateCfg?.slots.find(s => s.id === preselectedSlotParam)
    if (!dateCfg || !slotCfg) return

    setSelectedAppointmentDates(prev => ({ ...prev, [apptQ.id]: dateCfg.date }))

    // Auto-select parent conditional question (e.g. Select Street / Area) so this appointment question becomes visible
    const parentCond = apptQ.visibilityCondition
    const parentUpdate: Record<string, any> =
      parentCond?.questionId && parentCond.operator === 'equals' && parentCond.value
        ? { [parentCond.questionId]: parentCond.value }
        : {}

    // Only pre-select the slot if it still has remaining capacity
    const maxCap = slotCfg.maxCapacity || 0
    let isSlotFull = false
    if (maxCap > 0) {
      const slotKey = buildAppointmentSlotKey(dateCfg.date, slotCfg.id)
      const booked = slotCountsMap[buildSlotCountMapKey(apptQ.id, 'appointment', slotKey)] ?? 0
      if (booked >= maxCap) isSlotFull = true
    }

    const preselectedAnswer: AppointmentSlotAnswer = {
      date: dateCfg.date,
      dateLabel: dateCfg.label,
      slotId: slotCfg.id,
      timeRange: `${slotCfg.startTime} - ${slotCfg.endTime}`,
      slotLabel: slotCfg.label
    }

    setAnswers(prev => {
      const next = { ...prev }
      let changed = false
      for (const [k, v] of Object.entries(parentUpdate)) {
        if (!next[k]) {
          next[k] = v
          changed = true
        }
      }
      if (!isSlotFull && !next[apptQ.id]) {
        next[apptQ.id] = preselectedAnswer
        changed = true
      }
      return changed ? next : prev
    })
  }, [preselectedQuestionIdParam, preselectedDateParam, preselectedSlotParam, questions, slotCountsMap])

  // Set of member IDs evaluated by the current officer (or submitted in this form)
  const evaluatedMemberIds = useMemo(() => {
    const ids = new Set<string>()
    const memberSelectorQs = questions.filter(q => q.type === 'member_selector')
    if (memberSelectorQs.length === 0) return ids

    const isOfficer = !!(user || profile)
    const myUid = user?.uid || profile?.uid || profile?.memberId || ''
    const myEmail = (user?.email || profile?.email || '').toLowerCase()
    const myName = (profile?.displayName || profile?.memberName || '').toLowerCase()

    formResponses.forEach(r => {
      // Check if this response was submitted by the current officer / user
      const isMyResponse = !isOfficer
        ? true
        : Boolean(
            (myUid && r.respondentMemberUid === myUid) ||
            (myEmail && r.respondentEmail && r.respondentEmail.toLowerCase() === myEmail) ||
            (myName && r.respondentMemberName && r.respondentMemberName.toLowerCase() === myName)
          )

      if (isMyResponse && r.answers) {
        // Collect member IDs from member_selector answers
        memberSelectorQs.forEach(mq => {
          const val = r.answers[mq.id]
          if (typeof val === 'string' && val.trim()) {
            ids.add(val.trim())
          }
        })

        // Also check if any answer value matches an active member ID directly
        members.forEach(m => {
          if (Object.values(r.answers).includes(m.id)) {
            ids.add(m.id)
          }
        })

        // For non-officer public registration, also count respondent themselves
        if (!isOfficer && r.respondentMemberUid) {
          ids.add(r.respondentMemberUid)
        }
      }
    })

    return ids
  }, [formResponses, questions, user, profile, members])

  if (loading) {
    return (
      <div
        className="min-h-screen bg-slate-50 flex items-center justify-center p-4"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)',
        }}
      >
        <Loading variant="spinner" label="Loading registration form..." />
      </div>
    )
  }

  const isClosedLookupMode = Boolean(form && form.status === 'closed' && form.allowPublicResponseLookup)

  if (!form || pageLoadError || (form.status !== 'published' && !isClosedLookupMode)) {
    const isTempClosed = form?.status === 'temporary_closed' || form?.status === 'draft' || pageLoadError === 'draft'
    const isAuthRequired = pageLoadError === 'auth_required'

    return (
      <div
        className="relative min-h-screen w-full bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden font-sans"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)',
        }}
      >
        {/* Sacred Ambient Mesh Glow Halos */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[350px] sm:w-[550px] h-[350px] sm:h-[550px] bg-gradient-to-tr from-indigo-600/25 via-blue-500/20 to-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />

        <div className="bg-white/95 backdrop-blur-2xl max-w-lg w-full rounded-3xl shadow-2xl p-8 sm:p-10 border border-white/80 ring-1 ring-slate-900/5 text-center relative z-10 animate-in fade-in zoom-in-95 duration-200">
          {/* Logo Header */}
          <div className="relative inline-block mx-auto mb-6">
            <div className="absolute inset-0 rounded-3xl bg-indigo-500/25 blur-md" />
            <div className="relative w-20 h-20 rounded-3xl overflow-hidden border border-indigo-100 shadow-md flex items-center justify-center bg-white p-1">
              <img src="/favicon/favicon.png" alt="Ministry Logo" className="w-full h-full object-cover rounded-2xl" />
            </div>
          </div>

          {/* Status Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider mb-4 border shadow-xs">
            {isTempClosed ? (
              <span className="bg-amber-50 text-amber-800 border-amber-200 flex items-center gap-1.5 px-3 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                Temporary Closed
              </span>
            ) : isAuthRequired ? (
              <span className="bg-indigo-50 text-indigo-800 border-indigo-200 flex items-center gap-1.5 px-3 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                Authentication Required
              </span>
            ) : (
              <span className="bg-rose-50 text-rose-800 border-rose-200 flex items-center gap-1.5 px-3 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Totally Closed / Link Unavailable
              </span>
            )}
          </div>

          {/* Title */}
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-3">
            {isTempClosed
              ? 'Event Form Temporarily Closed'
              : isAuthRequired
              ? 'Login Required to Access Form'
              : 'Event Form Closed'}
          </h2>

          {/* Description & Explanation */}
          <div className="bg-slate-50 border border-slate-200/80 p-5 rounded-2xl text-left space-y-2 mb-6">
            {form?.title && (
              <div className="text-xs font-black text-blue-600 mb-1 uppercase tracking-wide">
                {form.title}
              </div>
            )}
            <p className="text-xs font-medium text-slate-600 leading-relaxed">
              {isTempClosed ? (
                <>
                  This form is <strong>temporarily closed</strong> because it is currently in preparation and in the <strong>Draft stage</strong> by the administrator.
                  <br /><br />
                  Please wait until it is officially published.
                </>
              ) : isAuthRequired ? (
                <>
                  This form is exclusive to registered members. Please sign in to your account to access the form.
                </>
              ) : (
                <>
                  This form is <strong>permanently closed</strong> and no longer accepting responses. The registration period may have ended or been archived.
                </>
              )}
            </p>
          </div>

          {/* Actions / Info footer */}
          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 font-bold">
            <span>Ministry of Altar Servers</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl transition cursor-pointer"
            >
              Refresh Page
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Check if current public device already submitted on a single-response form
  const isDeviceLockedSingleResponse = Boolean(
    !user && localSubmission && form && !form.allowMultipleResponses && !submittedTrackingNumber
  )

  if (localSubmission && isDeviceLockedSingleResponse && !form?.allowPublicResponseLookup) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4 font-sans relative overflow-hidden">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="bg-white max-w-md w-full rounded-3xl shadow-xl p-8 sm:p-10 border border-slate-200/80 text-center relative z-10 animate-in fade-in zoom-in-95 duration-200 space-y-6">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center mx-auto shadow-xs border border-emerald-100">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">Already Registered</h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
              A response for <strong>{form.title}</strong> was already submitted from this device.
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 mt-1">
              <span>Reference:</span>
              <span className="font-mono text-indigo-700">{localSubmission.trackingNumber}</span>
            </div>
          </div>

          {localSubmission.appointment && localSubmission.appointment.date && (
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl text-left space-y-1 shadow-2xs">
              <div className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
                Booked Schedule
              </div>
              <div className="text-xs font-bold text-indigo-950">
                {localSubmission.appointment.date} {localSubmission.appointment.dateLabel ? `(${localSubmission.appointment.dateLabel})` : ''}
              </div>
              <div className="text-xs font-bold text-slate-700">
                {localSubmission.appointment.timeRange} {localSubmission.appointment.slotLabel ? `• ${localSubmission.appointment.slotLabel}` : ''}
              </div>
            </div>
          )}

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-500 font-medium">
            This form is limited to 1 response per participant. Please screenshot your reference number or contact the coordinator if you need changes.
          </div>
        </div>
      </div>
    )
  }

  // Check if current user already submitted on a single-response form
  const userPreviousResponse =
    user?.uid && form && !form.allowMultipleResponses
      ? formResponses.find(r => r.respondentMemberUid === user.uid)
      : null

  const isUserLockedSingleResponse = Boolean(
    userPreviousResponse && !existingTrackingNumber && !submittedTrackingNumber
  )

  if (userPreviousResponse && isUserLockedSingleResponse && !form?.allowPublicResponseLookup) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4 font-sans relative overflow-hidden">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="bg-white max-w-md w-full rounded-3xl shadow-xl p-8 sm:p-10 border border-slate-200/80 text-center relative z-10 animate-in fade-in zoom-in-95 duration-200 space-y-6">
          <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mx-auto shadow-xs border border-blue-100">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">You've Already Responded</h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
              You have already responded to this form (<strong>{form.title}</strong>). This form is limited to 1 response per participant.
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            {form.allowEditResponse ? (
              <button
                type="button"
                onClick={() => {
                  const prevAns = userPreviousResponse.answers || {}
                  setAnswers(prevAns)
                  const initOther: Record<string, string> = {}
                  Object.entries(prevAns).forEach(([qId, val]) => {
                    if (typeof val === 'string' && val.startsWith('Other: ')) {
                      initOther[qId] = val.replace(/^Other:\s*/, '')
                    } else if (Array.isArray(val)) {
                      const otherItem = val.find(v => typeof v === 'string' && v.startsWith('Other: '))
                      if (otherItem) {
                        initOther[qId] = otherItem.replace(/^Other:\s*/, '')
                      }
                    }
                  })
                  setOtherTextAnswers(initOther)
                  setExistingTrackingNumber(userPreviousResponse.trackingNumber)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-amber-500/20 flex items-center justify-center space-x-1.5"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                <span>Edit Your Response</span>
              </button>
            ) : (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-500 font-medium">
                Responses are final and cannot be modified. If any correction is required, please contact the administrator.
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Check question visibility based on condition
  const isQuestionVisible = (q: EventFormQuestion): boolean => {
    if (!q.visibilityCondition || !q.visibilityCondition.questionId) return true
    const { questionId, operator, value } = q.visibilityCondition
    const targetAnswer = answers[questionId]

    const hasAnswer =
      targetAnswer !== undefined &&
      targetAnswer !== null &&
      targetAnswer !== '' &&
      (!Array.isArray(targetAnswer) || targetAnswer.length > 0)

    if (operator === 'is_filled') return hasAnswer
    if (operator === 'is_empty') return !hasAnswer

    if (!hasAnswer) return false

    if (Array.isArray(targetAnswer)) {
      const hasMatch = targetAnswer.some(val =>
        operator === 'contains'
          ? String(val).toLowerCase().includes(String(value || '').trim().toLowerCase())
          : String(val).trim().toLowerCase() === String(value || '').trim().toLowerCase()
      )
      return operator === 'equals' || operator === 'contains' ? hasMatch : !hasMatch
    }

    const targetStr = String(targetAnswer).trim().toLowerCase()
    const expectedStr = String(value || '').trim().toLowerCase()

    if (operator === 'equals') return targetStr === expectedStr
    if (operator === 'not_equals') return targetStr !== expectedStr
    if (operator === 'contains') return targetStr.includes(expectedStr)

    return true
  }

  const handleInputChange = (questionId: string, val: any) => {
    // Clear validation error for this question when answered
    if (validationErrors[questionId]) {
      setValidationErrors(prev => {
        const updated = { ...prev }
        delete updated[questionId]
        return updated
      })
    }

    setAnswers(prev => {
      const nextAnswers = { ...prev, [questionId]: val }
      
      // Calculate updated visible questions with the new answer
      setTimeout(() => {
        const updatedVisible = questions.filter(q => {
          if (!q.visibilityCondition || !q.visibilityCondition.questionId) return true
          const { questionId: parentId, operator, value: condVal } = q.visibilityCondition
          const parentAns = nextAnswers[parentId]
          const hasAns = parentAns !== undefined && parentAns !== null && parentAns !== ''
          if (operator === 'is_filled') return hasAns
          if (operator === 'is_empty') return !hasAns
          if (!hasAns) return false

          const targetStr = String(parentAns).trim().toLowerCase()
          const expectedStr = String(condVal || '').trim().toLowerCase()
          if (operator === 'equals') return targetStr === expectedStr
          if (operator === 'not_equals') return targetStr !== expectedStr
          if (operator === 'contains') return targetStr.includes(expectedStr)
          return true
        })

        const currentIdx = updatedVisible.findIndex(q => q.id === questionId)
        if (currentIdx !== -1 && currentIdx < updatedVisible.length - 1) {
          const nextQ = updatedVisible[currentIdx + 1]
          const nextElem = document.getElementById(`q_card_${nextQ.id}`)
          if (nextElem) {
            nextElem.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }
      }, 100)

      return nextAnswers
    })
  }

  const handleCheckboxChange = (questionId: string, option: string, checked: boolean) => {
    if (validationErrors[questionId]) {
      setValidationErrors(prev => {
        const updated = { ...prev }
        delete updated[questionId]
        return updated
      })
    }

    const currentList: string[] = Array.isArray(answers[questionId]) ? answers[questionId] : []
    let updated: string[]
    if (checked) {
      updated = [...currentList, option]
    } else {
      updated = currentList.filter(o => o !== option)
    }
    setAnswers(prev => ({ ...prev, [questionId]: updated }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate required questions among visible questions
    const visibleQuestions = questions.filter(isQuestionVisible)
    const errorsMap: Record<string, string> = {}

    for (const q of visibleQuestions) {
      if (q.required) {
        const val = answers[q.id]
        if (
          val === undefined ||
          val === null ||
          val === '' ||
          (Array.isArray(val) && val.length === 0)
        ) {
          errorsMap[q.id] = 'This field is required. Please provide an answer.'
        }
      }

      if (q.type === 'rating' && q.required) {
        const val = answers[q.id]
        if (val === undefined || val === null || val === '' || val === 0) {
          errorsMap[q.id] = 'Please select a rating.'
        }
      }

      // Validate option slot limits
      if (q.optionLimits && Object.keys(q.optionLimits).length > 0) {
        const val = answers[q.id]
        if (val) {
          const selectedOpts = Array.isArray(val) ? val : [val]
          for (const selOpt of selectedOpts) {
            if (typeof selOpt === 'string') {
              const slotInfo = getOptionSlotInfo(q, selOpt)
              if (slotInfo.isFull) {
                errorsMap[q.id] = `The category / option "${selOpt}" is already full (${slotInfo.maxSlots} max slots reached). Please select another option.`
              }
            }
          }
        }
      }

      // Validate appointment slot limits
      if (q.type === 'appointment_slots') {
        const val = answers[q.id]
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const appointmentAns = val as AppointmentSlotAnswer
          if (appointmentAns.date && appointmentAns.slotId) {
            const slotInfo = getAppointmentSlotInfo(q, appointmentAns.date, appointmentAns.slotId)
            if (slotInfo.isFull) {
              errorsMap[q.id] = `The selected appointment time slot (${appointmentAns.timeRange}) is already full. Please select another available time slot.`
            }
          }
        }
      }

      // Validate contact number format
      if (q.type === 'contact_number') {
        const val = answers[q.id]
        if (val && !isValidContactNumber(val, q.required)) {
          const raw = getRawContactDigits(val)
          if (raw.startsWith('09') && raw.length !== 11) {
            errorsMap[q.id] = 'Please provide a complete 11-digit mobile number (e.g. 0917-123-4567).'
          } else {
            errorsMap[q.id] = 'Please provide a valid contact number (7-11 digits).'
          }
        }
      }
    }

    if (Object.keys(errorsMap).length > 0) {
      setValidationErrors(errorsMap)

      // Auto-scroll to the first missing required question
      const firstMissingQ = visibleQuestions.find(q => errorsMap[q.id])
      if (firstMissingQ) {
        setTimeout(() => {
          const firstElem = document.getElementById(`q_card_${firstMissingQ.id}`)
          if (firstElem) {
            firstElem.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }, 50)
      }
      return
    }

    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    try {
      // Determine respondent info (preserves authenticated officer identity)
      let respMemberUid = user?.uid || profile?.uid || profile?.memberId || ''
      let respMemberName = profile?.displayName || profile?.memberName || profile?.email || ''
      let respEmail = profile?.email || user?.email || ''

      // If respondent identity is not established via auth session, fallback to member_selector if present
      const memberSelQ = questions.find(q => q.type === 'member_selector')
      if (memberSelQ && answers[memberSelQ.id]) {
        if (!respMemberUid) {
          respMemberUid = String(answers[memberSelQ.id])
        }
        if (!respMemberName) {
          const selectedMem = members.find(m => m.id === answers[memberSelQ.id])
          if (selectedMem) {
            respMemberName = `${selectedMem.lastName}, ${selectedMem.firstName}`
          }
        }
      }

      // Exclude answers from conditionally hidden questions so switching streets never reserves a hidden slot
      const visibleQuestionIds = new Set(visibleQuestions.map(q => q.id))
      const visibleAnswers: Record<string, any> = {}
      for (const [qId, val] of Object.entries(answers)) {
        if (visibleQuestionIds.has(qId)) {
          visibleAnswers[qId] = val
        }
      }

      const trackingNumber = await eventFormResponseService.submitResponse(
        form,
        visibleAnswers,
        {
          memberUid: respMemberUid,
          memberName: respMemberName,
          email: respEmail
        },
        existingTrackingNumber || undefined,
        visibleQuestions
      )

      // Optimistically increment local slot counts so UI reflects the booking immediately
      if (form.id) {
        const bookedTargets = extractLimitedSelections(form.id, visibleQuestions, visibleAnswers)
        if (bookedTargets.length > 0 && !existingTrackingNumber) {
          setSlotCountsMap(prev => {
            const next = { ...prev }
            bookedTargets.forEach(t => {
              next[t.mapKey] = (next[t.mapKey] ?? 0) + 1
            })
            return next
          })
        }

        // Persist local browser duplicate guard for single-response public forms
        if (!form.allowMultipleResponses) {
          const appointmentQ = visibleQuestions.find(
            q =>
              q.type === 'appointment_slots' &&
              Boolean((visibleAnswers[q.id] as AppointmentSlotAnswer | undefined)?.date)
          )
          const appointmentAns = appointmentQ
            ? (visibleAnswers[appointmentQ.id] as AppointmentSlotAnswer | undefined)
            : undefined
          const savedRecord: LocalSubmissionRecord = {
            trackingNumber,
            submittedAt: new Date().toISOString(),
            appointment: appointmentAns
          }
          try {
            localStorage.setItem(getLocalSubmissionKey(form.id), JSON.stringify(savedRecord))
            setLocalSubmission(savedRecord)
          } catch {}
        }
      }

      // Immediately append new response record to local state so evaluated member disappears instantly
      const newResponseRecord: EventFormResponse = {
        id: trackingNumber,
        formId: form.id || formId || '',
        eventId: form.eventId || '',
        trackingNumber,
        respondentMemberUid: respMemberUid,
        respondentMemberName: respMemberName,
        respondentEmail: respEmail,
        answers: { ...visibleAnswers },
        status: 'submitted',
        submittedAt: new Date().toISOString()
      }
      setFormResponses(prev => [...prev.filter(r => r.trackingNumber !== trackingNumber), newResponseRecord])

      if (form.allowPublicResponseLookup && form.id) {
        eventFormResponseService
          .getResponsesByFormId(form.id)
          .then(freshResponses => setFormResponses(freshResponses))
          .catch(() => {})
      }

      setSubmittedTrackingNumber(trackingNumber)
    } catch (err) {
      console.error('Failed to submit form response:', err)
      if (err instanceof SlotFullError) {
        // Keep all typed answers (Name, Address, Contact Number) intact; clear only the filled slot & refresh counts
        setAnswers(prev => {
          const next = { ...prev }
          delete next[err.questionId]
          return next
        })
        setValidationErrors(prev => ({
          ...prev,
          [err.questionId]: `${err.message} Your other details have been kept.`
        }))
        setSubmitError(`${err.message} Your other details have been kept—please choose another available slot.`)

        if (form.id) {
          eventFormResponseService
            .getSlotCountsByFormId(form.id)
            .then(freshCounts => setSlotCountsMap(freshCounts))
            .catch(console.error)
        }

        setTimeout(() => {
          const slotElem = document.getElementById(`q_card_${err.questionId}`)
          if (slotElem) {
            slotElem.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }, 80)
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Failed to submit form response.')
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  // Submission Confirmation Screen
  if (submittedTrackingNumber) {
    return (
      <div
        className="relative min-h-screen w-full bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden font-sans"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)',
        }}
      >
        {/* Sacred Ambient Mesh Glow Halos */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[350px] sm:w-[550px] h-[350px] sm:h-[550px] bg-gradient-to-tr from-indigo-600/25 via-blue-500/20 to-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 bg-white/95 backdrop-blur-2xl max-w-md w-full rounded-3xl shadow-2xl p-8 border border-white/80 ring-1 ring-slate-900/5 text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
          {/* Sleek Modern Success Checkmark */}
          <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-2xs border border-emerald-100">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 leading-tight">Response Submitted!</h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
              {form.confirmationMessage || 'Thank you for submitting your registration response.'}
            </p>
          </div>

          {/* Booked Appointment Summary Badge */}
          {(() => {
            const appointmentQ = questions.find(
              q =>
                isQuestionVisible(q) &&
                q.type === 'appointment_slots' &&
                Boolean((answers[q.id] as AppointmentSlotAnswer | undefined)?.date)
            )
            const appointmentAns = appointmentQ ? (answers[appointmentQ.id] as AppointmentSlotAnswer | undefined) : undefined
            if (!appointmentAns || !appointmentAns.date) return null

            return (
              <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl text-left space-y-1.5 shadow-2xs">
                <div className="flex items-center gap-1.5 text-xs font-black text-indigo-900">
                  <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 11v3l2 2" />
                  </svg>
                  <span>Booked Appointment Schedule</span>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-indigo-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>{appointmentAns.date} {appointmentAns.dateLabel ? `(${appointmentAns.dateLabel})` : ''}</span>
                  </div>
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-indigo-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{appointmentAns.timeRange} {appointmentAns.slotLabel ? `• ${appointmentAns.slotLabel}` : ''}</span>
                  </div>
                </div>
              </div>
            )
          })()}

          <div className="pt-2 flex flex-col gap-2.5">
            {/* Quick button to jump straight to Public Response Lookup (e.g., View Wishlist) */}
            {form.allowPublicResponseLookup && (
              <button
                type="button"
                onClick={() => {
                  setSubmittedTrackingNumber(null)
                  setPublicViewMode('lookup')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-indigo-500/20 flex items-center justify-center space-x-1.5"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
                </svg>
                <span>{form.publicLookupButtonLabel?.trim() || 'View Wishlist'}</span>
              </button>
            )}

            {/* Show Edit Button ONLY if allowEditResponse is ON */}
            {form.allowEditResponse && (
              <button
                type="button"
                onClick={() => {
                  setExistingTrackingNumber(submittedTrackingNumber)
                  setSubmittedTrackingNumber(null)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-amber-500/20 flex items-center justify-center space-x-1.5"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                <span>Edit Your Response</span>
              </button>
            )}

            {/* Submit Another Response Button (ONLY if allowMultipleResponses is ON!) */}
            {form.allowMultipleResponses ? (
              <button
                type="button"
                onClick={async () => {
                  setAnswers({})
                  setSubmittedTrackingNumber(null)
                  setExistingTrackingNumber(null)
                  setValidationErrors({})
                  setOpenMemberPickerQuestionId(null)
                  setMemberSearchQuery('')
                  setHoverRatingMap({})

                  // Re-fetch lightweight slot counts (and authenticated responses only when needed)
                  if (form?.id) {
                    try {
                      const freshCounts = await eventFormResponseService.getSlotCountsByFormId(form.id)
                      setSlotCountsMap(freshCounts)

                      if (user && questions.some(q => q.type === 'member_selector')) {
                        const rs = await eventFormResponseService.getResponsesByFormId(form.id)
                        setFormResponses(rs)
                      }
                    } catch (err) {
                      console.error('Failed to reload slot availability after submission:', err)
                    }
                  }
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-blue-500/20 flex items-center justify-center space-x-1.5"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>Submit Another Response</span>
              </button>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                <span className="text-[11px] font-medium text-slate-500">
                  This form is limited to 1 response per respondent.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const visibleQuestions = questions.filter(isQuestionVisible)

  const checkQuestionFilled = (q: EventFormQuestion): boolean => {
    if (q.type === 'section_header') return true
    const val = answers[q.id]
    if (q.type === 'companion_repeater' && Array.isArray(val) && val.length > 0) {
      const allNamed = val.every((c: any) => c && typeof c.name === 'string' && c.name.trim().length > 0)
      if (!allNamed) return false
    }
    if (q.type === 'contact_number') {
      if (!q.required && (!val || val === '')) return true
      return isValidContactNumber(val, q.required)
    }
    if (q.type === 'rating') {
      if (!q.required && (val === undefined || val === null || val === '')) return true
      return typeof val === 'number' && val > 0
    }
    if (!q.required) return true
    if (val === undefined || val === null || val === '') return false
    if (val === '__other__') return false // User chose Other but didn't specify text
    if (typeof val === 'string' && val.startsWith('Other:') && !val.replace(/^Other:\s*/, '').trim()) return false
    if (Array.isArray(val)) {
      if (val.length === 0) return false
      // Filter out empty '__other__' items
      const validItems = val.filter(v => v !== '__other__' && !(typeof v === 'string' && v.startsWith('Other:') && !v.replace(/^Other:\s*/, '').trim()))
      if (validItems.length === 0) return false
    }
    return true
  }

  const missingRequiredQuestions = visibleQuestions.filter(q => !checkQuestionFilled(q))
  const isFormComplete = missingRequiredQuestions.length === 0

  const purposeLabels: Record<string, { label: string; bg: string }> = {
    registration: { label: 'Event Registration / RSVP', bg: 'bg-blue-100 text-blue-800 border-blue-200' },
    survey: { label: 'Survey & Feedback', bg: 'bg-purple-100 text-purple-800 border-purple-200' },
    consent: { label: 'Consent / Permission Slip', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    order: { label: 'Order / Merchandise Form', bg: 'bg-amber-100 text-amber-800 border-amber-200' },
    general: { label: 'General Information Form', bg: 'bg-slate-100 text-slate-700 border-slate-200' }
  }

  return (
    <div
      className="relative min-h-screen w-full bg-slate-950 flex flex-col items-center justify-center py-6 px-3 sm:py-10 sm:px-4 overflow-x-hidden font-sans"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.5rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)',
      }}
    >
      {/* Sacred Ambient Mesh Glow Halos */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[350px] sm:w-[650px] h-[350px] sm:h-[650px] bg-gradient-to-tr from-indigo-600/25 via-blue-500/20 to-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />
      <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-2xl w-full space-y-4 sm:space-y-6 my-4">
        {fromPaxTecum && (
          <div>
            <Link
              to="/pax-tecum"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2 text-xs font-bold text-slate-100 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              <span>Back to Pax Tecum</span>
            </Link>
          </div>
        )}
        
        {/* Form Header Card */}
        <div className="bg-white/95 backdrop-blur-2xl rounded-2xl sm:rounded-3xl shadow-2xl p-5 sm:p-8 border border-white/80 ring-1 ring-slate-900/5 relative overflow-hidden space-y-4">
          <div className="h-2.5 sm:h-3 bg-blue-600 absolute top-0 left-0 right-0" />
          
          <div className="flex items-start justify-between gap-3 pt-1">
            <div className="flex items-center space-x-3">
              <img src="/favicon/favicon.png" alt="MATS" className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl border border-slate-200 shadow-xs" />
              <div>
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">MATS Online Forms</span>
                <h1 className="text-lg sm:text-2xl font-black text-slate-900 leading-tight">{form.title}</h1>
              </div>
            </div>

            {/* Purpose Category Tag Badge */}
            {form.purposeTag && (
              <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-bold border shrink-0 ${purposeLabels[form.purposeTag]?.bg || 'bg-blue-100 text-blue-800 border-blue-200'}`}>
                {purposeLabels[form.purposeTag]?.label || form.purposeTag}
              </span>
            )}
          </div>

          {/* Linked Event Schedule & Venue Banner */}
          {form.showEventBanner !== false && linkedEvent && (linkedEvent.startDate || linkedEvent.startTime || linkedEvent.location) && (
            <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-2xl text-xs text-blue-950">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-blue-900/80">
                {(linkedEvent.startDate || linkedEvent.startTime) && (
                  <div className="flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-blue-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span className="font-semibold text-blue-950">Schedule:</span>
                    <span>{linkedEvent.startDate} {linkedEvent.startTime && `• ${linkedEvent.startTime}`}</span>
                  </div>
                )}
                {linkedEvent.location && (
                  <div className="flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 text-blue-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <span className="font-semibold text-blue-950">Location:</span>
                    <span className="line-clamp-1">{linkedEvent.location}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Form Purpose & Objective Description */}
          {form.description && (
            <div className="text-xs sm:text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
              <FormattedText text={form.description} />
            </div>
          )}

          {/* Guidelines & Important Reminders Box */}
          {form.guidelines && (
            <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <svg className="w-4 h-4 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>Important Guidelines & Reminders</span>
              </div>
              <div className="text-xs text-amber-950">
                <FormattedText text={form.guidelines} />
              </div>
            </div>
          )}

          {/* Dynamic Contacts & Inquiry Information */}
          {((form.contacts && form.contacts.length > 0) || form.contactPerson || form.contactInfo) && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" />
                </svg>
                <span>For Inquiries & Questions:</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(form.contacts && form.contacts.length > 0
                  ? form.contacts
                  : [
                      ...(form.contactPerson ? [{ id: '1', type: 'coordinator' as const, label: 'Coordinator', value: form.contactPerson }] : []),
                      ...(form.contactInfo ? [{ id: '2', type: 'phone' as const, label: 'Contact', value: form.contactInfo }] : [])
                    ]
                ).map((c, idx) => {
                  const isPhone = c.type === 'phone' || /^[0-9\+\-\s\(\)]+$/.test(c.value)
                  const isEmail = c.type === 'email' || c.value.includes('@')
                  const isUrl = c.type === 'messenger' || c.value.startsWith('http') || c.value.startsWith('m.me') || c.value.startsWith('fb.com')

                  return (
                    <div key={c.id || idx} className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-100 rounded-xl">
                      <div className="flex items-center space-x-2 overflow-hidden">
                        {c.type === 'coordinator' && (
                          <svg className="w-4 h-4 text-blue-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                        )}
                        {c.type === 'phone' && (
                          <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                          </svg>
                        )}
                        {c.type === 'email' && (
                          <svg className="w-4 h-4 text-purple-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                        )}
                        {c.type === 'messenger' && (
                          <svg className="w-4 h-4 text-sky-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                          </svg>
                        )}
                        {c.type === 'custom' && (
                          <svg className="w-4 h-4 text-slate-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        )}
                        <span className="text-[11px] font-semibold text-slate-500 truncate">{c.label}:</span>
                      </div>

                      <div className="font-bold text-slate-900 ml-2 truncate">
                        {isPhone ? (
                          <a href={`tel:${c.value.replace(/[^0-9\+]/g, '')}`} className="text-blue-600 hover:underline">
                            {c.value}
                          </a>
                        ) : isEmail ? (
                          <a href={`mailto:${c.value}`} className="text-blue-600 hover:underline">
                            {c.value}
                          </a>
                        ) : isUrl ? (
                          <a href={c.value.startsWith('http') ? c.value : `https://${c.value}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                            {c.value}
                          </a>
                        ) : (
                          <span>{c.value}</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Public Response Lookup Mode Switcher (e.g., Monito-Monita View Wishlist) */}
        {form.allowPublicResponseLookup && (
          <div className="bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl p-2 shadow-lg border border-slate-200/80 flex flex-col gap-2">
            {form.status === 'published' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPublicViewMode('form')}
                  className={`py-2.5 px-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-black transition cursor-pointer flex items-center justify-center gap-2 ${
                    publicViewMode === 'form'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  <span>Fill Out Form</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPublicViewMode('lookup')
                    handleRefreshLookupResponses()
                  }}
                  className={`py-2.5 px-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-black transition cursor-pointer flex items-center justify-center gap-2 ${
                    publicViewMode === 'lookup'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
                  </svg>
                  <span className="truncate">{form.publicLookupButtonLabel?.trim() || 'View Wishlist'}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      publicViewMode === 'lookup'
                        ? 'bg-white/20 text-white'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {formResponses.length}
                  </span>
                </button>
              </div>
            ) : (
              <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-amber-900 font-semibold">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <span>
                  Submissions are closed, but{' '}
                  <strong className="font-black">
                    {form.publicLookupButtonLabel?.trim() || 'View Wishlist'}
                  </strong>{' '}
                  remains available below.
                </span>
              </div>
            )}
          </div>
        )}

        {form.allowPublicResponseLookup && (publicViewMode === 'lookup' || form.status !== 'published') ? (
          <PublicFormResponseLookup
            questions={questions}
            responses={formResponses}
            members={members}
            titleLabel={form.publicLookupButtonLabel?.trim() || 'View Wishlist'}
            loading={refreshingLookup}
            onRefresh={handleRefreshLookupResponses}
          />
        ) : form.allowPublicResponseLookup && (isDeviceLockedSingleResponse || isUserLockedSingleResponse) ? (
          <div className="bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200/80 text-center space-y-5">
            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto border border-emerald-100">
              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-slate-900">Response Already Submitted</h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                This form is limited to 1 response per participant and cannot be edited directly. If you need to update your entry, please ask an officer to reset your response.
              </p>
              {localSubmission?.trackingNumber && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 mt-1">
                  <span>Reference:</span>
                  <span className="font-mono text-indigo-700">{localSubmission.trackingNumber}</span>
                </div>
              )}
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              {userPreviousResponse && form.allowEditResponse && (
                <button
                  type="button"
                  onClick={() => {
                    const prevAns = userPreviousResponse.answers || {}
                    setAnswers(prevAns)
                    setExistingTrackingNumber(userPreviousResponse.trackingNumber)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm"
                >
                  Edit Your Response
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPublicViewMode('lookup')
                  handleRefreshLookupResponses()
                }}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-md shadow-indigo-500/20 flex items-center gap-1.5"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
                </svg>
                <span>Open {form.publicLookupButtonLabel?.trim() || 'View Wishlist'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* Active Edit Mode Banner */}
        {existingTrackingNumber && (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start sm:items-center space-x-3">
              <div className="p-2 bg-amber-100 text-amber-800 rounded-xl shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </div>
              <div>
                <span className="text-xs font-black text-amber-950 block">Currently Editing Previous Submission</span>
                <span className="text-[11px] font-semibold text-amber-800">
                  Saving will update your previously submitted response.
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setExistingTrackingNumber(null)
                setAnswers({})
                setValidationErrors({})
              }}
              className="px-3.5 py-2 bg-white hover:bg-amber-100 text-amber-900 text-xs font-bold rounded-xl border border-amber-300 transition cursor-pointer shadow-2xs self-end sm:self-auto shrink-0"
            >
              Cancel Edit / Start Fresh
            </button>
          </div>
        )}

        {/* Authenticated Officer / Respondent Identity Banner */}
        {(profile?.displayName || profile?.memberName || user?.email) && (
          <div className="bg-indigo-50/80 border border-indigo-200/90 rounded-2xl p-3 sm:p-3.5 shadow-2xs flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                {(profile?.displayName || profile?.memberName || user?.email || 'O').charAt(0).toUpperCase()}
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 block">
                  Logged in Evaluator / Officer
                </span>
                <span className="font-bold text-slate-800">
                  {profile?.displayName || profile?.memberName || user?.email}
                </span>
                {profile?.role && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 font-extrabold text-[10px] uppercase">
                    {profile.role}
                  </span>
                )}
              </div>
            </div>
            <span className="text-[10px] text-indigo-600 font-semibold hidden sm:inline">
              ✓ Identity recorded automatically
            </span>
          </div>
        )}

        {/* Public Form Form Element */}
        <ValidatedForm onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
          {/* Dynamic Questions Rendering */}
          {visibleQuestions.map((q, idx) => {
            const hasError = !!validationErrors[q.id]
            const isSectionHeader = q.type === 'section_header'

            if (isSectionHeader) {
              return (
                <div
                  key={q.id}
                  id={`q_card_${q.id}`}
                  className="bg-indigo-50/70 border border-indigo-200 rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-sm space-y-1 relative overflow-hidden"
                >
                  <div className="h-1.5 bg-indigo-600 absolute top-0 left-0 right-0" />
                  <div className="text-base sm:text-lg font-black text-indigo-950 flex items-center gap-2">
                    <svg className="w-5 h-5 text-indigo-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                    <FormattedText text={q.question} as="span" />
                  </div>
                  {q.description && (
                    <div className="text-xs sm:text-sm text-indigo-900/80 leading-relaxed pt-1">
                      <FormattedText text={q.description} />
                    </div>
                  )}
                </div>
              )
            }

            return (
              <div
                key={q.id}
                id={`q_card_${q.id}`}
                className={`rounded-2xl sm:rounded-3xl p-5 sm:p-6 border space-y-3 transition-all scroll-mt-12 ${
                  hasError
                    ? 'bg-red-50/50 border-red-400 shadow-md ring-2 ring-red-400/20'
                    : 'bg-white border-slate-200 shadow-md sm:shadow-lg'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <label className="text-sm font-bold text-slate-900 inline-flex flex-wrap items-baseline gap-1">
                      <span className="shrink-0">{idx + 1}.</span>
                      <FormattedText text={q.question} as="span" />
                      {q.required && <span className="text-red-500 ml-1 shrink-0">*</span>}
                    </label>
                    {hasError && (
                      <span className="block text-[11px] font-bold text-red-600 animate-pulse">
                        {validationErrors[q.id]}
                      </span>
                    )}
                  </div>
                </div>

                {q.description && (
                  <div className="text-xs text-slate-500">
                    <FormattedText text={q.description} />
                  </div>
                )}

              {/* Render Question Control */}
              <div className="pt-1">
                {q.type === 'short_text' && (
                  <FormInput
                    type="text"
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={e => handleInputChange(q.id, e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                    placeholder="Your answer"
                  />
                )}

                {q.type === 'long_text' && (
                  <FormTextarea
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={e => handleInputChange(q.id, e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden h-24"
                    placeholder="Your answer"
                  />
                )}

                {(q.type === 'multiple_choice' || q.type === 'relationship_selector') && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt, oIdx) => {
                      const slotInfo = getOptionSlotInfo(q, opt)
                      if (slotInfo.isFull && q.fullOptionBehavior === 'hide') {
                        return null
                      }
                      const isOptionFull = slotInfo.isFull
                      const isSelected = answers[q.id] === opt

                      return (
                        <label
                          key={oIdx}
                          className={`flex items-center justify-between p-3.5 border rounded-2xl transition ${
                            isOptionFull
                              ? 'opacity-50 bg-slate-100/90 border-slate-200 cursor-not-allowed select-none'
                              : isSelected
                              ? 'bg-blue-50/80 border-blue-400 shadow-2xs cursor-pointer'
                              : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center space-x-3">
                            <input
                              type="radio"
                              name={`q_${q.id}`}
                              disabled={isOptionFull}
                              checked={isSelected}
                              onChange={() => !isOptionFull && handleInputChange(q.id, opt)}
                              className={`h-4 w-4 text-blue-600 focus:ring-blue-500 ${isOptionFull ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                            />
                            <span className={`text-xs font-semibold ${isOptionFull ? 'text-slate-500 line-through decoration-slate-400' : 'text-slate-800'}`}>
                              {opt}
                            </span>
                          </div>

                          {slotInfo.hasLimit && (
                            <div className="shrink-0 ml-2">
                              {isOptionFull ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase tracking-wide">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                  FULL (0 Slots Left)
                                </span>
                              ) : (
                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                  slotInfo.openSlots <= 3
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${slotInfo.openSlots <= 3 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                  {slotInfo.openSlots} open {slotInfo.openSlots === 1 ? 'slot' : 'slots'} left ({slotInfo.usedSlots}/{slotInfo.maxSlots})
                                </span>
                              )}
                            </div>
                          )}
                        </label>
                      )
                    })}

                    {/* "Other" Option Radio with expanding input */}
                    {q.hasOtherOption && (() => {
                      const isOtherSelected = answers[q.id] === '__other__' || (typeof answers[q.id] === 'string' && (answers[q.id].startsWith('Other:') || !q.options?.includes(answers[q.id])))
                      const customText = otherTextAnswers[q.id] ?? (typeof answers[q.id] === 'string' && answers[q.id].startsWith('Other:') ? answers[q.id].replace(/^Other:\s*/, '') : (typeof answers[q.id] === 'string' && !q.options?.includes(answers[q.id]) && answers[q.id] !== '__other__' ? answers[q.id] : ''))

                      return (
                        <div
                          className={`p-3.5 border rounded-2xl transition space-y-2.5 ${
                            isOtherSelected
                              ? 'bg-blue-50/80 border-blue-400 shadow-2xs'
                              : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                          onClick={() => {
                            if (!isOtherSelected) {
                              const text = customText
                              const nextVal = text.trim() ? `Other: ${text.trim()}` : '__other__'
                              handleInputChange(q.id, nextVal)
                            }
                          }}
                        >
                          <div className="flex items-center space-x-3">
                            <input
                              type="radio"
                              name={`q_${q.id}`}
                              checked={isOtherSelected}
                              onChange={() => {
                                const text = customText
                                const nextVal = text.trim() ? `Other: ${text.trim()}` : '__other__'
                                handleInputChange(q.id, nextVal)
                              }}
                              className="h-4 w-4 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-semibold text-slate-800">
                              {q.otherOptionLabel || 'Other'}:
                            </span>
                          </div>

                          {isOtherSelected && (
                            <div className="pl-7 animate-in fade-in slide-in-from-top-1" onClick={e => e.stopPropagation()}>
                              <input
                                type="text"
                                value={customText}
                                onChange={e => {
                                  const val = e.target.value
                                  setOtherTextAnswers(prev => ({ ...prev, [q.id]: val }))
                                  handleInputChange(q.id, val.trim() ? `Other: ${val.trim()}` : '__other__')
                                }}
                                placeholder={q.otherOptionPlaceholder || 'Please specify...'}
                                autoFocus
                                className="w-full h-10 px-3.5 bg-white border border-blue-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:italic focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs transition"
                              />
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                )}

                {q.type === 'dropdown' && (() => {
                  const isOtherSelected = answers[q.id] === '__other__' || (typeof answers[q.id] === 'string' && (answers[q.id].startsWith('Other:') || !q.options?.includes(answers[q.id])))
                  const customText = otherTextAnswers[q.id] ?? (typeof answers[q.id] === 'string' && answers[q.id].startsWith('Other:') ? answers[q.id].replace(/^Other:\s*/, '') : (typeof answers[q.id] === 'string' && !q.options?.includes(answers[q.id]) && answers[q.id] !== '__other__' ? answers[q.id] : ''))

                  return (
                    <div className="space-y-2">
                      <CustomSelect
                        value={isOtherSelected ? '__other__' : (answers[q.id] || '')}
                        onChange={e => {
                          const val = e.target.value
                          if (val === '__other__') {
                            const text = customText
                            handleInputChange(q.id, text.trim() ? `Other: ${text.trim()}` : '__other__')
                          } else {
                            handleInputChange(q.id, val)
                          }
                        }}
                        options={[
                          { value: '', label: 'Select an option...' },
                          ...(q.options || [])
                            .filter(opt => {
                              const slotInfo = getOptionSlotInfo(q, opt)
                              return !(slotInfo.isFull && q.fullOptionBehavior === 'hide')
                            })
                            .map(opt => {
                              const slotInfo = getOptionSlotInfo(q, opt)
                              const extraText = slotInfo.hasLimit
                                ? slotInfo.isFull
                                  ? ' — [FULL / No Slots Left]'
                                  : ` (${slotInfo.openSlots} / ${slotInfo.maxSlots} open slots)`
                                : ''
                              return {
                                value: opt,
                                label: `${opt}${extraText}`,
                                disabled: slotInfo.isFull
                              }
                            }),
                          ...(q.hasOtherOption ? [{
                            value: '__other__',
                            label: q.otherOptionLabel || 'Other (Please specify...)'
                          }] : [])
                        ]}
                        className="!h-11 text-xs sm:text-sm font-semibold"
                      />

                      {isOtherSelected && (
                        <div className="animate-in fade-in slide-in-from-top-1">
                          <input
                            type="text"
                            value={customText}
                            onChange={e => {
                              const val = e.target.value
                              setOtherTextAnswers(prev => ({ ...prev, [q.id]: val }))
                              handleInputChange(q.id, val.trim() ? `Other: ${val.trim()}` : '__other__')
                            }}
                            placeholder={q.otherOptionPlaceholder || 'Please specify...'}
                            autoFocus
                            className="w-full h-10 px-3.5 bg-white border border-blue-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:italic focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs transition"
                          />
                        </div>
                      )}
                    </div>
                  )
                })()}

                {q.type === 'checkbox' && (() => {
                  const currentArray: string[] = Array.isArray(answers[q.id]) ? answers[q.id] : []
                  const hasOtherChecked = currentArray.some(v => v === '__other__' || (typeof v === 'string' && (v.startsWith('Other:') || !q.options?.includes(v))))
                  const otherItem = currentArray.find(v => typeof v === 'string' && (v.startsWith('Other:') || !q.options?.includes(v) && v !== '__other__'))
                  const customText = otherTextAnswers[q.id] ?? (otherItem ? (otherItem.startsWith('Other:') ? otherItem.replace(/^Other:\s*/, '') : otherItem) : '')

                  return (
                    <div className="space-y-2">
                      {(q.options || []).map((opt, oIdx) => {
                        const slotInfo = getOptionSlotInfo(q, opt)
                        if (slotInfo.isFull && q.fullOptionBehavior === 'hide') {
                          return null
                        }
                        const isOptionFull = slotInfo.isFull
                        const isChecked = currentArray.includes(opt)

                        return (
                          <label
                            key={oIdx}
                            className={`flex items-center justify-between p-3.5 border rounded-2xl transition ${
                              isOptionFull && !isChecked
                                ? 'opacity-50 bg-slate-100/90 border-slate-200 cursor-not-allowed select-none'
                                : isChecked
                                ? 'bg-blue-50/80 border-blue-400 shadow-2xs cursor-pointer'
                                : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center space-x-3">
                              <input
                                type="checkbox"
                                disabled={isOptionFull && !isChecked}
                                checked={isChecked}
                                onChange={e => {
                                  if (isOptionFull && !isChecked) return
                                  handleCheckboxChange(q.id, opt, e.target.checked)
                                }}
                                className={`h-4 w-4 text-blue-600 rounded-md focus:ring-blue-500 ${
                                  isOptionFull && !isChecked ? 'cursor-not-allowed' : 'cursor-pointer'
                                }`}
                              />
                              <span className={`text-xs font-semibold ${isOptionFull && !isChecked ? 'text-slate-500 line-through decoration-slate-400' : 'text-slate-800'}`}>
                                {opt}
                              </span>
                            </div>

                            {slotInfo.hasLimit && (
                              <div className="shrink-0 ml-2">
                                {isOptionFull ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase tracking-wide">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    FULL (0 Slots Left)
                                  </span>
                                ) : (
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                    slotInfo.openSlots <= 3
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${slotInfo.openSlots <= 3 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                    {slotInfo.openSlots} open {slotInfo.openSlots === 1 ? 'slot' : 'slots'} left ({slotInfo.usedSlots}/{slotInfo.maxSlots})
                                  </span>
                                )}
                              </div>
                            )}
                          </label>
                        )
                      })}

                      {/* "Other" Option Checkbox with expanding input */}
                      {q.hasOtherOption && (
                        <div
                          className={`p-3.5 border rounded-2xl transition space-y-2.5 ${
                            hasOtherChecked
                              ? 'bg-blue-50/80 border-blue-400 shadow-2xs'
                              : 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                          onClick={() => {
                            if (!hasOtherChecked) {
                              const text = customText
                              const nextVal = text.trim() ? `Other: ${text.trim()}` : '__other__'
                              setAnswers(prev => {
                                const list = Array.isArray(prev[q.id]) ? prev[q.id] : []
                                return { ...prev, [q.id]: [...list, nextVal] }
                              })
                            }
                          }}
                        >
                          <div className="flex items-center space-x-3">
                            <input
                              type="checkbox"
                              checked={hasOtherChecked}
                              onChange={e => {
                                const checked = e.target.checked
                                setAnswers(prev => {
                                  const list: string[] = Array.isArray(prev[q.id]) ? prev[q.id] : []
                                  const filtered = list.filter(v => v !== '__other__' && !(typeof v === 'string' && (v.startsWith('Other:') || !q.options?.includes(v))))
                                  if (checked) {
                                    const text = customText
                                    const nextVal = text.trim() ? `Other: ${text.trim()}` : '__other__'
                                    return { ...prev, [q.id]: [...filtered, nextVal] }
                                  }
                                  return { ...prev, [q.id]: filtered }
                                })
                              }}
                              className="h-4 w-4 text-blue-600 rounded-md focus:ring-blue-500 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-semibold text-slate-800">
                              {q.otherOptionLabel || 'Other'}:
                            </span>
                          </div>

                          {hasOtherChecked && (
                            <div className="pl-7 animate-in fade-in slide-in-from-top-1" onClick={e => e.stopPropagation()}>
                              <input
                                type="text"
                                value={customText}
                                onChange={e => {
                                  const val = e.target.value
                                  setOtherTextAnswers(prev => ({ ...prev, [q.id]: val }))
                                  setAnswers(prev => {
                                    const list: string[] = Array.isArray(prev[q.id]) ? prev[q.id] : []
                                    const filtered = list.filter(v => v !== '__other__' && !(typeof v === 'string' && (v.startsWith('Other:') || !q.options?.includes(v))))
                                    const nextVal = val.trim() ? `Other: ${val.trim()}` : '__other__'
                                    return { ...prev, [q.id]: [...filtered, nextVal] }
                                  })
                                }}
                                placeholder={q.otherOptionPlaceholder || 'Please specify...'}
                                autoFocus
                                className="w-full h-10 px-3.5 bg-white border border-blue-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:italic focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-2xs transition"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()}

                {q.type === 'yes_no' && (
                  <div className="flex items-center space-x-4">
                    <label className="flex-1 flex items-center justify-center space-x-2 p-3 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition">
                      <FormInput
                        type="radio"
                        name={`q_${q.id}`}
                        required={q.required}
                        checked={answers[q.id] === 'Yes'}
                        onChange={() => handleInputChange(q.id, 'Yes')}
                        className="h-4 w-4 text-blue-600"
                      />
                      <span className="text-xs font-bold text-slate-800">Yes</span>
                    </label>
                    <label className="flex-1 flex items-center justify-center space-x-2 p-3 border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition">
                      <FormInput
                        type="radio"
                        name={`q_${q.id}`}
                        required={q.required}
                        checked={answers[q.id] === 'No'}
                        onChange={() => handleInputChange(q.id, 'No')}
                        className="h-4 w-4 text-blue-600"
                      />
                      <span className="text-xs font-bold text-slate-800">No</span>
                    </label>
                  </div>
                )}

                {q.type === 'rating' && (() => {
                  const maxRating = q.maxRating || 5
                  const scaleType = q.ratingScaleType || 'stars'
                  const rawScore = answers[q.id]
                  const currentScore = typeof rawScore === 'number' ? rawScore : (rawScore ? Number(rawScore) : 0)
                  const hoverScore = hoverRatingMap[q.id] || 0
                  const activeScore = hoverScore > 0 ? hoverScore : currentScore
                  const ratingOptions = Array.from({ length: maxRating }, (_, i) => i + 1)

                  return (
                    <div className="space-y-3">
                      {scaleType === 'stars' ? (
                        <div
                          className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 pt-1"
                          onMouseLeave={() => setHoverRatingMap(prev => ({ ...prev, [q.id]: 0 }))}
                        >
                          {ratingOptions.map(score => {
                            const isFilled = score <= activeScore
                            return (
                              <button
                                key={score}
                                type="button"
                                onClick={() => {
                                  handleInputChange(q.id, score)
                                  setHoverRatingMap(prev => ({ ...prev, [q.id]: 0 }))
                                }}
                                onMouseEnter={() => setHoverRatingMap(prev => ({ ...prev, [q.id]: score }))}
                                className="p-1 sm:p-1.5 rounded-xl hover:scale-115 active:scale-95 transition-all duration-150 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-400 group"
                                title={`Rate ${score} of ${maxRating}`}
                                aria-label={`Rate ${score} of ${maxRating}`}
                              >
                                <svg
                                  className={`w-9 h-9 sm:w-11 sm:h-11 transition-all duration-150 ${
                                    isFilled
                                      ? 'text-amber-400 fill-amber-400 filter drop-shadow-[0_2px_4px_rgba(251,191,36,0.4)] scale-105'
                                      : 'text-slate-400 fill-slate-100 hover:text-amber-400 hover:fill-amber-100'
                                  }`}
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={1.75}
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                                  />
                                </svg>
                              </button>
                            )
                          })}
                          {activeScore > 0 && (
                            <span className="ml-2 text-xs sm:text-sm font-black text-amber-800 bg-amber-50 border border-amber-300 px-3 py-1 rounded-xl shadow-2xs animate-in fade-in duration-150">
                              {activeScore} / {maxRating}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {ratingOptions.map(score => {
                            const isSelected = currentScore === score
                            return (
                              <button
                                key={score}
                                type="button"
                                onClick={() => handleInputChange(q.id, score)}
                                className={`h-11 min-w-[44px] px-3.5 rounded-xl text-sm font-bold border transition-all cursor-pointer flex items-center justify-center ${
                                  isSelected
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md font-black ring-2 ring-indigo-300'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                                }`}
                              >
                                {score}
                              </button>
                            )
                          })}
                        </div>
                      )}

                      {/* Low & High Scale Descriptor Labels */}
                      {(q.lowRatingLabel || q.highRatingLabel) && (
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 pt-1 px-1">
                          <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-2xs">
                            1: {q.lowRatingLabel || '1'}
                          </span>
                          <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200/80 shadow-2xs">
                            {maxRating}: {q.highRatingLabel || `${maxRating}`}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })()}

                {q.type === 'member_selector' && (() => {
                  const baseEligibleMembers = members.filter(m => {
                    if (q.memberFilterType === 'order' && q.memberFilterValue) {
                      const allowed = Array.isArray(q.memberFilterValue) ? q.memberFilterValue : [q.memberFilterValue]
                      return !!m.order && allowed.includes(m.order)
                    }
                    if (q.memberFilterType === 'rank' && q.memberFilterValue) {
                      const allowed = Array.isArray(q.memberFilterValue) ? q.memberFilterValue : [q.memberFilterValue]
                      return !!m.rank && allowed.includes(m.rank)
                    }
                    return true
                  })

                  const unevaluatedMembers = baseEligibleMembers.filter(m => !evaluatedMemberIds.has(m.id))
                  const evaluatedCount = baseEligibleMembers.length - unevaluatedMembers.length
                  const isAllEvaluated = baseEligibleMembers.length > 0 && unevaluatedMembers.length === 0
                  const activePool = hideEvaluatedMembers ? unevaluatedMembers : baseEligibleMembers

                  const selectedMemberId = typeof answers[q.id] === 'string' ? answers[q.id] : ''
                  const selectedMember = members.find(m => m.id === selectedMemberId)
                  const isOpen = openMemberPickerQuestionId === q.id

                  const searchFiltered = activePool.filter(m => {
                    if (!memberSearchQuery.trim()) return true
                    const full = `${m.lastName} ${m.firstName} ${m.order || ''} ${m.rank || ''}`.toLowerCase()
                    return full.includes(memberSearchQuery.toLowerCase().trim())
                  })

                  return (
                    <div className="space-y-3">
                      {/* Evaluation Progress & Toggle Bar */}
                      {baseEligibleMembers.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-700">
                              Remaining to Evaluate:
                            </span>
                            <span className="font-black px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200">
                              {unevaluatedMembers.length} of {baseEligibleMembers.length}
                            </span>
                            {evaluatedCount > 0 && (
                              <span className="hidden sm:inline text-[11px] font-semibold text-emerald-700">
                                ({evaluatedCount} done)
                              </span>
                            )}
                          </div>

                          {evaluatedCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setHideEvaluatedMembers(prev => !prev)}
                              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer hover:underline"
                            >
                              <span>{hideEvaluatedMembers ? `Show All (${baseEligibleMembers.length})` : `Hide Evaluated (${evaluatedCount})`}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {baseEligibleMembers.length === 0 ? (
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs font-semibold text-slate-500">
                          No active members found for this group.
                        </div>
                      ) : isAllEvaluated && hideEvaluatedMembers && !selectedMember ? (
                        <div className="p-6 bg-gradient-to-br from-emerald-50 via-teal-50 to-blue-50 border-2 border-emerald-300 rounded-2xl text-center space-y-3 shadow-xs">
                          <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto text-2xl shadow-2xs">
                            🎉
                          </div>
                          <div className="space-y-1">
                            <h4 className="text-sm font-black text-emerald-950">
                              All Members Evaluated!
                            </h4>
                            <p className="text-xs text-emerald-800 leading-relaxed max-w-sm mx-auto">
                              You have completed evaluations for all <strong>{baseEligibleMembers.length}</strong> active members in this group. Thank you for your leadership and service!
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setHideEvaluatedMembers(false)
                              setOpenMemberPickerQuestionId(q.id)
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                            <span>Review / Edit Evaluated Members</span>
                          </button>
                        </div>
                      ) : (
                        <div>
                          {/* Trigger Button / Selected Box */}
                          {!isOpen ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMemberPickerQuestionId(q.id)
                                setMemberSearchQuery('')
                              }}
                              className={`w-full p-3.5 border rounded-2xl flex items-center justify-between text-left transition cursor-pointer ${
                                selectedMember
                                  ? 'bg-blue-50/80 border-blue-400 text-blue-900 shadow-2xs'
                                  : 'bg-slate-50 border-slate-300 hover:border-blue-400 text-slate-600'
                              }`}
                            >
                              {selectedMember ? (
                                <div className="flex items-center justify-between w-full">
                                  <div>
                                    <span className="block text-xs font-bold text-slate-900">
                                      {selectedMember.lastName}, {selectedMember.firstName}
                                    </span>
                                    {selectedMember.order && (
                                      <span className="text-[10px] text-blue-700 font-semibold">{selectedMember.order}</span>
                                    )}
                                  </div>
                                  <span className="text-[11px] font-bold text-blue-600 bg-white px-2.5 py-1 rounded-lg border border-blue-200 shadow-2xs">
                                    Change Member
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between w-full">
                                  <span className="text-xs font-semibold text-slate-500">
                                    Click to select member / participant...
                                  </span>
                                  <span className="text-xs text-slate-400 font-bold">▼</span>
                                </div>
                              )}
                            </button>
                          ) : (
                            /* Expanded Picker Card with Search Input */
                            <div className="p-4 bg-white border-2 border-blue-500 rounded-2xl shadow-lg space-y-3">
                              <div className="flex items-center justify-between border-b pb-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-800">Select Participant Name</span>
                                  <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                    {unevaluatedMembers.length} remaining
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setOpenMemberPickerQuestionId(null)}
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
                                value={memberSearchQuery}
                                onChange={e => setMemberSearchQuery(e.target.value)}
                                placeholder="Type to search member name or order..."
                                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                              />

                              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                                {searchFiltered.length === 0 ? (
                                  <div className="p-3 text-center text-xs text-slate-400 italic">
                                    {activePool.length === 0 && hideEvaluatedMembers
                                      ? 'All members have been evaluated! Toggle "Show All" above to view them.'
                                      : 'No matching active members found.'}
                                  </div>
                                ) : (
                                  searchFiltered
                                    .sort((a, b) => a.lastName.localeCompare(b.lastName))
                                    .map(m => {
                                      const isSelected = selectedMemberId === m.id
                                      const isAlreadyEvaluated = evaluatedMemberIds.has(m.id)
                                      return (
                                        <div
                                          key={m.id}
                                          onClick={() => {
                                            handleInputChange(q.id, m.id)
                                            setOpenMemberPickerQuestionId(null)
                                          }}
                                          className={`flex items-center justify-between p-2.5 border rounded-xl cursor-pointer transition ${
                                            isSelected
                                              ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-2xs font-bold'
                                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                                          }`}
                                        >
                                          <div className="flex items-center space-x-3">
                                            <input
                                              type="radio"
                                              name={`member_select_${q.id}`}
                                              checked={isSelected}
                                              readOnly
                                              className="h-4 w-4 text-blue-600 focus:ring-blue-500"
                                            />
                                            <div className="flex flex-col">
                                              <span className="text-xs font-bold">
                                                {m.lastName}, {m.firstName}
                                              </span>
                                              {m.order && <span className="text-[10px] text-slate-500">{m.order}</span>}
                                            </div>
                                          </div>

                                          {isAlreadyEvaluated && (
                                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shadow-2xs">
                                              ✓ Evaluated
                                            </span>
                                          )}
                                        </div>
                                      )
                                    })
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()}

                {q.type === 'name_selector' && (
                  <FormInput
                    type="text"
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={e => handleInputChange(q.id, e.target.value)}
                    placeholder="Full Name"
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                )}

                {q.type === 'appointment_slots' && (() => {
                  const configs: AppointmentDateConfig[] = q.appointmentConfig || []
                  if (configs.length === 0) {
                    return (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center text-xs text-slate-500 font-medium">
                        No appointment schedule configured for this question.
                      </div>
                    )
                  }

                  const selectedAns = answers[q.id] as AppointmentSlotAnswer | undefined
                  const activeDate = selectedAppointmentDates[q.id] || selectedAns?.date || configs[0]?.date
                  const activeDateConfig = configs.find(d => d.date === activeDate) || configs[0]

                  const formatDatePill = (dateStr: string) => {
                    try {
                      const d = new Date(dateStr + 'T00:00:00')
                      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' })
                      const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                      return { dayName, monthDay }
                    } catch (e) {
                      return { dayName: 'Day', monthDay: dateStr }
                    }
                  }

                  return (
                    <div className="space-y-4">
                      {/* Step 1: Select Date */}
                      <div>
                        <span className="text-xs font-black text-slate-700 uppercase tracking-wider block mb-2">
                          1. Select Event Date
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {configs.map((dConfig, dIdx) => {
                            const isDateActive = activeDateConfig?.date === dConfig.date
                            const { dayName, monthDay } = formatDatePill(dConfig.date)
                            const isDateSelected = selectedAns?.date === dConfig.date

                            return (
                              <button
                                key={dConfig.id || dIdx}
                                type="button"
                                onClick={() => {
                                  setSelectedAppointmentDates(prev => ({ ...prev, [q.id]: dConfig.date }))
                                }}
                                className={`px-4 py-2.5 rounded-2xl border text-left transition cursor-pointer flex flex-col items-start min-w-[110px] ${
                                  isDateActive
                                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20 ring-2 ring-indigo-600/30'
                                    : isDateSelected
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-950 font-bold'
                                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                                }`}
                              >
                                <span className={`text-[10px] uppercase font-bold ${isDateActive ? 'text-indigo-200' : 'text-slate-500'}`}>
                                  {dayName} {dConfig.label ? `• ${dConfig.label}` : ''}
                                </span>
                                <span className="text-sm font-black mt-0.5">
                                  {monthDay}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {/* Step 2: Select Time Slot for the active date */}
                      {activeDateConfig && (
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
                              2. Select Time Slot for {formatDatePill(activeDateConfig.date).monthDay}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                                {activeDateConfig.slots.length} {activeDateConfig.slots.length === 1 ? 'slot' : 'slots'}
                              </span>
                              <button
                                type="button"
                                onClick={handleRefreshSlots}
                                disabled={refreshingSlots || slotRefreshCooldown > 0}
                                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                                title="Refresh available slot counts"
                              >
                                <svg
                                  className={`w-3.5 h-3.5 text-indigo-600 ${refreshingSlots ? 'animate-spin' : ''}`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={2.2}
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                                <span>
                                  {refreshingSlots
                                    ? 'Refreshing...'
                                    : slotRefreshCooldown > 0
                                    ? `Wait ${slotRefreshCooldown}s`
                                    : 'Refresh Slots'}
                                </span>
                              </button>
                            </div>
                          </div>

                          {activeDateConfig.slots.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                              No time slots available for this date.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {activeDateConfig.slots.map((slot, sIdx) => {
                                const slotInfo = getAppointmentSlotInfo(q, activeDateConfig.date, slot.id)
                                if (slotInfo.isFull && q.fullOptionBehavior === 'hide') {
                                  return null
                                }

                                const isSlotFull = slotInfo.isFull
                                const isSelected =
                                  selectedAns?.date === activeDateConfig.date && selectedAns?.slotId === slot.id

                                return (
                                  <div
                                    key={slot.id || sIdx}
                                    onClick={() => {
                                      if (isSlotFull) return
                                      const ansVal: AppointmentSlotAnswer = {
                                        date: activeDateConfig.date,
                                        dateLabel: activeDateConfig.label,
                                        slotId: slot.id,
                                        timeRange: `${slot.startTime} - ${slot.endTime}`,
                                        slotLabel: slot.label
                                      }
                                      handleInputChange(q.id, ansVal)
                                    }}
                                    className={`p-3.5 rounded-2xl border transition relative ${
                                      isSlotFull
                                        ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed select-none'
                                        : isSelected
                                        ? 'bg-indigo-50/90 border-2 border-indigo-600 shadow-sm ring-2 ring-indigo-500/20 cursor-pointer'
                                        : 'bg-white border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/30 cursor-pointer shadow-2xs'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1.5">
                                          <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                            isSelected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 bg-white'
                                          }`}>
                                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                          </div>
                                          <span className={`text-xs font-black ${isSelected ? 'text-indigo-950' : 'text-slate-900'}`}>
                                            {slot.startTime} – {slot.endTime}
                                          </span>
                                        </div>
                                        {slot.label && (
                                          <span className="block text-[11px] text-slate-500 font-semibold pl-5">
                                            {slot.label}
                                          </span>
                                        )}
                                      </div>

                                      {/* Capacity status pill */}
                                      <div className="shrink-0">
                                        {isSlotFull ? (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200">
                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                            FULL (0 Left)
                                          </span>
                                        ) : slotInfo.hasLimit ? (
                                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                            slotInfo.openSlots <= 3
                                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${slotInfo.openSlots <= 3 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                            {slotInfo.openSlots} open {slotInfo.openSlots === 1 ? 'slot' : 'slots'}
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                                            Available
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Selected Booking Preview Banner */}
                      {selectedAns && (
                        <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-2xl flex items-center justify-between gap-2 animate-in fade-in duration-150">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                            <div className="text-xs text-indigo-950 font-bold">
                              <span>Selected: </span>
                              <strong>{selectedAns.date}</strong> • <strong>{selectedAns.timeRange}</strong>
                              {selectedAns.slotLabel && <span className="text-indigo-700 font-normal"> ({selectedAns.slotLabel})</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleInputChange(q.id, undefined)}
                            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })()}

                {/* Unified Contact Number (Mobile / Landline) */}
                {q.type === 'contact_number' && (() => {
                  const currentVal = answers[q.id] ? String(answers[q.id]) : ''
                  const rawDigits = getRawContactDigits(currentVal)
                  const detected = detectContactType(currentVal)

                  const handleContactInput = (e: React.ChangeEvent<HTMLInputElement>) => {
                    const formatted = formatContactNumber(e.target.value)
                    handleInputChange(q.id, formatted)
                  }

                  return (
                    <div className="space-y-2">
                      <div className="relative flex items-center">
                        <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                          <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                          </svg>
                        </div>
                        <FormInput
                          type="tel"
                          required={q.required}
                          value={currentVal}
                          onChange={handleContactInput}
                          placeholder={q.placeholder || 'e.g. 0917-123-4567 or (02) 8123-4567'}
                          className="w-full pl-10 pr-3.5 py-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-mono font-medium tracking-wide"
                        />
                      </div>

                      {/* Real-time Indicator & Digit Counter */}
                      <div className="flex items-center justify-between px-1 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          {detected === 'mobile' && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                              Mobile Number (11 Digits)
                            </span>
                          )}
                          {detected === 'landline' && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 font-bold border border-sky-200">
                              Landline Number
                            </span>
                          )}
                          {detected === 'unknown' && rawDigits.length > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                              Contact Number
                            </span>
                          )}
                        </div>

                        <span className={`font-mono font-bold ${rawDigits.length === 11 ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {rawDigits.length} / 11 digits
                        </span>
                      </div>
                    </div>
                  )
                })()}

                {q.type === 'date' && (
                  <FormInput
                    type="date"
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={e => handleInputChange(q.id, e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                )}

                {q.type === 'time' && (
                  <FormInput
                    type="time"
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={e => handleInputChange(q.id, e.target.value)}
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                )}

                {q.type === 'number' && (
                  <FormInput
                    type="number"
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={e => handleInputChange(q.id, e.target.value)}
                    placeholder="0"
                    className="w-full p-3 border border-slate-300 rounded-xl text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                )}

                {q.type === 'companion_repeater' && (() => {
                  const companionsList: CompanionEntry[] = Array.isArray(answers[q.id]) ? answers[q.id] : []

                  const handleAddCompanion = () => {
                    const newComp: CompanionEntry = {
                      id: `comp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                      name: '',
                      relationship: 'Parent',
                      notes: ''
                    }
                    handleInputChange(q.id, [...companionsList, newComp])
                  }

                  const handleUpdateCompanion = (cId: string, updates: Partial<CompanionEntry>) => {
                    const updated = companionsList.map(c => (c.id === cId ? { ...c, ...updates } : c))
                    handleInputChange(q.id, updated)
                  }

                  const handleRemoveCompanion = (cId: string) => {
                    const updated = companionsList.filter(c => c.id !== cId)
                    handleInputChange(q.id, updated)
                  }

                  return (
                    <div className="space-y-4">
                      {companionsList.length === 0 ? (
                        <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-center space-y-2">
                          <p className="text-xs font-semibold text-slate-500">No companions added yet.</p>
                          <p className="text-[11px] text-slate-400">If you are bringing family members, companions, or guests, add them here.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {companionsList.map((comp, cIdx) => (
                            <div key={comp.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 shadow-2xs relative">
                              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                                <div className="flex items-center space-x-2">
                                  <span className="w-5 h-5 bg-blue-100 text-blue-700 font-black rounded-full flex items-center justify-center text-[10px]">
                                    {cIdx + 1}
                                  </span>
                                  <span className="text-xs font-bold text-slate-800">Companion / Kasama #{cIdx + 1}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCompanion(comp.id)}
                                  className="text-xs font-bold text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-lg transition cursor-pointer flex items-center gap-1"
                                >
                                  <span>Remove</span>
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Companion Full Name</label>
                                  <input
                                    type="text"
                                    value={comp.name}
                                    onChange={e => handleUpdateCompanion(comp.id, { name: e.target.value })}
                                    placeholder="Full Name (e.g. Maria Dela Cruz)"
                                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-semibold"
                                  />
                                </div>

                                <div>
                                  <CustomSelect
                                    label="Relationship"
                                    value={comp.relationship || 'Parent'}
                                    onChange={e => handleUpdateCompanion(comp.id, { relationship: e.target.value })}
                                    options={[
                                      { value: 'Guardian', label: 'Guardian' },
                                      { value: 'Parent', label: 'Parent' },
                                      { value: 'Sibling', label: 'Sibling' }
                                    ]}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleAddCompanion}
                        className="w-full py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 transition cursor-pointer flex items-center justify-center space-x-1.5 shadow-2xs"
                      >
                        <span>+ Add Companion / Dagdag Kasama</span>
                      </button>
                    </div>
                  )
                })()}
              </div>
            </div>
          )})}

          {/* Live Completion Alert & Submit Button */}
          <div className="pt-2 space-y-3">
            {!isFormComplete ? (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between text-xs text-amber-800 shadow-2xs">
                <div className="flex items-center space-x-2 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0" />
                  <span>Please complete all required fields (*) before submitting.</span>
                </div>
                <span className="font-bold bg-amber-100/80 px-2.5 py-1 rounded-xl text-amber-900 shrink-0 text-[11px]">
                  {missingRequiredQuestions.length} required left
                </span>
              </div>
            ) : (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center space-x-2 text-xs text-emerald-800 font-semibold shadow-2xs">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span>All required fields completed! You can now submit your response.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!isFormComplete || submitting}
              className={`w-full py-4 font-black text-sm rounded-3xl transition-all shadow-xl flex items-center justify-center space-x-2 ${
                isFormComplete && !submitting
                  ? existingTrackingNumber
                    ? 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-amber-500/25'
                    : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-blue-500/25'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300 shadow-none'
              }`}
            >
              <span>
                {submitting
                  ? existingTrackingNumber
                    ? 'Saving Changes...'
                    : 'Submitting Response...'
                  : isFormComplete
                  ? existingTrackingNumber
                    ? 'Save Changes'
                    : 'Submit Response'
                  : `Fill all required fields to submit (${missingRequiredQuestions.length} remaining)`}
              </span>
            </button>
          </div>
        </ValidatedForm>
          </>
        )}
      </div>

      <div className="relative z-10 text-center mb-6 text-slate-400 text-xs font-medium">
        <span>Sacred Heart of Jesus Parish - MBS · Ministry of Altar Servers</span>
      </div>

      <AlertModal
        isOpen={!!submitError}
        onClose={() => setSubmitError(null)}
        title="Form Submission Error"
        message={submitError || ''}
      />
    </div>
  )
}
