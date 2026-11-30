import type { PortalRoute } from '@/lib/aics/use-portal-route'
import type { TourStep } from './tour/steps'

type OnboardingView = Exclude<PortalRoute['view'], 'login'>

interface StaffOnboarding {
  welcome: string
  checklistRoutes: Partial<Record<string, OnboardingView>>
  steps: TourStep[]
}

export const STAFF_ONBOARDING: Record<'faculty' | 'admin', StaffOnboarding> = {
  faculty: {
    welcome: 'Find your classes, grades and section announcements here.',
    checklistRoutes: { roster: 'my-students', gradebook: 'grade-encoding', announcements: 'announcements' },
    steps: [
      { id: 'faculty-home', view: 'dashboard', target: 'faculty-overview', title: 'Your teaching dashboard', body: 'Find your teaching summary, schedule and campus updates.', side: 'bottom' },
      { id: 'faculty-classes', view: 'my-students', target: 'faculty-roster', title: 'Find your classes', body: 'Open a class to see its roster, take attendance or share materials.', side: 'bottom' },
      { id: 'faculty-grades', view: 'grade-encoding', target: 'faculty-gradebook', title: 'Encode and submit grades', body: 'Choose a class and grading period. Save a draft while you work, then submit it to the registrar.', side: 'bottom' },
      { id: 'faculty-notices', view: 'announcements', target: 'faculty-announcements', title: 'Notify a section', body: 'Choose who should receive a message and see past sends in Sent history.', side: 'bottom' },
      { id: 'faculty-help', view: 'help', target: 'faculty-tour-replay', title: 'Find help and replay this tour', body: 'Choose Finish to save your progress. You can replay the tour from Help & Support.', side: 'bottom' },
    ],
  },
  admin: {
    welcome: 'Find school totals, grade releases and campus announcements here.',
    checklistRoutes: { stats: 'dashboard', directory: 'admin-people', release: 'release-queue', announcements: 'admin-announcements' },
    steps: [
      { id: 'admin-home', view: 'dashboard', target: 'admin-overview', title: 'See the school overview', body: 'Find school-wide enrollment, grades and collection summaries on your dashboard.', side: 'bottom' },
      { id: 'admin-people', view: 'admin-people', target: 'admin-directory', title: 'Find students and faculty', body: 'Search the people directory or export the records matching your filters.', side: 'bottom' },
      { id: 'admin-grades', view: 'release-queue', target: 'admin-release', title: 'Review submitted grades', body: 'Check the subject, term and period before releasing grades to students. The tour leaves the queue unchanged.', side: 'bottom' },
      { id: 'admin-notices', view: 'admin-announcements', target: 'admin-announcements', title: 'Manage campus announcements', body: 'Create and edit announcements or remove notices that no longer apply.', side: 'bottom' },
      { id: 'admin-help', view: 'help', target: 'admin-tour-replay', title: 'Find help and replay this tour', body: 'Choose Finish to save your progress. You can replay the tour from Help & Support.', side: 'bottom' },
    ],
  },
}
