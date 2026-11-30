'use client'

import { useProfileReview } from '@/components/onboarding/use-profile-review'
import { usePortalRoute } from '@/lib/aics/use-portal-route'
import { useDestinationFocus } from '@/lib/aics/use-destination-focus'

import { useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  ShieldCheck,
  Star,
  GraduationCap,
  Phone,
  Users,
  Eye,
  FileText,
  CircleCheck,
  CircleAlert,
  Download,
  Printer,
  Info,
  Pencil,
  Mail,
  MapPin,
  type LucideIcon,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { Student, View } from '@/lib/aics/types'
import type { PortalEvent } from '@/lib/aics/events'
import type { Professor } from '@/lib/aics/professors'
import type { Task } from '@/lib/aics/tasks'
import type { NotificationInbox } from '@/lib/aics/notifications'
import { getInitials } from '@/lib/aics/format'
import { PortalShell } from './PortalShell'
import { COEModal } from './COEModal'
import { DigitalIDCardLarge } from './DigitalIDCardLarge'
import { StudentIdCard } from './StudentIdCard'

interface StudentProfileProps {
  student: Student
  onNavigate: (view: View) => void
  onLogout: () => void
  // Search index collections — lifted in the parent so the
  // Topbar's global search works the same on every screen.
  events?: PortalEvent[]
  professors?: Professor[]
  tasks?: Task[]
  // Faculty teaching data, used only for the role-aware search index.
  facultyData?: { subjects: any[]; students: any[] } | null
  inbox?: NotificationInbox
}

// Stagger config for section entrance animation.
// Ends at opacity: 1 so no text remains ghosted after the animation.
const sectionVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 },
}
const containerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.06 },
  },
}

