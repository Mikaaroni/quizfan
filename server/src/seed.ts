import 'dotenv/config';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { COLLECTIONS, getDb } from './lib/firebase.js';

async function upsertUser(email: string, passwordHash: string, displayName: string, role: 'ADMIN' | 'HOST') {
  const db = getDb();
  const snap = await db.collection(COLLECTIONS.users).where('email', '==', email).limit(1).get();
  if (!snap.empty) {
    return snap.docs[0].data() as { id: string; email: string };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.collection(COLLECTIONS.users).doc(id).set({
    id,
    email,
    passwordHash,
    displayName,
    role,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });
  return { id, email };
}

async function main() {
  const db = getDb();
  const adminPassword = await bcrypt.hash('admin123', 10);
  const hostPassword = await bcrypt.hash('host123', 10);

  await upsertUser('admin@quizpulse.dev', adminPassword, 'Platform Admin', 'ADMIN');
  const host = await upsertUser('host@quizpulse.dev', hostPassword, 'Demo Host', 'HOST');

  const existingSnap = await db
    .collection(COLLECTIONS.quizzes)
    .where('ownerId', '==', host.id)
    .get();

  const alreadyExists = existingSnap.docs.some(
    (d) => d.data().title === 'Science & Tech Showcase'
  );

  if (!alreadyExists) {
    const quizId = crypto.randomUUID();
    const now = new Date().toISOString();
    const quizRef = db.collection(COLLECTIONS.quizzes).doc(quizId);

    await quizRef.set({
      id: quizId,
      ownerId: host.id,
      title: 'Science & Tech Showcase',
      description: 'A multi-format interactive quiz showcasing all 6 question types.',
      category: 'Science & Tech',
      coverImageUrl: null,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    });

    const sampleQuestions = [
      {
        orderIndex: 0,
        type: 'MCQ_SINGLE',
        title: 'Which protocol powers low-latency bidirectional real-time quiz rooms in this app?',
        mediaType: 'NONE',
        timeLimitSec: 20,
        points: 1000,
        explanation: 'Socket.IO provides WebSocket transport with automatic reconnection and rooms.',
        acceptedAnswers: [],
        options: [
          { orderIndex: 0, text: 'Socket.IO / WebSockets', color: '#1368CE', isCorrect: true },
          { orderIndex: 1, text: 'FTP', color: '#E21B3C', isCorrect: false },
          { orderIndex: 2, text: 'SMTP', color: '#D89E00', isCorrect: false },
          { orderIndex: 3, text: 'SNMP', color: '#26890C', isCorrect: false },
        ],
      },
      {
        orderIndex: 1,
        type: 'MCQ_MULTI',
        title: 'Select ALL languages that compile to JavaScript or run natively in browsers:',
        mediaType: 'NONE',
        timeLimitSec: 25,
        points: 1500,
        explanation: 'TypeScript compiles to JS, and WebAssembly runs alongside JS in modern browsers.',
        acceptedAnswers: [],
        options: [
          { orderIndex: 0, text: 'TypeScript', color: '#E21B3C', isCorrect: true },
          { orderIndex: 1, text: 'WebAssembly', color: '#1368CE', isCorrect: true },
          { orderIndex: 2, text: 'COBOL', color: '#D89E00', isCorrect: false },
          { orderIndex: 3, text: 'Assembly x86', color: '#26890C', isCorrect: false },
        ],
      },
      {
        orderIndex: 2,
        type: 'TRUE_FALSE',
        title: 'True or False: In a Host-Authoritative quiz, the server validates all timers and scores.',
        mediaType: 'NONE',
        timeLimitSec: 15,
        points: 1000,
        explanation: 'The server is the single source of truth so clients cannot spoof scores or timers.',
        acceptedAnswers: [],
        options: [
          { orderIndex: 0, text: 'True', color: '#1368CE', isCorrect: true },
          { orderIndex: 1, text: 'False', color: '#E21B3C', isCorrect: false },
        ],
      },
      {
        orderIndex: 3,
        type: 'SHORT_ANSWER',
        title: 'What does HTTP stand for? (Type the full 4-word phrase)',
        mediaType: 'NONE',
        timeLimitSec: 30,
        points: 1200,
        explanation: 'HTTP stands for Hypertext Transfer Protocol.',
        acceptedAnswers: ['Hypertext Transfer Protocol', 'hypertext transfer protocol'],
        options: [],
      },
    ];

    const batch = db.batch();
    for (const q of sampleQuestions) {
      const qId = crypto.randomUUID();
      batch.set(quizRef.collection(COLLECTIONS.questions).doc(qId), {
        id: qId,
        quizId,
        ...q,
        mediaUrl: null,
        options: q.options.map((o) => ({ ...o, id: crypto.randomUUID() })),
        createdAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();
  }

  console.log('Firestore seed complete: admin@quizpulse.dev / admin123, host@quizpulse.dev / host123');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
