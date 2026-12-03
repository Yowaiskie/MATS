import test from 'node:test'
import assert from 'node:assert/strict'
import { submissionService } from '../src/services/submissionService.ts'
import { groupSchedulesIntoPatterns } from '../src/utils/scheduleUtils.ts'

function createMockDb(seed: Record<string, Record<string, any>>) {
  const store: Record<string, Record<string, any>> = JSON.parse(JSON.stringify(seed))
  const updatedDocs: Array<{ col: string; id: string; data: any }> = []

  const db: any = {
    getDoc(col: string, id: string) {
      return store[col]?.[id] ?? null
    },
    queryDocs(col: string, field: string, value: any) {
      const bucket = store[col] || {}
      return Object.entries(bucket)
        .filter(([, v]) => v[field] === value)
        .map(([id, v]) => ({ id, ...v }))
    },
    doc(col: string, id: string) {
      return { col, id }
    },
    async runTransaction(fn: (tx: any) => Promise<any>) {
      const tx = {
        async get(ref: { col: string; id: string }) {
          const val = store[ref.col]?.[ref.id]
          return {
            id: ref.id,
            exists: () => Boolean(val),
            data: () => val
          }
        },
        update(ref: { col: string; id: string }, data: any) {
          if (!store[ref.col]) store[ref.col] = {}
          store[ref.col][ref.id] = { ...store[ref.col][ref.id], ...data }
          updatedDocs.push({ col: ref.col, id: ref.id, data })
        }
      }
      return fn(tx)
    }
  }

  return { db, store, updatedDocs }
}

test('finalizePublicationCycle syncs untagged schedules and reconciles approved-but-missing assignments with minimal writes', async () => {
  const { db, store, updatedDocs } = createMockDb({
    schedulePublications: {
      'pub-1': {
        name: 'December 2026 Cycle',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        status: 'published',
        publicationType: 'regular',
        allowedRanks: ['Chevaliers', 'Paladins'],
        maxServersPerSundaySlot: 5,
        maxServersPerWeekdaySlot: 5,
        submittedMembers: ['mem-1']
      }
    },
    members: {
      'mem-1': { firstName: 'JUAN', lastName: 'DELA CRUZ', rank: 'Chevaliers', status: 'active' },
      'mem-2': { firstName: 'PEDRO', lastName: 'SANTOS', rank: 'Paladins', status: 'active' }
    },
    schedules: {
      // Tagged schedule already has mem-1 assigned (should NOT be rewritten unnecessarily)
      'sched-tagged': {
        publicationId: 'pub-1',
        title: 'Sunday 8:00 AM Mass',
        date: '2026-12-20',
        startTime: '08:00',
        endTime: '09:00',
        status: 'upcoming',
        assignedMembers: ['mem-1']
      },
      // Untagged/template-generated schedule WITHOUT publicationId (previously skipped!)
      'sched-untagged': {
        title: 'Sunday 10:00 AM Mass',
        date: '2026-12-20',
        startTime: '10:00',
        endTime: '11:00',
        status: 'upcoming',
        assignedMembers: []
      }
    },
    scheduleSubmissions: {
      // Already approved earlier, but missed sched-untagged because it lacked publicationId
      'sub-approved': {
        publicationId: 'pub-1',
        memberId: 'mem-1',
        memberName: 'DELA CRUZ, JUAN',
        status: 'approved',
        requestedScheduleIds: ['sched-tagged', 'sched-untagged'],
        submittedAt: '2026-11-24T01:00:00Z'
      },
      // New pending submission selecting sched-untagged
      'sub-pending': {
        publicationId: 'pub-1',
        memberId: 'mem-2',
        memberName: 'SANTOS, PEDRO',
        status: 'pending',
        requestedScheduleIds: ['sched-untagged'],
        submittedAt: '2026-11-24T02:00:00Z'
      }
    }
  })

  const result = await submissionService.finalizePublicationCycle('pub-1', {
    firestoreInstance: db,
    transactionRunner: db.runTransaction.bind(db),
    effectiveDate: '2026-12-01',
    adminUser: { uid: 'admin-1', email: 'admin@mats.test', role: 'admin' }
  })

  // Both mem-1 (reconciled from approved) and mem-2 (newly approved) are now on sched-untagged!
  assert.deepEqual(store.schedules['sched-untagged'].assignedMembers, ['mem-1', 'mem-2'])
  // sched-tagged was already up-to-date, so it was NOT written unnecessarily!
  const scheduleWrites = updatedDocs.filter(u => u.col === 'schedules')
  assert.equal(scheduleWrites.length, 1)
  assert.equal(scheduleWrites[0].id, 'sched-untagged')
  assert.equal(result.updatedSchedulesCount, 1)
  assert.equal(result.approvedSubmissionsCount, 1)
  assert.equal(store.scheduleSubmissions['sub-pending'].status, 'approved')
})