export function StudentProfile({ student, onNavigate, onLogout, events, professors, tasks, facultyData, inbox }: StudentProfileProps) {
  const [showCOE, setShowCOE] = useState(false)
  const [showIDDialog, setShowIDDialog] = useState(false)
  const isFaculty = student.role === 'faculty'
  const [contentReady, setContentReady] = useState(false)
  const reviewEnd = useRef<HTMLDivElement>(null)
  const { route } = usePortalRoute()
  useDestinationFocus('profile-review-start', route.view === 'profile' && (!isFaculty || route.focus === 'profile'))
  useProfileReview(reviewEnd, contentReady && !showCOE && !showIDDialog)

  const totalUnits = student.subjects.reduce((sum, s) => sum + s.units, 0)
  const submittedDocs = student.documents.filter((d) => d.submitted).length

  // Sidebar navigation — just delegate to onNavigate. The parent
  // handles all routing. No per-view branching needed here.
  const handleNavigate = (v: View) => {
    onNavigate(v)
  }

  const handleEditProfile = () => {
    toast.info('Profile editing is coming soon.')
  }

  const handleSubmitDocument = () => {
    toast.info('Document upload is coming soon.')
  }

  const handleViewAllDocuments = () => {
    toast.info('Documents page is coming soon.')
  }

  return (
    <PortalShell
      student={student}
      active="profile"
      onNavigate={handleNavigate}
      onLogout={onLogout}
      events={events}
      professors={professors}
      tasks={tasks}
      facultyData={facultyData}
      inbox={inbox}
    >
        <main className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8 min-w-0">
          <motion.div
            data-portal-motion-group
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6"
          >
            {/* ===================== PAGE HEADER ===================== */}
            <motion.div variants={sectionVariants} transition={{ duration: 0.35 }}>
              <button
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-link hover:text-link-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Dashboard
              </button>
              <h1 id="profile-review-start" tabIndex={-1} className="scroll-mt-32 text-2xl font-bold tracking-tight text-balance text-slate-900 mt-3">My Profile</h1>
              <p className="text-sm text-slate-500 mt-1">
                {isFaculty
                  ? 'Manage your faculty information and identification.'
                  : 'Manage your student information, identification, and documents.'}
              </p>
            </motion.div>

            {/* ===================== PROFILE HERO CARD ===================== */}
            <motion.div variants={sectionVariants} transition={{ duration: 0.35 }}>
              <div className="bg-surface rounded-2xl border border-slate-200 shadow-sm p-6">
                {/* Top row: avatar + name + chips */}
                <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-6">
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    {student.photoUrl ? (
                      <img
                        src={student.photoUrl}
                        alt={student.fullName}
                        className="size-16 rounded-full object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="size-16 rounded-full bg-gradient-to-br from-blue-800 to-blue-600 text-white text-xl font-bold grid place-items-center flex-shrink-0">
                        {getInitials(student.fullName)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="text-xl font-bold text-slate-900 break-words">
                        {student.fullName}
                      </h2>
                      <p className="text-sm text-slate-500 font-mono mt-0.5">
                        {isFaculty ? `Faculty • ${student.studentNumber}` : student.studentNumber}
                      </p>
                      <p className="text-sm text-slate-500 mt-0.5">{student.program}</p>
                      {!isFaculty && (
                        <p className="text-sm text-slate-500 mt-0.5">
                          {student.yearLevel} &bull; {student.section}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-start sm:items-end gap-2 flex-shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                      <ShieldCheck className="w-3.5 h-3.5" /> {student.enrollmentStatus || 'Enrolled'}
                    </span>
                    {student.deanLister && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium bg-blue-50 border border-blue-200 text-link-strong">
                        <Star className="w-3.5 h-3.5" /> Dean's Lister
                      </span>
                    )}
                  </div>
                </div>

                {/* Contact quick facts — visible without scrolling
                    (Superdesign draft profile-v1-contact, integrated) */}
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <QuickFact icon={Mail} label="Email" value={student.email} />
                  <QuickFact icon={Phone} label="Contact" value={student.phone} />
                  <QuickFact icon={MapPin} label="Address" value={student.address} />
                </div>

                {/* Divider */}
                <div className="my-6 border-t border-slate-200" />

                {/* Stats row — faculty see department facts, not student grades */}
                <div className="grid grid-cols-2 md:grid-cols-4 md:divide-x divide-slate-200">
                  {isFaculty ? (
                    <>
                      <StatCell label="Department" value={student.programShort || 'Faculty'} />
                      <StatCell label="Branch" value={student.branch} />
                      <StatCell label="Term" value={`${student.semester}, AY ${student.academicYear}`} />
                      <StatCell label="Status" value={student.enrollmentStatus || 'Active'} />
                    </>
                  ) : (
                    <>
                      <StatCell label="GPA" value={student.gpa} />
                      <StatCell label="Units Enrolled" value={String(totalUnits)} />
                      <StatCell label="Subjects" value={String(student.subjects.length)} />
                      <StatCell
                        label="Standing"
                        value={student.deanLister ? "Dean's Lister" : 'Regular'}
                      />
                    </>
                  )}
                </div>
              </div>
            </motion.div>

            {/* ===================== ROW 2: Personal Info + Digital ID ===================== */}
            <motion.div
              variants={sectionVariants}
              transition={{ duration: 0.35 }}
              className="grid lg:grid-cols-3 gap-6"
            >
              {/* Personal Information (2 cols, full width for faculty without Digital ID) */}
              <div className={`${isFaculty ? '' : 'lg:col-span-2 '}bg-surface rounded-2xl border border-slate-200 shadow-sm min-w-0`}>
                <div className="p-6 pb-4">
                  <h3 className="text-lg font-semibold text-slate-900">Personal Information</h3>
                </div>
                <div className="border-t border-slate-200" />

                <div className="p-6 space-y-6">
                  {/* Academic Information */}
                  <SubSection icon={GraduationCap} title="Academic Information">
                    <Field label="Program" value={student.program} />
                    {!isFaculty && (
                      <Field
                        label="Year & Section"
                        value={`${student.yearLevel}, ${student.section}`}
                      />
                    )}
                    <Field label="Branch" value={student.branch} />
                    <Field
                      label="Semester"
                      value={`${student.semester}, AY ${student.academicYear}`}
                    />
                    <Field label="Enrollment Status" value={student.enrollmentStatus} />
                    {!isFaculty && (
                      <Field
                        label="Standing"
                        value={student.deanLister ? "Dean's Lister" : 'Regular'}
                      />
                    )}
                  </SubSection>

                  {/* Contact Information */}
                  <div className="border-t border-slate-200 pt-6">
                    <SubSection icon={Phone} title="Contact Information">
                      <Field label="Email" value={student.email} />
                      <Field label="Contact Number" value={student.phone} />
                      <div className="sm:col-span-2">
                        <Field label="Address" value={student.address} />
                      </div>
                    </SubSection>
                  </div>

                  {/* Emergency Contact */}
                  <div className="border-t border-slate-200 pt-6">
                    <SubSection icon={Users} title="Emergency Contact">
                      <Field label="Name" value={student.emergencyContactName} />
                      <Field label="Contact Number" value={student.emergencyContactNumber} />
                    </SubSection>
                  </div>
                </div>
              </div>

              {/* Digital ID (1 col, students only — faculty have no student ID card) */}
              {!isFaculty && (
              <div className="bg-surface rounded-2xl border border-slate-200 shadow-sm">
                <div className="p-6 pb-4">
                  <h3 className="text-lg font-semibold text-slate-900">Digital ID</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unofficial, portal-generated preview — not a valid school ID
                  </p>
                </div>
                <div className="border-t border-slate-200" />
                <div className="p-6 space-y-4">
                  <StudentIdCard student={student} />
                  <Button
                    variant="outline"
                    className="w-full rounded-lg"
                    onClick={() => setShowIDDialog(true)}
                  >
                    <Eye className="w-4 h-4 mr-2" /> View Digital ID
                  </Button>
                </div>
              </div>
              )}
            </motion.div>

            {/* ===================== ROW 3: Documents + COE (students only) ===================== */}
            {!isFaculty && (
            <motion.div
              variants={sectionVariants}
              transition={{ duration: 0.35 }}
              className="grid lg:grid-cols-3 gap-6"
            >
              {/* Submitted Documents (2 cols) */}
              <div className="lg:col-span-2 bg-surface rounded-2xl border border-slate-200 shadow-sm min-w-0">
                <div className="p-4 sm:p-6 pb-4 flex flex-col sm:flex-row items-start justify-between gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold text-slate-900">Submitted Documents</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {submittedDocs} of {student.documents.length} documents submitted
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 sm:min-h-8 rounded-lg flex-shrink-0"
                    onClick={handleViewAllDocuments}
                  >
                    <FileText className="w-4 h-4 mr-1.5" /> View All Documents
                  </Button>
                </div>
                {/* Completion progress (Superdesign draft profile-v1, integrated) */}
                <div className="px-6 pb-4">
                  <div
                    className="h-1.5 rounded-full bg-slate-100 overflow-hidden"
                    role="progressbar"
                    aria-label="Documents submitted"
                    aria-valuemin={0}
                    aria-valuemax={student.documents.length}
                    aria-valuenow={submittedDocs}
                  >
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${student.documents.length > 0 ? (submittedDocs / student.documents.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>
                <div className="border-t border-slate-200" />
                <ul className="divide-y divide-slate-200">
                  {student.documents.map((doc, i) => (
                    <DocumentRow
                      key={i}
                      name={doc.name}
                      submitted={doc.submitted}
                      dateSubmitted={doc.dateSubmitted}
                      onSubmit={handleSubmitDocument}
                    />
                  ))}
                </ul>
              </div>

              {/* Certificate of Enrollment (1 col) */}
              <div className="bg-surface rounded-2xl border border-slate-200 shadow-sm">
                <div className="p-6 pb-4">
                  <h3 className="text-lg font-semibold text-slate-900">Certificate of Enrollment</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Preview, print, or download your COE for this semester.
                  </p>
                </div>
                <div className="border-t border-slate-200" />
                <div className="p-6 space-y-3">
                  {/* Illustration: size-24 rounded-full bg-blue-100 with white document+ribbon SVG */}
                  <div className="flex justify-center py-2">
                    <div className="size-24 rounded-full bg-blue-100 grid place-items-center">
                      <svg
                        className="w-12 h-12 text-white"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                      >
                        {/* Document */}
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <path d="M14 2v6h6" />
                        <path d="M9 13h6" />
                        <path d="M9 17h6" />
                        {/* Ribbon */}
                        <path d="M3 12a9 9 0 0 0 9 9" />
                      </svg>
                    </div>
                  </div>

                  {/* PRIMARY button: Preview Certificate */}
                  <Button
                    className="w-full rounded-lg bg-blue-700 hover:bg-blue-800 text-white"
                    onClick={() => setShowCOE(true)}
                  >
                    <Eye className="w-4 h-4 mr-2" /> Preview Certificate
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full rounded-lg"
                    onClick={() => {
                      setShowCOE(true)
                      setTimeout(() => window.print(), 600)
                    }}
                  >
                    <Download className="w-4 h-4 mr-2" /> Download PDF
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full rounded-lg"
                    onClick={() => {
                      setShowCOE(true)
                      setTimeout(() => window.print(), 600)
                    }}
                  >
                    <Printer className="w-4 h-4 mr-2" /> Print Certificate
                  </Button>
                </div>
              </div>
            </motion.div>
            )}

            {/* ===================== BOTTOM BANNER ===================== */}
            <motion.div ref={reviewEnd} data-profile-review-end variants={sectionVariants} transition={{ duration: 0.35 }} onAnimationComplete={() => setContentReady(true)}>
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="size-9 rounded-full bg-surface border border-blue-200 text-link flex items-center justify-center flex-shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-blue-900">
                    Keep your information up to date
                  </p>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {isFaculty
                      ? 'Ensure your personal information is accurate and complete.'
                      : 'Ensure your personal information and documents are accurate and complete for a smooth academic experience.'}
                  </p>
                </div>
                <Button
                  variant="outline"
                  className="rounded-lg flex-shrink-0"
                  onClick={handleEditProfile}
                >
                  <Pencil className="w-4 h-4 mr-2" /> Edit Profile
                </Button>
              </div>
            </motion.div>
          </motion.div>
        </main>

      {/* COE Modal */}
      <AnimatePresence>
        {showCOE && <COEModal student={student} onClose={() => setShowCOE(false)} />}
      </AnimatePresence>

      {/* Digital ID Dialog — Radix Dialog (accessible by default);
          disclaimer mirrors the card subtitle so the enlarged view
          can never be mistaken for an official school ID. */}
      <Dialog open={showIDDialog} onOpenChange={setShowIDDialog}>
        <DialogContent className="max-w-md max-h-[85dvh] overflow-y-auto [&>button]:size-11 [&>button]:grid [&>button]:place-items-center">
          <DialogHeader>
            <DialogTitle>Digital ID</DialogTitle>
          </DialogHeader>
          <DigitalIDCardLarge student={student} />
          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            Unofficial preview generated by AICS Portal (independent student project). It is not a
            school-issued ID and cannot be used for identification, discounts, or transactions.
          </p>
        </DialogContent>
      </Dialog>
    </PortalShell>
  )
}

// ============================================================
//  Sub-components
// ============================================================

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center py-3 px-2">
      <p className="text-[11px] uppercase tracking-wider text-slate-500 font-medium">{label}</p>
      <p className="text-lg font-bold text-link-strong mt-1">{value}</p>
    </div>
  )
}

function QuickFact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  if (!value) return null
  return (
    <div className="flex items-center gap-2.5 min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <Icon className="w-4 h-4 text-link-strong flex-shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="text-xs font-medium text-slate-700 truncate">{value}</p>
      </div>
    </div>
  )
}

function SubSection({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="size-9 rounded-lg bg-blue-50 text-link grid place-items-center flex-shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <h4 className="text-sm font-semibold text-link">{title}</h4>
      </div>
      <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4">{children}</div>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-sm font-semibold text-slate-900 mt-0.5 break-words">{value}</p>
    </div>
  )
}

function DocumentRow({
  name,
  submitted,
  dateSubmitted,
  onSubmit,
}: {
  name: string
  submitted: boolean
  dateSubmitted: string | null
  onSubmit: () => void
}) {
  return (
    <li className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {submitted ? (
          <CircleCheck className="w-5 h-5 text-green-600 flex-shrink-0" />
        ) : (
          <CircleAlert className="w-5 h-5 text-red-600 flex-shrink-0" />
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 break-words">{name}</p>
          <p className={`text-xs mt-0.5 ${submitted ? 'text-slate-500' : 'text-red-600'}`}>
            {submitted ? `Submitted on ${dateSubmitted}` : 'Required for enrollment'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {submitted ? (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-green-50 text-green-700 border border-green-200">
            Submitted
          </span>
        ) : (
          <>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-red-700 border border-red-200">
              Pending
            </span>
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg"
              onClick={onSubmit}
            >
              Submit Document
            </Button>
          </>
        )}
      </div>
    </li>
  )
}
