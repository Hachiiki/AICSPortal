import { unstable_cache } from 'next/cache'
import { getMongoEnv } from '@/lib/env'
import { ObjectId } from 'mongodb'
import { getCollection } from './connection'
import type { MongoStudent, MongoSubject, MongoCourse, MongoSession, MongoTask, MongoEvent, MongoProfessor, MongoEnrollment, MongoAnnouncement, Branch } from './types'

// ============================================================
//  Data access layer — all queries are scoped by branch
// ============================================================

export async function getStudentByUsername(
  username: string,
  branch: Branch
): Promise<MongoStudent | null> {
  const col = await getCollection<MongoStudent>('students')
  return col.findOne({ username, branch })
}

export async function getSubjectsForStudent(
  studentUsername: string,
  branch: Branch
): Promise<MongoSubject[]> {
  const col = await getCollection<MongoSubject>('subjects')
  return col.find({ studentUsername, branch }).toArray()
}

const readBranchSchedule = unstable_cache(
  async (_databaseName: string, branch: Branch): Promise<{ courses: MongoCourse[]; sessions: MongoSession[] }> => {
    const [coursesCollection, sessionsCollection] = await Promise.all([
      getCollection<MongoCourse>('courses'),
      getCollection<MongoSession>('sessions'),
    ])
    const [courses, sessions] = await Promise.all([
      coursesCollection.find({ branch }).toArray(),
      sessionsCollection.find({ branch }).toArray(),
    ])
    return { courses, sessions }
  },
  ['branch-schedule'],
  { revalidate: 60 },
)

export function getBranchSchedule(branch: Branch) {
  return readBranchSchedule(getMongoEnv().dbName, branch)
}

// VISIBILITY RULE: Students only see tasks of the ACTIVE
// term. When the sem/year ends, tasks are hidden from
// students but NOT deleted. Admin and Teacher roles can
// see full task history (to be wired when those roles
// exist).
export async function getTasksForStudentCurrentTerm(
  studentUsername: string,
  branch: Branch,
  currentTerm: { academicYear: string; semester: string }
): Promise<MongoTask[]> {
  const col = await getCollection<MongoTask>('tasks')
  return col.find({
    studentUsername,
    branch,
    'term.academicYear': currentTerm.academicYear,
    'term.semester': currentTerm.semester,
  }).toArray()
}

// TEACHER CONTROL: Teachers can close submissions per task
// (task.submissionsClosed = true). Once closed, students
// can no longer submit; unsubmitted work displays as
// "Missing". "Overdue" only applies while submissions are
// still open past the due date.
//
// Only open, unsubmitted tasks in the student's active term may change.
export async function submitTask(
  taskId: string,
  studentUsername: string,
  branch: Branch,
  currentTerm: { academicYear: string; semester: string }
): Promise<{ ok: boolean; reason?: 'closed' | 'not_found' }> {
  const col = await getCollection<MongoTask>('tasks')
  let idFilter: ObjectId
  try {
    idFilter = new ObjectId(taskId)
  } catch {
    return { ok: false, reason: 'not_found' }
  }
  const target = {
    _id: idFilter,
    branch,
    studentUsername,
    'term.academicYear': currentTerm.academicYear,
    'term.semester': currentTerm.semester,
  }
  const result = await col.updateOne(
    {
      ...target,
      submitted: false,
      submissionsClosed: { $ne: true },
    },
    { $set: { submitted: true, submittedAt: new Date() } }
  )
  if (result.modifiedCount > 0) return { ok: true }
  // Distinguish "closed" from "not found" so the route can return 403 vs 404.
  const task = await col.findOne(target, { projection: { submissionsClosed: 1 } })
  return { ok: false, reason: task?.submissionsClosed === true ? 'closed' : 'not_found' }
}

// ADMIN CONTROL: Events are created/edited/deleted by
// Admin only. Students have read-only access to this
// calendar. The admin UI for managing events will be
// wired when the admin portal exists.
//
// This query returns ALL events for the branch (no
// student-scoping needed since events are school-wide,
// not per-student). The client filters by visible range.
export async function getEvents(branch: Branch): Promise<MongoEvent[]> {
  const col = await getCollection<MongoEvent>('events')
  return col.find({ branch }).sort({ date: 1 }).toArray()
}

// ADMIN CONTROL: Professor directory details (office
// hours, room, contact) are maintained by Admin. Students
// have read-only access.
//
// Returns all professors for the branch. The client joins
// them with the student's current-term subjects by name.
export async function getProfessors(branch: Branch): Promise<MongoProfessor[]> {
  const col = await getCollection<MongoProfessor>('professors')
  return col.find({ branch }).toArray()
}

// ADMIN/REGISTRAR CONTROL: Enrollment steps, assessment of
// fees, payment status, and registrar contact info are
// maintained by the Registrar / Admin. Students have
// read-only access via the Enrollment page.
//
// Returns the single enrollment record for this student's
// current term (academicYear + semester). One document per
// student per term is expected; if there are duplicates the
// most recently inserted one wins.
export async function getEnrollment(
  studentUsername: string,
  branch: Branch,
  currentTerm: { academicYear: string; semester: string }
): Promise<MongoEnrollment | null> {
  const col = await getCollection<MongoEnrollment>('enrollments')
  return col.findOne({
    studentUsername,
    branch,
    academicYear: currentTerm.academicYear,
    semester: currentTerm.semester,
  })
}


// Returns active announcements for the branch, sorted newest first.
// Filters out expired announcements (expiryDate < now).
export function activeAnnouncementFilter(branch: Branch) {
  return {
    branch,
    $or: [
      { expiryDate: null },
      { expiryDate: { $gte: new Date() } },
    ],
  }
}

export async function getAnnouncements(branch: Branch): Promise<MongoAnnouncement[]> {
  const col = await getCollection<MongoAnnouncement>('announcements')
  return col.find(activeAnnouncementFilter(branch), {
    projection: { 'image.bytes': 0 },
  }).sort({ postedDate: -1 }).toArray()
}
