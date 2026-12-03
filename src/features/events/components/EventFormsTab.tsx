import React, { useState, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { EventForm, FormStatus } from '@/types/eventForm'
import { eventFormService } from '@/services/eventFormService'
import { eventFormResponseService } from '@/services/eventFormResponseService'
import { EventFormBuilderModal } from './EventFormBuilderModal'
import { EventFormResponsesModal } from './EventFormResponsesModal'
import { EventFormSlotStatusModal } from './EventFormSlotStatusModal'
import { useAuth } from '@/features/authentication/AuthContext'
import { ConfirmModal, FormattedText, Button, EmptyState, StatusBadge, useToast, ActionMenu, CoordinatorWorkflowBanner } from '@/components'

interface EventFormsTabProps {
  eventId: string
  isHeadOrCreator?: boolean
}

interface FormWithCount extends EventForm {
  responsesCount?: number
}

export const EventFormsTab: React.FC<EventFormsTabProps> = ({ eventId, isHeadOrCreator }) => {
  const { profile, canAction } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [forms, setForms] = useState<FormWithCount[]>([])
  const [loading, setLoading] = useState(true)
  const [isBuilderOpen, setIsBuilderOpen] = useState(false)
  const [responsesForm, setResponsesForm] = useState<EventForm | null>(null)
  const [slotStatusForm, setSlotStatusForm] = useState<EventForm | null>(null)

  // Dialog State
  const [formToDelete, setFormToDelete] = useState<EventForm | null>(null)
  const [formToEdit, setFormToEdit] = useState<EventForm | null>(null)
  const [formStatusPending, setFormStatusPending] = useState<{ form: EventForm; target: FormStatus } | null>(null)
  const [formToDuplicate, setFormToDuplicate] = useState<EventForm | null>(null)
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null)
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const canManageForms =
    canAction('canManageEvents') ||
    canAction('canCreateEventForms') ||
    canAction('canEditEventForms') ||
    !!isHeadOrCreator

  const fetchForms = async () => {
    setLoading(true)
    try {
      const data = await queryClient.fetchQuery({
        queryKey: ['event-forms', eventId],
        queryFn: () => eventFormService.getFormsByEventId(eventId),
        staleTime: 1000 * 60 * 2
      })
      const formIds = data.map(f => f.id).filter((id): id is string => !!id)
      const responseCounts = await queryClient.fetchQuery({
        queryKey: ['event-form-response-counts', eventId, formIds.join(',')],
        queryFn: () => eventFormResponseService.getResponseCountsByFormIds(formIds),
        staleTime: 1000 * 30
      })

      const formsWithCounts = data.map(f => ({
        ...f,
        responsesCount: f.id ? (responseCounts[f.id] || 0) : 0
      }))

      setForms(formsWithCounts)
    } catch (err) {
      console.error('Failed to load event forms:', err)
      toast.error('Load Failed', 'Failed to load event forms.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchForms()
  }, [eventId, queryClient])

  useEffect(() => () => {
    if (copyTimeoutRef.current !== null) clearTimeout(copyTimeoutRef.current)
  }, [])

  const handleCopyPublicLink = async (form: EventForm) => {
    if (!form.id) return
    const targetSlug = form.slug || form.id
    const publicUrl = `${window.location.origin}/public/forms/${targetSlug}`
    try {
      await navigator.clipboard.writeText(publicUrl)
      if (copyTimeoutRef.current !== null) clearTimeout(copyTimeoutRef.current)
      setCopiedFormId(form.id)
      toast.success('Link Copied', 'Public form registration link copied to clipboard.')
      copyTimeoutRef.current = setTimeout(() => setCopiedFormId(null), 2200)
    } catch {
      toast.error('Copy Failed', 'Unable to copy the public link. Please try again.')
    }
  }

  const handleToggleStatus = async () => {
    if (!formStatusPending) return
    const { form, target } = formStatusPending
    if (!form.id) return
    try {
      setActionLoading(true)
      await eventFormService.updateFormStatus(form.id, target, profile?.email || 'User')
      await queryClient.invalidateQueries({ queryKey: ['event-forms', eventId] })
      await queryClient.invalidateQueries({ queryKey: ['event-form-response-counts', eventId] })
      toast.success('Status Updated', `Form "${form.title}" status changed to ${target}.`)
      setFormStatusPending(null)
      fetchForms()
    } catch (err) {
      console.error('Failed to update form status:', err)
      toast.error('Update Failed', 'Failed to update form status.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDuplicate = async () => {
    if (!formToDuplicate?.id) return
    try {
      setActionLoading(true)
      await eventFormService.duplicateForm(formToDuplicate.id, profile?.email || 'User')
      await queryClient.invalidateQueries({ queryKey: ['event-forms', eventId] })
      await queryClient.invalidateQueries({ queryKey: ['event-form-response-counts', eventId] })
      toast.success('Form Duplicated', `A copy of "${formToDuplicate.title}" was created as a draft.`)
      setFormToDuplicate(null)
      fetchForms()
    } catch (err) {
      console.error('Failed to duplicate form:', err)
      toast.error('Action Failed', 'Failed to duplicate form.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!formToDelete?.id) return
    try {
      setActionLoading(true)
      await eventFormService.deleteForm(formToDelete.id, profile?.email || 'User')
      await queryClient.invalidateQueries({ queryKey: ['event-forms', eventId] })
      await queryClient.invalidateQueries({ queryKey: ['event-form-response-counts', eventId] })
      toast.success('Form Deleted', `Form "${formToDelete.title}" was deleted.`)
      setFormToDelete(null)
      fetchForms()
    } catch (err) {
      console.error('Failed to delete form:', err)
      toast.error('Delete Failed', 'Failed to delete form.')
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-500 text-xs font-semibold">Loading forms...</div>

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div>
          <h2 className="text-xl font-black text-slate-900">Event Registration & Forms</h2>
          <p className="text-xs text-slate-500 mt-0.5">Create dynamic custom registration forms, survey questionnaires, and RSVP links.</p>
        </div>

        {canManageForms && (
          <Button
            variant="primary"
            size="dense"
            onClick={() => {
              setFormToEdit(null)
              setIsBuilderOpen(true)
            }}
            icon={
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            }
          >
            Create Form
          </Button>
        )}
      </div>

      <CoordinatorWorkflowBanner module="events" activeStep={1} />

      {/* Forms List */}
      {forms.length === 0 ? (
        <EmptyState
          title="No forms created yet"
          description="Build custom registration forms for pilgrimages, retreats, AGAPE attendance, or training sessions."
          action={
            canManageForms
              ? {
                  label: 'Create First Form',
                  onClick: () => {
                    setFormToEdit(null)
                    setIsBuilderOpen(true)
                  },
                  icon: (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  )
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {forms.map(f => {
            const purposeLabels: Record<string, string> = {
              registration: 'Registration / RSVP',
              survey: 'Survey & Feedback',
              consent: 'Consent Slip',
              order: 'Order Form',
              general: 'General Form'
            }

            return (
              <div key={f.id} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      {f.purposeTag && (
                        <span className="inline-block text-[9px] font-extrabold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100 mb-1">
                          {purposeLabels[f.purposeTag] || f.purposeTag}
                        </span>
                      )}
                      <h3 className="text-base font-black text-slate-900 line-clamp-1">{f.title}</h3>
                    </div>
                    <StatusBadge status={f.status} size="sm" />
                  </div>

                  {f.description && (
                    <div className="text-xs text-slate-500 line-clamp-2 mb-2 font-medium">
                      <FormattedText text={f.description} as="span" />
                    </div>
                  )}

                  {f.guidelines && (
                    <div className="p-2.5 bg-amber-50/50 border border-amber-200/60 rounded-xl text-[11px] text-amber-900/90 line-clamp-2 mb-3">
                      <span className="font-bold text-amber-950">Guidelines: </span>
                      <FormattedText text={f.guidelines.replace(/\n/g, ' • ')} as="span" />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 pt-2 border-t border-slate-100">
                    <span className="flex items-center space-x-1">
                      <span>Responses:</span>
                      <strong className="text-slate-900 font-bold">{f.responsesCount || 0}</strong>
                    </span>
                    <span>•</span>
                    <span>Access: <strong className="text-slate-900 font-bold">{f.isPublic ? 'Public Share Link' : 'Internal Only'}</strong></span>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/public/forms/${f.slug || f.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Preview public portal in new tab"
                      className="inline-flex min-h-11 items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 border border-slate-200 transition-all active:scale-95 cursor-pointer"
                    >
                      <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                      <span>Preview</span>
                    </a>
                    <Button
                      variant="secondary"
                      size="dense"
                      className="min-h-11"
                      onClick={() => setSlotStatusForm(f)}
                      icon={
                        <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      }
                    >
                      Slots
                    </Button>
                    <Button
                      variant="secondary"
                      size="dense"
                      className="min-h-11"
                      onClick={() => setResponsesForm(f)}
                    >
                      View Responses ({f.responsesCount || 0})
                    </Button>

                    {f.isPublic && f.status === 'published' && (
                      <button
                        type="button"
                        onClick={() => handleCopyPublicLink(f)}
                        title="Copy public link to clipboard"
                        aria-live="polite"
                        className={`inline-flex min-h-11 items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer border ${copiedFormId === f.id
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200'}`}
                      >
                        {copiedFormId === f.id ? (
                          <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                        )}
                        <span>{copiedFormId === f.id ? 'Copied!' : 'Copy Link'}</span>
                      </button>
                    )}
                  </div>

                  {canManageForms && (
                    <ActionMenu
                      triggerVariant="meatball"
                      tooltip="Form Options"
                      groups={[
                        {
                          title: 'Form Options',
                          items: [
                            {
                              label: 'Preview Public Form',
                              icon: (
                                <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                </svg>
                              ),
                              onClick: () => window.open(`/public/forms/${f.slug || f.id}`, '_blank', 'noopener,noreferrer')
                            },
                            {
                              label: 'Edit Form',
                              variant: 'primary',
                              icon: (
                                <svg className="w-3.5 h-3.5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              ),
                              onClick: () => {
                                setFormToEdit(f)
                                setIsBuilderOpen(true)
                              }
                            },
                            {
                              label: 'Duplicate Form',
                              icon: (
                                <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                              ),
                              onClick: () => setFormToDuplicate(f)
                            }
                          ]
                        },
                        {
                          title: 'Status & Access',
                          items: [
                            ...(f.status === 'published' ? [
                              {
                                label: 'Temporary Close',
                                variant: 'warning' as const,
                                icon: (
                                  <svg className="w-3.5 h-3.5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                ),
                                onClick: () => setFormStatusPending({ form: f, target: 'temporary_closed' })
                              },
                              {
                                label: 'Totally Close Form',
                                variant: 'danger' as const,
                                icon: (
                                  <svg className="w-3.5 h-3.5 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                                  </svg>
                                ),
                                onClick: () => setFormStatusPending({ form: f, target: 'closed' })
                              }
                            ] : [
                              {
                                label: f.status === 'draft' ? 'Publish Form' : 'Reopen Form',
                                variant: 'success' as const,
                                icon: (
                                  <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                ),
                                onClick: () => setFormStatusPending({ form: f, target: 'published' })
                              }
                            ])
                          ]
                        },
                        {
                          title: 'Danger Zone',
                          items: [
                            {
                              label: 'Delete Form',
                              variant: 'danger',
                              icon: (
                                <svg className="w-3.5 h-3.5 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              ),
                              onClick: () => setFormToDelete(f)
                            }
                          ]
                        }
                      ]}
                    />
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Form Builder Modal */}
      {isBuilderOpen && (
        <EventFormBuilderModal
          isOpen={isBuilderOpen}
          onClose={() => {
            setIsBuilderOpen(false)
            setFormToEdit(null)
          }}
          onSaved={async () => {
            await queryClient.invalidateQueries({ queryKey: ['event-forms', eventId] })
            await queryClient.invalidateQueries({ queryKey: ['event-form-response-counts', eventId] })
            fetchForms()
          }}
          eventId={eventId}
          formToEdit={formToEdit}
        />
      )}

      {/* Quick Slot Availability Modal */}
      {slotStatusForm && (
        <EventFormSlotStatusModal
          isOpen={!!slotStatusForm}
          onClose={() => setSlotStatusForm(null)}
          form={slotStatusForm}
          isHeadOrCreator={isHeadOrCreator}
          onOpenResponses={() => setResponsesForm(slotStatusForm)}
        />
      )}

      {/* Responses Modal */}
      {responsesForm && (
        <EventFormResponsesModal
          isOpen={!!responsesForm}
          onClose={() => setResponsesForm(null)}
          form={responsesForm}
        />
      )}

      {/* Confirm Delete */}
      <ConfirmModal
        isOpen={!!formToDelete}
        onClose={() => setFormToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Event Form"
        message={`Are you sure you want to delete "${formToDelete?.title}"? All questions will be permanently removed.`}
        confirmLabel="Delete Form"
        variant="danger"
        loading={actionLoading}
      />

      {/* Confirm Status Change */}
      <ConfirmModal
        isOpen={!!formStatusPending}
        onClose={() => setFormStatusPending(null)}
        onConfirm={handleToggleStatus}
        title={
          formStatusPending?.target === 'published'
            ? (formStatusPending.form.status === 'draft' ? 'Publish Form' : 'Reopen Form')
            : formStatusPending?.target === 'temporary_closed'
            ? 'Temporarily Close Form'
            : 'Close Form Permanently'
        }
        message={
          formStatusPending?.target === 'published'
            ? formStatusPending?.form.status === 'draft'
              ? `Publish "${formStatusPending?.form.title}"? It will become accessible to respondents via its public link.`
              : `Reopen "${formStatusPending?.form.title}"? It will accept new submissions again.`
            : formStatusPending?.target === 'temporary_closed'
            ? `Temporarily close "${formStatusPending?.form.title}"? A Temporary Closed notice will be displayed to anyone opening the link.`
            : `Permanently close "${formStatusPending?.form.title}"? No further submissions will be accepted for this form.`
        }
        confirmLabel={
          formStatusPending?.target === 'published'
            ? (formStatusPending.form.status === 'draft' ? 'Publish' : 'Reopen')
            : formStatusPending?.target === 'temporary_closed'
            ? 'Temp Close'
            : 'Close Form'
        }
        variant={formStatusPending?.target === 'published' ? 'primary' : 'warning'}
        loading={actionLoading}
      />

      {/* Confirm Duplicate */}
      <ConfirmModal
        isOpen={!!formToDuplicate}
        onClose={() => setFormToDuplicate(null)}
        onConfirm={handleDuplicate}
        title="Duplicate Form"
        message={`Duplicate "${formToDuplicate?.title}"? A copy will be created as a draft.`}
        confirmLabel="Duplicate"
        variant="primary"
        loading={actionLoading}
      />
    </div>
  )
}

