import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getSupabase } from './lib/supabase.js';

async function upsertUser(
  email: string,
  passwordHash: string,
  displayName: string,
  role: 'ADMIN' | 'HOST'
) {
  const supabase = getSupabase();
  const normalized = email.toLowerCase();
  const { data: existing } = await supabase
    .from('users')
    .select('id, email')
    .eq('email', normalized)
    .maybeSingle();

  if (existing) return existing;

  const { data, error } = await supabase
    .from('users')
    .insert({
      email: normalized,
      password_hash: passwordHash,
      display_name: displayName,
      role,
      is_active: true,
    })
    .select('id, email')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

async function main() {
  const supabase = getSupabase();
  const adminPassword = await bcrypt.hash('admin123', 10);
  const hostPassword = await bcrypt.hash('host123', 10);

  await upsertUser('admin@quizpulse.dev', adminPassword, 'Platform Admin', 'ADMIN');
  const host = await upsertUser('host@quizpulse.dev', hostPassword, 'Demo Host', 'HOST');

  const { data: existingQuiz } = await supabase
    .from('quizzes')
    .select('id')
    .eq('owner_id', host.id)
    .eq('title', 'Science & Tech Showcase')
    .maybeSingle();

  if (!existingQuiz) {
    const { data: quiz, error: qErr } = await supabase
      .from('quizzes')
      .insert({
        owner_id: host.id,
        title: 'Science & Tech Showcase',
        description: 'A multi-format interactive quiz showcasing interactive question types.',
        category: 'Science & Tech',
        is_published: true,
      })
      .select('id')
      .single();

    if (qErr) throw new Error(qErr.message);

    const sampleQuestions = [
      {
        order_index: 0,
        type: 'MCQ_SINGLE',
        title: 'Which database & realtime platform powers QuizFun on Vercel?',
        media_type: 'NONE',
        time_limit_sec: 20,
        points: 1000,
        explanation: 'Supabase provides PostgreSQL, Storage, and Realtime Broadcast/Presence.',
        accepted_answers: [],
        options: [
          { order_index: 0, text: 'Supabase', color: '#1368CE', is_correct: true },
          { order_index: 1, text: 'FTP', color: '#E21B3C', is_correct: false },
          { order_index: 2, text: 'SMTP', color: '#D89E00', is_correct: false },
          { order_index: 3, text: 'SNMP', color: '#26890C', is_correct: false },
        ],
      },
      {
        order_index: 1,
        type: 'MCQ_MULTI',
        title: 'Select ALL languages that compile to JavaScript or run natively in browsers:',
        media_type: 'NONE',
        time_limit_sec: 25,
        points: 1500,
        explanation: 'TypeScript compiles to JS, and WebAssembly runs alongside JS in modern browsers.',
        accepted_answers: [],
        options: [
          { order_index: 0, text: 'TypeScript', color: '#E21B3C', is_correct: true },
          { order_index: 1, text: 'WebAssembly', color: '#1368CE', is_correct: true },
          { order_index: 2, text: 'COBOL', color: '#D89E00', is_correct: false },
          { order_index: 3, text: 'Assembly x86', color: '#26890C', is_correct: false },
        ],
      },
      {
        order_index: 2,
        type: 'TRUE_FALSE',
        title: 'True or False: In a Host-Authoritative quiz, the server validates all timers and scores.',
        media_type: 'NONE',
        time_limit_sec: 15,
        points: 1000,
        explanation: 'The server is the single source of truth so clients cannot spoof scores or timers.',
        accepted_answers: [],
        options: [
          { order_index: 0, text: 'True', color: '#1368CE', is_correct: true },
          { order_index: 1, text: 'False', color: '#E21B3C', is_correct: false },
        ],
      },
      {
        order_index: 3,
        type: 'SHORT_ANSWER',
        title: 'What does HTTP stand for? (Type the full 4-word phrase)',
        media_type: 'NONE',
        time_limit_sec: 30,
        points: 1200,
        explanation: 'HTTP stands for Hypertext Transfer Protocol.',
        accepted_answers: ['Hypertext Transfer Protocol', 'hypertext transfer protocol'],
        options: [],
      },
    ];

    for (const q of sampleQuestions) {
      const { options, ...qData } = q;
      const { data: createdQ, error: insQErr } = await supabase
        .from('questions')
        .insert({ quiz_id: quiz.id, ...qData })
        .select('id')
        .single();
      if (insQErr) throw new Error(insQErr.message);

      if (options.length > 0) {
        const { error: optErr } = await supabase
          .from('answer_options')
          .insert(options.map((o) => ({ question_id: createdQ.id, ...o })));
        if (optErr) throw new Error(optErr.message);
      }
    }
  }

  console.log('Supabase seed complete: admin@quizpulse.dev / admin123, host@quizpulse.dev / host123');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
