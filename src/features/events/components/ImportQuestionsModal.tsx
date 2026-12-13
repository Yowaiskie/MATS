import React, { useState } from 'react'
import { Modal } from '@/components/Modal'
import type {
  AppointmentDateConfig,
  EventFormQuestion,
  QuestionType,
  VisibilityCondition
} from '@/types/eventForm'

interface ImportSuggestedSettings {
  allowPublicResponseLookup?: boolean
  publicLookupButtonLabel?: string
  allowMultipleResponses?: boolean
  allowEditResponse?: boolean
}

interface ImportQuestionsModalProps {
  isOpen: boolean
  onClose: () => void
  eventId: string
  onImport: (
    newQuestions: EventFormQuestion[],
    replaceExisting: boolean,
    suggestedSettings?: ImportSuggestedSettings
  ) => void
}

type TabMode = 'templates' | 'csv' | 'paste'

interface ParsedQuestionPreview {
  tempId?: string
  question: string
  description?: string
  placeholder?: string
  type: QuestionType
  required: boolean
  options?: string[]
  appointmentConfig?: AppointmentDateConfig[]
  visibilityCondition?: VisibilityCondition
  lowRatingLabel?: string
  highRatingLabel?: string
}

export const ImportQuestionsModal: React.FC<ImportQuestionsModalProps> = ({
  isOpen,
  onClose,
  eventId,
  onImport,
}) => {
  const [activeTab, setActiveTab] = useState<TabMode>('templates')
  const [replaceExisting, setReplaceExisting] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [csvFileName, setCsvFileName] = useState<string | null>(null)
  const [parsedItems, setParsedItems] = useState<ParsedQuestionPreview[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!isOpen) return null

  // 1-Click Templates definition
  const getTemplateQuestions = (
    templateType: 'altar_server_eval' | 'general_survey' | 'pax_tecum_2026' | 'monito_monita_wishlist'
  ): ParsedQuestionPreview[] => {
    if (templateType === 'pax_tecum_2026') {
      const paxTecumSchedules: Array<{
        street: string
        dayLabel: string
        date: string
        windowLabel: string
        slots: Array<{ id: string; startTime: string; endTime: string; maxCapacity: number }>
      }> = [
        {
          street: 'Arayat St. & Reparo St.',
          dayLabel: 'Day 1 - Dec 26 (Sat)',
          date: '2026-12-26',
          windowLabel: '1:00 PM - 3:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_arayat_1', startTime: '01:00 PM', endTime: '02:00 PM', maxCapacity: 3 },
            { id: 'slot_arayat_2', startTime: '02:00 PM', endTime: '03:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Olvina Homes',
          dayLabel: 'Day 1 - Dec 26 (Sat)',
          date: '2026-12-26',
          windowLabel: '3:00 PM - 6:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_olvina_1', startTime: '03:00 PM', endTime: '04:00 PM', maxCapacity: 2 },
            { id: 'slot_olvina_2', startTime: '04:00 PM', endTime: '05:00 PM', maxCapacity: 2 },
            { id: 'slot_olvina_3', startTime: '05:00 PM', endTime: '06:00 PM', maxCapacity: 2 }
          ]
        },
        {
          street: 'Upper Tinio St.',
          dayLabel: 'Day 2 - Dec 28 (Mon)',
          date: '2026-12-28',
          windowLabel: '8:00 AM - 10:00 AM (Max 6 Houses)',
          slots: [
            { id: 'slot_utinio_1', startTime: '08:00 AM', endTime: '09:00 AM', maxCapacity: 3 },
            { id: 'slot_utinio_2', startTime: '09:00 AM', endTime: '10:00 AM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Lower Tinio St.',
          dayLabel: 'Day 2 - Dec 28 (Mon)',
          date: '2026-12-28',
          windowLabel: '10:00 AM - 12:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_ltinio_1', startTime: '10:00 AM', endTime: '11:00 AM', maxCapacity: 3 },
            { id: 'slot_ltinio_2', startTime: '11:00 AM', endTime: '12:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Lower Concepcion St.',
          dayLabel: 'Day 2 - Dec 28 (Mon)',
          date: '2026-12-28',
          windowLabel: '1:00 PM - 2:00 PM (Max 3 Houses)',
          slots: [
            { id: 'slot_lconc_1', startTime: '01:00 PM', endTime: '02:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Upper Concepcion St.',
          dayLabel: 'Day 2 - Dec 28 (Mon)',
          date: '2026-12-28',
          windowLabel: '2:00 PM - 4:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_uconc_1', startTime: '02:00 PM', endTime: '03:00 PM', maxCapacity: 3 },
            { id: 'slot_uconc_2', startTime: '03:00 PM', endTime: '04:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Loreto St. & Paz St.',
          dayLabel: 'Day 2 - Dec 28 (Mon)',
          date: '2026-12-28',
          windowLabel: '4:00 PM - 6:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_loreto_1', startTime: '04:00 PM', endTime: '05:00 PM', maxCapacity: 3 },
            { id: 'slot_loreto_2', startTime: '05:00 PM', endTime: '06:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Lower Monseratt St.',
          dayLabel: 'Day 3 - Dec 29 (Tue)',
          date: '2026-12-29',
          windowLabel: '8:00 AM - 10:00 AM (Max 6 Houses)',
          slots: [
            { id: 'slot_lmons_1', startTime: '08:00 AM', endTime: '09:00 AM', maxCapacity: 3 },
            { id: 'slot_lmons_2', startTime: '09:00 AM', endTime: '10:00 AM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Upper Monseratt St.',
          dayLabel: 'Day 3 - Dec 29 (Tue)',
          date: '2026-12-29',
          windowLabel: '10:00 AM - 12:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_umons_1', startTime: '10:00 AM', endTime: '11:00 AM', maxCapacity: 3 },
            { id: 'slot_umons_2', startTime: '11:00 AM', endTime: '12:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Upper Asuncion St.',
          dayLabel: 'Day 3 - Dec 29 (Tue)',
          date: '2026-12-29',
          windowLabel: '1:00 PM - 3:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_uasun_1', startTime: '01:00 PM', endTime: '02:00 PM', maxCapacity: 3 },
            { id: 'slot_uasun_2', startTime: '02:00 PM', endTime: '03:00 PM', maxCapacity: 3 }
          ]
        },
        {
          street: 'Lower Asuncion St.',
          dayLabel: 'Day 3 - Dec 29 (Tue)',
          date: '2026-12-29',
          windowLabel: '3:00 PM - 6:00 PM (Max 6 Houses)',
          slots: [
            { id: 'slot_lasun_1', startTime: '03:00 PM', endTime: '04:00 PM', maxCapacity: 2 },
            { id: 'slot_lasun_2', startTime: '04:00 PM', endTime: '05:00 PM', maxCapacity: 2 },
            { id: 'slot_lasun_3', startTime: '05:00 PM', endTime: '06:00 PM', maxCapacity: 2 }
          ]
        }
      ]

      return [
        {
          tempId: 'pax_full_name',
          question: 'Full Name',
          description: 'Please enter the full name of the household contact person.',
          type: 'name_selector',
          required: true
        },
        {
          tempId: 'pax_contact',
          question: 'Contact Number',
          description: 'Active mobile number so our servers can contact you upon arrival.',
          type: 'contact_number',
          required: true
        },
        {
          tempId: 'pax_street',
          question: 'Select Street / Area',
          description: 'Select your street to view your assigned Pax Tecum schedule and available time slots.',
          type: 'dropdown',
          required: true,
          options: paxTecumSchedules.map(s => s.street)
        },
        {
          tempId: 'pax_house_no',
          question: 'Address / House No.',
          placeholder: 'e.g. Blk 4 Lot 12 or #24',
          type: 'short_text',
          required: true
        },
        {
          tempId: 'pax_landmark',
          question: 'Nearest Landmark',
          description: 'Optional — helps our group locate your house faster.',
          placeholder: 'e.g. Near sari-sari store, green gate, beside chapel',
          type: 'short_text',
          required: false
        },
        ...paxTecumSchedules.map((sched, index): ParsedQuestionPreview => ({
          tempId: `pax_slot_${index + 1}`,
          question: `Select Time Slot (${sched.street})`,
          description: `${sched.dayLabel} • ${sched.windowLabel}`,
          type: 'appointment_slots',
          required: true,
          visibilityCondition: {
            questionId: 'pax_street',
            operator: 'equals',
            value: sched.street
          },
          appointmentConfig: [
            {
              id: `date_${sched.date}_${index + 1}`,
              date: sched.date,
              label: `${sched.dayLabel} — ${sched.street}`,
              slots: sched.slots.map(s => ({
                id: s.id,
                startTime: s.startTime,
                endTime: s.endTime,
                label: sched.street,
                maxCapacity: s.maxCapacity
              }))
            }
          ]
        }))
      ]
    }

    if (templateType === 'monito_monita_wishlist') {
      return [
        {
          question: 'Pangalan ng Altar Server',
          description: 'Piliin ang pangalan mo mula sa listahan ng mga aktibong Altar Server.',
          type: 'member_selector',
          required: true,
        },
        {
          question: 'Wish #1 (Top Priority)',
          description: 'Pinaka-gusto mong matanggap sa Monito-Monita.',
          placeholder: 'hal. White Polo Shirt (Size M) o Tumbler',
          type: 'short_text',
          required: true,
        },
        {
          question: 'Wish #2 (Alternative)',
          description: 'Pangalawang pagpipilian ng nakabunot sa iyo.',
          placeholder: 'hal. Scented Candle, Cap, o Powerbank',
          type: 'short_text',
          required: true,
        },
        {
          question: 'Wish #3 (Alternative)',
          description: 'Pangatlong pagpipilian ng nakabunot sa iyo.',
          placeholder: 'hal. Socks, Desk Organizer, o Gift Certificate',
          type: 'short_text',
          required: true,
        },
        {
          question: 'Preferred Size / Color / Notes (Optional)',
          description: 'Ilagay ang shirt/shoe size, paboritong kulay, o bawal/allergies kung meron.',
          placeholder: 'hal. Size Large, prefer black/navy blue',
          type: 'short_text',
          required: false,
        },
        {
          question: 'Product Link / Reference (Optional)',
          description: 'Puwedeng mag-paste ng Shopee, Lazada, o TikTok Shop link (clickable sa View Wishlist).',
          placeholder: 'https://...',
          type: 'short_text',
          required: false,
        },
      ]
    }

    if (templateType === 'altar_server_eval') {
      return [
        {
          question: 'Pangalan ng Altar Server',
          type: 'member_selector',
          required: true,
        },
        {
          question: 'Punctuality & Preparedness',
          type: 'rating',
          required: true,
          lowRatingLabel: '1 - Often Late / Unprepared',
          highRatingLabel: '5 - Always Early & Ready',
        },
        {
          question: 'Altar Decorum & Reverence',
          type: 'rating',
          required: true,
          lowRatingLabel: '1 - Distracted / Needs Supervision',
          highRatingLabel: '5 - Deeply Reverent & Solemn',
        },
        {
          question: 'Liturgical Proficiency',
          type: 'rating',
          required: true,
          lowRatingLabel: '1 - Needs Retraining',
          highRatingLabel: '5 - Fully Proficient in All Duties',
        },
        {
          question: 'Attitude & Fraternal Obedience',
          type: 'rating',
          required: true,
          lowRatingLabel: '1 - Uncooperative',
          highRatingLabel: '5 - Exemplary Humility & Service',
        },
        {
          question: 'Officer Recommendation',
          type: 'multiple_choice',
          required: true,
          options: [
            'Recommended for Rank Promotion',
            'Maintain Good Standing',
            'Assign for Refresher Mentoring',
            'Pastoral Guidance Needed',
          ],
        },
      ]
    }

    return [
      { question: 'Participant Full Name', type: 'name_selector', required: true },
      { question: 'Contact Number', type: 'contact_number', required: true },
      {
        question: 'Overall Event Rating',
        type: 'rating',
        required: true,
        lowRatingLabel: '1 - Poor',
        highRatingLabel: '5 - Excellent',
      },
      {
        question: 'Will you recommend this ministry event to others?',
        type: 'yes_no',
        required: true,
      },
      { question: 'Suggestions & Pastoral Remarks', type: 'long_text', required: false },
    ]
  }

  // Parse CSV or TSV raw text
  const parseRawTextToQuestions = (text: string): ParsedQuestionPreview[] => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)

    if (lines.length === 0) return []

    const validTypes: QuestionType[] = [
      'short_text',
      'long_text',
      'contact_number',
      'multiple_choice',
      'checkbox',
      'dropdown',
      'yes_no',
      'number',
      'date',
      'time',
      'appointment_slots',
      'name_selector',
      'member_selector',
      'relationship_selector',
      'companion_repeater',
      'section_header',
      'rating',
    ]

    const results: ParsedQuestionPreview[] = []

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]

      // Skip header row if matches "question" or "type"
      if (i === 0 && (line.toLowerCase().includes('question') || line.toLowerCase().includes('type'))) {
        continue
      }

      // Check delimiter (Tab or Comma or Pipe)
      let parts: string[] = []
      if (line.includes('\t')) {
        parts = line.split('\t').map((p) => p.trim())
      } else if (line.includes(',')) {
        // Simple CSV splitter respecting basic quotes
        parts = line
          .split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/)
          .map((p) => p.replace(/^"|"$/g, '').trim())
      } else if (line.includes('|')) {
        parts = line.split('|').map((p) => p.trim())
      } else {
        // Plain line of text (treat as short_text question)
        parts = [line]
      }

      const rawQuestion = parts[0] || ''
      if (!rawQuestion) continue

      // Clean leading numbering like "1. ", "1) "
      const cleanQuestion = rawQuestion.replace(/^\d+[.)]\s*/, '').trim()

      const rawType = (parts[1] || '').toLowerCase().replace(/\s+/g, '_')
      let matchedType: QuestionType = 'short_text'

      if (rawType.includes('rating') || rawType.includes('star') || rawType.includes('scale')) {
        matchedType = 'rating'
      } else if (rawType.includes('member') || rawType.includes('server')) {
        matchedType = 'member_selector'
      } else if (rawType.includes('name') || rawType.includes('participant')) {
        matchedType = 'name_selector'
      } else if (rawType.includes('multi') || rawType.includes('choice') || rawType.includes('radio')) {
        matchedType = 'multiple_choice'
      } else if (rawType.includes('check')) {
        matchedType = 'checkbox'
      } else if (rawType.includes('drop')) {
        matchedType = 'dropdown'
      } else if (rawType.includes('long') || rawType.includes('para') || rawType.includes('essay')) {
        matchedType = 'long_text'
      } else if (rawType.includes('yes') || rawType.includes('no') || rawType.includes('binary')) {
        matchedType = 'yes_no'
      } else if (rawType.includes('num')) {
        matchedType = 'number'
      } else if (rawType.includes('date')) {
        matchedType = 'date'
      } else if (validTypes.includes(rawType as QuestionType)) {
        matchedType = rawType as QuestionType
      }

      const rawRequired = (parts[2] || '').toLowerCase()
      const isRequired = rawRequired === 'yes' || rawRequired === 'true' || rawRequired === '1' || rawRequired === ''

      // Parse options (comma or semicolon separated, or pipe)
      let parsedOptions: string[] | undefined
      if (parts[3]) {
        parsedOptions = parts[3]
          .split(/[;,]/)
          .map((o) => o.trim())
          .filter((o) => o.length > 0)
      } else if (matchedType === 'multiple_choice' || matchedType === 'dropdown' || matchedType === 'checkbox') {
        parsedOptions = ['Option 1', 'Option 2']
      }

      const lowLabel = parts[4] || (matchedType === 'rating' ? '1 - Needs Improvement' : undefined)
      const highLabel = parts[5] || (matchedType === 'rating' ? '5 - Excellent' : undefined)

      results.push({
        question: cleanQuestion,
        type: matchedType,
        required: isRequired,
        options: parsedOptions,
        lowRatingLabel: lowLabel,
        highRatingLabel: highLabel,
      })
    }

    return results
  }

  // Handle CSV File upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null)
    const file = e.target.files?.[0]
    if (!file) return

    setCsvFileName(file.name)
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string
        const parsed = parseRawTextToQuestions(content)
        if (parsed.length === 0) {
          setErrorMsg('No valid questions found in this CSV file.')
          setParsedItems([])
        } else {
          setParsedItems(parsed)
        }
      } catch (err: any) {
        setErrorMsg('Failed to parse CSV file: ' + err.message)
      }
    }
    reader.readAsText(file)
  }

  // Handle Paste parsing
  const handleParsePaste = () => {
    setErrorMsg(null)
    if (!pasteText.trim()) {
      setErrorMsg('Please paste your questions or spreadsheet text first.')
      return
    }
    const parsed = parseRawTextToQuestions(pasteText)
    if (parsed.length === 0) {
      setErrorMsg('Could not detect any questions. Please check format.')
      setParsedItems([])
    } else {
      setParsedItems(parsed)
    }
  }

  // Download Sample CSV
  const handleDownloadSampleCsv = () => {
    const csvContent = [
      'Question,Type,Required,Options,LowLabel,HighLabel',
      'Pangalan ng Altar Server,member_selector,Yes,,,',
      'Punctuality & Preparedness,rating,Yes,,1 - Often Late / Unprepared,5 - Always Early & Ready',
      'Altar Decorum & Reverence,rating,Yes,,1 - Distracted / Needs Supervision,5 - Deeply Reverent & Solemn',
      'Liturgical Proficiency,rating,Yes,,1 - Needs Retraining,5 - Fully Proficient in All Duties',
      'Attitude & Fraternal Obedience,rating,Yes,,1 - Uncooperative,5 - Exemplary Humility & Service',
      'Officer Recommendation,multiple_choice,Yes,"Recommended for Rank Promotion;Maintain Good Standing;Assign for Refresher Mentoring;Pastoral Guidance Needed",,',
      'Additional Comments,long_text,No,,,',
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'MATS_Form_Questions_Sample.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  // Confirm import
  const handleConfirmImport = (
    itemsToImport: ParsedQuestionPreview[],
    suggestedSettings?: ImportSuggestedSettings,
    forceReplace?: boolean
  ) => {
    if (itemsToImport.length === 0) return

    const now = Date.now()
    const tempIdToRealId = new Map<string, string>()

    const generatedIds = itemsToImport.map((item, idx) => {
      const realId = `q_${now}_${idx}_${Math.random().toString(36).substring(2, 6)}`
      if (item.tempId) {
        tempIdToRealId.set(item.tempId, realId)
      }
      return realId
    })

    const converted: EventFormQuestion[] = itemsToImport.map((item, idx) => {
      const remappedCondition = item.visibilityCondition
        ? {
            ...item.visibilityCondition,
            questionId:
              tempIdToRealId.get(item.visibilityCondition.questionId) ||
              item.visibilityCondition.questionId
          }
        : undefined

      return {
        id: generatedIds[idx],
        formId: '',
        eventId,
        type: item.type,
        question: item.question,
        ...(item.description ? { description: item.description } : {}),
        ...(item.placeholder ? { placeholder: item.placeholder } : {}),
        required: item.required,
        order: idx + 1,
        ...(item.options ? { options: item.options } : {}),
        ...(item.appointmentConfig ? { appointmentConfig: item.appointmentConfig } : {}),
        ...(remappedCondition ? { visibilityCondition: remappedCondition } : {}),
        ...(item.type === 'rating' ? { maxRating: 5, ratingScaleType: 'stars' as const } : {}),
        ...(item.lowRatingLabel ? { lowRatingLabel: item.lowRatingLabel } : {}),
        ...(item.highRatingLabel ? { highRatingLabel: item.highRatingLabel } : {})
      }
    })

    onImport(converted, forceReplace ?? replaceExisting, suggestedSettings)
    onClose()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Import Questions to Form"
      subtitle="Instantly load pre-built evaluation templates, upload a CSV spreadsheet, or paste from clipboard."
      badge="Quick Builder"
      maxWidth="2xl"
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-500 hover:text-rose-800 text-sm font-bold ml-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Tab Buttons */}
        <div className="flex border-b border-slate-200 gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('templates')
              setErrorMsg(null)
            }}
            className={`px-4 py-2 text-xs font-bold transition border-b-2 cursor-pointer ${
              activeTab === 'templates'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            1-Click Templates
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('csv')
              setErrorMsg(null)
            }}
            className={`px-4 py-2 text-xs font-bold transition border-b-2 cursor-pointer ${
              activeTab === 'csv'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Upload CSV File
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('paste')
              setErrorMsg(null)
            }}
            className={`px-4 py-2 text-xs font-bold transition border-b-2 cursor-pointer ${
              activeTab === 'paste'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Copy-Paste Text / Sheet
          </button>
        </div>

        {/* TAB 1: 1-Click Templates */}
        {activeTab === 'templates' && (
          <div className="space-y-3 pt-2">
            <p className="text-slate-500 text-xs">
              Select an official pre-built evaluation rubric to populate questions automatically:
            </p>

            <div className="grid grid-cols-1 gap-3">
              {/* Monito-Monita / Christmas Wishlist */}
              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200/90 flex flex-col justify-between gap-3 hover:bg-rose-50 transition">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-black text-[10px] uppercase tracking-wide">
                      Christmas Party
                    </span>
                    <h4 className="font-black text-slate-900 text-sm">
                      Monito-Monita / Christmas Wishlist (6 Questions)
                    </h4>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    Includes <strong>Pangalan ng Altar Server</strong> (Member Selector), <strong>Top 3 Wishes</strong>, <strong>Size / Color Notes</strong>, and <strong>Clickable Product Link</strong>. Automatically sets <strong>1 Response Only</strong>, <strong>No Self-Edit</strong>, and enables <strong>View Wishlist</strong>.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-rose-100">
                  <span className="text-[11px] font-bold text-rose-700">
                    6 Questions • 1 Response Only • View Wishlist ON
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleConfirmImport(
                        getTemplateQuestions('monito_monita_wishlist'),
                        {
                          allowPublicResponseLookup: true,
                          publicLookupButtonLabel: 'View Wishlist',
                          allowMultipleResponses: false,
                          allowEditResponse: false,
                        },
                        true
                      )
                    }
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
                  >
                    Load This Template
                  </button>
                </div>
              </div>

              {/* Pax Tecum 2026 House-to-House Schedule */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/90 flex flex-col justify-between gap-3 hover:bg-emerald-50 transition">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[10px] uppercase tracking-wide">
                      Pax Tecum 2026
                    </span>
                    <h4 className="font-black text-slate-900 text-sm">
                      Pax Tecum House-to-House Schedule (16 Questions)
                    </h4>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    Includes <strong>Full Name</strong>, <strong>Contact Number</strong>, <strong>Select Street / Area</strong> (11 streets), <strong>Address / House No.</strong>, <strong>Nearest Landmark (Optional)</strong>, and <strong>11 Conditional 1-Hour Time Slot</strong> pickers for Dec 26, 28 &amp; 29 with per-hour house limits.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-emerald-100">
                  <span className="text-[11px] font-bold text-emerald-700">
                    16 Questions • Auto Conditional Logic &amp; Slot Caps
                  </span>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport(getTemplateQuestions('pax_tecum_2026'))}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
                  >
                    Load This Template
                  </button>
                </div>
              </div>

              {/* Altar Server Pastoral Evaluation */}
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 flex flex-col justify-between gap-3 hover:bg-indigo-50 transition">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-black text-[10px] uppercase tracking-wide">
                      Recommended
                    </span>
                    <h4 className="font-black text-slate-900 text-sm">Altar Server Pastoral Evaluation (6 Questions)</h4>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    Includes <strong>Pangalan ng Bata</strong> (Member Selector), <strong>4 Core Pillars</strong> (Punctuality, Altar Decorum, Liturgical Proficiency, Attitude) using 1-5 Star Ratings, and <strong>Officer Recommendation</strong>.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-indigo-100">
                  <span className="text-[11px] font-bold text-slate-500">6 Questions • Star Rating Ready</span>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport(getTemplateQuestions('altar_server_eval'))}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
                  >
                    Load This Template
                  </button>
                </div>
              </div>

              {/* General Ministry Survey */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3 hover:bg-slate-100/70 transition">
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-800 text-sm">General Ministry & Activity Feedback (5 Questions)</h4>
                  <p className="text-slate-500 text-xs leading-relaxed">
                    Standard survey with Participant Name, Contact Number, 1-5 Star Event Rating, Yes/No Recommendation, and Long Text Comments.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="text-[11px] font-bold text-slate-400">5 Questions • Survey Format</span>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport(getTemplateQuestions('general_survey'))}
                    className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 active:scale-95 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
                  >
                    Load This Template
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CSV File Upload */}
        {activeTab === 'csv' && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <p className="text-slate-500 text-xs">Upload a CSV file containing questions and types:</p>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 underline flex items-center gap-1 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download Sample CSV
              </button>
            </div>

            <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 hover:bg-slate-100 cursor-pointer transition">
              <svg className="w-8 h-8 text-slate-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <span className="text-xs font-bold text-slate-700">
                {csvFileName ? `Selected: ${csvFileName}` : 'Click to browse or drop .csv file here'}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5">Supports Question, Type, Required, Options</span>
              <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        )}

        {/* TAB 3: Copy-Paste */}
        {activeTab === 'paste' && (
          <div className="space-y-3 pt-2">
            <p className="text-slate-500 text-xs">
              Paste rows copied directly from Excel, Google Sheets, or Notepad:
            </p>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Example:\nPangalan ng Bata\tmember_selector\tYes\nPunctuality & Preparedness\trating\tYes\nAltar Decorum\trating\tYes\nRecommendation\tmultiple_choice\tYes\tPromotion;Good Standing;Mentoring`}
              rows={5}
              className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50 font-mono text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 shadow-2xs transition"
            />
            <button
              type="button"
              onClick={handleParsePaste}
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 active:scale-95 text-white font-bold rounded-xl text-xs cursor-pointer transition"
            >
              Parse Pasted Text
            </button>
          </div>
        )}

        {/* Preview of Parsed Items */}
        {parsedItems.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 mt-4 animate-fade-in">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                Questions Preview ({parsedItems.length} items detected)
              </span>
              <button
                type="button"
                onClick={() => setParsedItems([])}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
              >
                Clear Preview
              </button>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {parsedItems.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-black text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-slate-800 truncate text-xs">{item.question}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[10px] uppercase">
                      {item.type}
                    </span>
                    {item.required && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 font-extrabold text-[10px]">
                        Req
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Options & Action Footer */}
        <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
            />
            <span className="text-xs font-semibold text-slate-700">
              Replace existing questions (unchecked = append to current list)
            </span>
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer transition"
            >
              Cancel
            </button>
            {parsedItems.length > 0 && (
              <button
                type="button"
                onClick={() => handleConfirmImport(parsedItems)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer shadow-sm transition active:scale-95"
              >
                Import {parsedItems.length} Question{parsedItems.length > 1 ? 's' : ''}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
