import { MongoClient } from 'mongodb'

const { MONGODB_URI: uri, MONGODB_DB: dbName } = process.env
if (!uri || !dbName) throw new Error('Set MONGODB_URI and MONGODB_DB to the target database.')

const indexes = {
  announcement_reads: [{ branch: 1, username: 1, announcementId: 1 }],
  attendance: [{ branch: 1, sectionKey: 1, date: -1 }],
  notifications: [
    { branch: 1, studentUsername: 1, createdAt: -1 },
    { branch: 1, fromUsername: 1, createdAt: -1, title: 1 },
  ],
  subjects: [{ branch: 1, studentUsername: 1, code: 1, academicYear: 1, semester: 1 }],
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 })
try {
  const db = client.db(dbName)
  for (const [collection, keys] of Object.entries(indexes)) {
    const names = await db.collection(collection).createIndexes(keys.map((key) => ({ key })))
    console.log(`${collection}: ${names.join(', ')}`)
  }
} finally {
  await client.close()
}
