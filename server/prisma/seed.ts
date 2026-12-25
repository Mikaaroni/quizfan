import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash('admin123', 10);
  const hostPassword = await bcrypt.hash('host123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@quizpulse.dev' },
    update: {},
    create: {
      email: 'admin@quizpulse.dev',
      passwordHash: adminPassword,
      displayName: 'Platform Admin',
      role: 'ADMIN',
    },
  });

  const host = await prisma.user.upsert({
    where: { email: 'host@quizpulse.dev' },
    update: {},
    create: {
      email: 'host@quizpulse.dev',
      passwordHash: hostPassword,
      displayName: 'Demo Host',
      role: 'HOST',
    },
  });

  const existingQuiz = await prisma.quiz.findFirst({
    where: { ownerId: host.id, title: 'Science & Tech Showcase' },
  });

  if (!existingQuiz) {
    await prisma.quiz.create({
      data: {
        ownerId: host.id,
        title: 'Science & Tech Showcase',
        description: 'A multi-format interactive quiz showcasing all 6 question types.',
        category: 'Science & Tech',
        isPublished: true,
        questions: {
          create: [
            {
              orderIndex: 0,
              type: 'MCQ_SINGLE',
              title: 'Which protocol enables full-duplex real-time communication over a single TCP connection?',
              timeLimitSec: 20,
              points: 1000,
              explanation: 'WebSockets provide persistent full-duplex communication channels over a single TCP connection.',
              options: {
                create: [
                  { orderIndex: 0, text: 'HTTP/1.0', color: '#E21B3C', isCorrect: false },
                  { orderIndex: 1, text: 'WebSocket', color: '#1368CE', isCorrect: true },
                  { orderIndex: 2, text: 'FTP', color: '#D89E00', isCorrect: false },
                  { orderIndex: 3, text: 'SMTP', color: '#26890C', isCorrect: false },
                ],
              },
            },
            {
              orderIndex: 1,
              type: 'MCQ_MULTI',
              title: 'Which of the following are statically typed programming languages? (Select all that apply)',
              timeLimitSec: 25,
              points: 1200,
              explanation: 'TypeScript and Rust use static type systems, whereas Python and Ruby are dynamically typed.',
              options: {
                create: [
                  { orderIndex: 0, text: 'TypeScript', color: '#E21B3C', isCorrect: true },
                  { orderIndex: 1, text: 'Python', color: '#1368CE', isCorrect: false },
                  { orderIndex: 2, text: 'Rust', color: '#D89E00', isCorrect: true },
                  { orderIndex: 3, text: 'Ruby', color: '#26890C', isCorrect: false },
                ],
              },
            },
            {
              orderIndex: 2,
              type: 'TRUE_FALSE',
              title: 'True or False: In a server-authoritative game, the client browser should compute the final score.',
              timeLimitSec: 15,
              points: 1000,
              explanation: 'False! Never trust the client browser; the server must validate answers and calculate scores.',
              options: {
                create: [
                  { orderIndex: 0, text: 'True', color: '#1368CE', isCorrect: false },
                  { orderIndex: 1, text: 'False', color: '#E21B3C', isCorrect: true },
                ],
              },
            },
            {
              orderIndex: 3,
              type: 'SHORT_ANSWER',
              title: 'What does "DOM" stand for in web development?',
              timeLimitSec: 25,
              points: 1000,
              explanation: 'DOM stands for Document Object Model.',
              acceptedAnswers: JSON.stringify(['Document Object Model', 'document object model']),
            },
            {
              orderIndex: 4,
              type: 'IMAGE',
              title: 'Identify this famous astronomical observatory:',
              mediaUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/HST-SM4.jpeg/640px-HST-SM4.jpeg',
              mediaType: 'IMAGE',
              timeLimitSec: 20,
              points: 1000,
              explanation: 'That is the Hubble Space Telescope orbiting Earth.',
              options: {
                create: [
                  { orderIndex: 0, text: 'James Webb Space Telescope', color: '#E21B3C', isCorrect: false },
                  { orderIndex: 1, text: 'Hubble Space Telescope', color: '#1368CE', isCorrect: true },
                  { orderIndex: 2, text: 'Chandra X-ray Observatory', color: '#D89E00', isCorrect: false },
                  { orderIndex: 3, text: 'Kepler Space Telescope', color: '#26890C', isCorrect: false },
                ],
              },
            },
          ],
        },
      },
    });
  }

  console.log('Seeded users:', { admin: admin.email, host: host.email });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