test('finalizePublicationCycle heals partially truncated slotSummaries onto future schedules without resurrecting admin-removed slots', async () => {
  const { db, store } = createMockDb({
    schedulePublications: {
      'pub-nov-dec': {
        name: 'NOVEMBER - DECEMBER',
        startDate: '2026-11-01',
        endDate: '2026-12-31',
        status: 'published',
        publicationType: 'regular',
        allowedRanks: ['Chevaliers', 'Paladins'],
        maxServersPerSundaySlot: 5,
        maxServersPerWeekdaySlot: 5,
        submittedMembers: ['mem-wed', 'mem-removed']
      }
    },
    members: {
      'mem-wed': { firstName: 'MIGUEL', lastName: 'RIMANDO', rank: 'Chevaliers', status: 'active' },
      'mem-removed': { firstName: 'KYLE', lastName: 'MADRIAGA', rank: 'Paladins', status: 'active' }
    },
    schedules: {
      'wed-nov-04': {
        publicationId: 'pub-nov-dec',
        title: 'Evening Weekday Mass',
        date: '2026-11-04',
        startTime: '18:00',
        endTime: '19:00',
        status: 'upcoming',
        assignedMembers: ['mem-wed']
      },
      'wed-dec-09': {
        publicationId: 'pub-nov-dec',
        title: 'Evening Weekday Mass',
        date: '2026-12-09',
        startTime: '18:00',
        endTime: '19:00',
        status: 'upcoming',
        assignedMembers: []
      },
      'wed-dec-16': {
        publicationId: 'pub-nov-dec',
        title: 'Evening Weekday Mass',
        date: '2026-12-16',
        startTime: '18:00',
        endTime: '19:00',
        status: 'upcoming',
        assignedMembers: []
      },
      'sat-dec-12': {
        publicationId: 'pub-nov-dec',
        title: 'Morning Weekday Mass',
        date: '2026-12-12',
        startTime: '06:00',
        endTime: '07:00',
        status: 'upcoming',
        assignedMembers: []
      }
    },
    scheduleSubmissions: {
      // Partial match: wed-nov-04 is in requestedScheduleIds, while future Wednesdays are in slotSummaries
      'sub-wed': {
        publicationId: 'pub-nov-dec',
        memberId: 'mem-wed',
        memberName: 'RIMANDO, MIGUEL',
        status: 'approved',
        requestedScheduleIds: ['wed-nov-04'],
        slotSummaries: [
          {
            dayOfWeek: 3,
            dayName: 'WED',
            startTime: '18:00',
            title: 'Evening Weekday Mass',
            datesCount: 3,
            scheduleIds: ['wed-nov-04', 'wed-dec-09', 'wed-dec-16']
          }
        ],
        submittedAt: '2026-11-13T00:00:00Z'
      },
      // Zero match: admin removed SAT 06:00 completely from requestedScheduleIds, leaving stale slotSummary
      'sub-removed': {
        publicationId: 'pub-nov-dec',
        memberId: 'mem-removed',
        memberName: 'MADRIAGA, KYLE',
        status: 'approved',
        requestedScheduleIds: [],
        slotSummaries: [
          {
            dayOfWeek: 6,
            dayName: 'SAT',
            startTime: '06:00',
            title: 'Morning Weekday Mass',
            datesCount: 1,
            scheduleIds: ['sat-dec-12']
          }
        ],
        submittedAt: '2026-11-12T00:00:00Z'
      }
    }
  })

  const result = await submissionService.finalizePublicationCycle('pub-nov-dec', {
    firestoreInstance: db,
    transactionRunner: db.runTransaction.bind(db),
    effectiveDate: '2026-12-03',
    adminUser: { uid: 'admin-1', email: 'admin@mats.test', role: 'admin' }
  })

  // Future Wednesdays are populated for mem-wed
  assert.deepEqual(store.schedules['wed-dec-09'].assignedMembers, ['mem-wed'])
  assert.deepEqual(store.schedules['wed-dec-16'].assignedMembers, ['mem-wed'])
  // Submission's requestedScheduleIds is healed to include future Wednesdays
  assert.deepEqual(store.scheduleSubmissions['sub-wed'].requestedScheduleIds, ['wed-nov-04', 'wed-dec-09', 'wed-dec-16'])
  // Admin-removed SAT 06:00 is NOT resurrected
  assert.deepEqual(store.schedules['sat-dec-12'].assignedMembers, [])
  assert.equal(result.updatedSchedulesCount, 2)
  assert.equal(result.preservedHistoricalSchedulesCount, 1)
})

test('groupSchedulesIntoPatterns excludes past one-off manual assignments when upcoming dates exist, and falls back for archived cycles', () => {
  const pub: any = {
    id: 'pub-nov-dec',
    name: 'NOVEMBER - DECEMBER',
    startDate: '2026-11-01',
    endDate: '2026-12-31',
    status: 'published',
    publicationType: 'regular',
    includeWeekdays: true,
    includeSundays: true
  }

  const schedules: any[] = [
    {
      id: 'wed-nov-04',
      publicationId: 'pub-nov-dec',
      title: 'Evening Weekday Mass',
      date: '2026-11-04',
      startTime: '18:00',
      endTime: '19:00',
      category: 'mass_weekday',
      status: 'upcoming',
      assignedMembers: ['past-only-1', 'past-only-2', 'regular-1']
    },
    {
      id: 'wed-dec-09',
      publicationId: 'pub-nov-dec',
      title: 'Evening Weekday Mass',
      date: '2026-12-09',
      startTime: '18:00',
      endTime: '19:00',
      category: 'mass_weekday',
      status: 'upcoming',
      assignedMembers: ['regular-1', 'regular-2']
    }
  ]

  // Active cycle (effectiveDate = 2026-12-03): only upcoming members appear on WED 6:00 PM
  const activeGrouped = groupSchedulesIntoPatterns(schedules, pub, { effectiveDate: '2026-12-03' })
  assert.equal(activeGrouped.weekdayPatterns.length, 1)
  assert.deepEqual(activeGrouped.weekdayPatterns[0].assignedMembers, ['regular-1', 'regular-2'])

  // Archived/past-only cycle (effectiveDate = 2027-01-05): falls back to historical assignments
  const archivedGrouped = groupSchedulesIntoPatterns(schedules, pub, { effectiveDate: '2027-01-05' })
  assert.equal(archivedGrouped.weekdayPatterns.length, 1)
  assert.deepEqual(archivedGrouped.weekdayPatterns[0].assignedMembers, ['past-only-1', 'past-only-2', 'regular-1', 'regular-2'])
})
