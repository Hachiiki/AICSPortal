import type { Collection } from 'mongodb'
import type { MongoSubject } from './types'

type GradeUpdateRow = {
  studentUsername?: string
  subjectCode?: string
  academicYear?: string
  semester?: string
  branch?: string
}

export function gradeUpdateRowKey({ studentUsername, subjectCode, academicYear, semester }: GradeUpdateRow) {
  return JSON.stringify([studentUsername, subjectCode, academicYear, semester])
}

export async function loadGradeUpdateRows(collection: Collection<MongoSubject>, branch: string, updates: GradeUpdateRow[]) {
  // Partial term keys may overlap other rows. Repeated edits need to see
  // earlier writes from the same request. Both use the sequential path.
  if (updates.length < 2 || updates.some((row) =>
    row.branch !== branch || !row.studentUsername || !row.subjectCode || !row.academicYear || !row.semester
  )) return null

  const keys = updates.map(gradeUpdateRowKey)
  if (new Set(keys).size !== keys.length) return null

  const rows = new Map<string, MongoSubject | null | undefined>(keys.map((key) => [key, null]))
  const batchSize = 100
  for (let offset = 0; offset < updates.length; offset += batchSize) {
    const filters = updates.slice(offset, offset + batchSize).map(({ studentUsername, subjectCode, academicYear, semester }) => ({
      studentUsername, code: subjectCode, academicYear, semester,
    }))
    const documents = await collection.find({ branch, $or: filters }).toArray()
    for (const document of documents) {
      const key = gradeUpdateRowKey({ ...document, subjectCode: document.code })
      // An ambiguous legacy record should follow the existing findOne path.
      if (rows.has(key)) rows.set(key, rows.get(key) === null ? document : undefined)
    }
  }
  return rows
}
