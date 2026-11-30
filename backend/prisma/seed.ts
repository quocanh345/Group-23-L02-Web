// Đổ dữ liệu mẫu cho môi trường dev. Chạy: npm run prisma:seed
// Chạy lại nhiều lần vẫn ra đúng một bộ dữ liệu, không lỗi trùng.
//
// Seed là script chạy một lần, không đi qua request nên được gọi prisma trực tiếp
// (không qua repository). Không dùng UserRepository vì nó cố ý không cho đặt role.
import prisma from '../src/lib/prisma.js'
import bcrypt from 'bcryptjs'

const ADMIN_EMAIL = 'admin@example.com'
const ADMIN_PASSWORD = 'Admin@345'
const LEARNER_EMAIL = 'learner@example.com'
const LEARNER_PASSWORD = 'Learner@345'

const SUBJECT_NAME = 'Mạng máy tính'
const SET_TITLE = 'Đề ôn tập Mạng máy tính số 1'

type SeedQuestion = {
  content: string
  options: string[]
  correct: number // vị trí đáp án đúng trong options, tính từ 0
  explanation: string
  topic: string
  difficulty: 'easy' | 'medium' | 'hard'
}

const questions: SeedQuestion[] = [
  {
    content: 'Mô hình OSI có bao nhiêu tầng?',
    options: ['5', '6', '7', '8'],
    correct: 2,
    explanation:
      'OSI gồm 7 tầng: Vật lý, Liên kết dữ liệu, Mạng, Giao vận, Phiên, Trình diễn, Ứng dụng.',
    topic: 'OSI',
    difficulty: 'easy',
  },
  {
    content:
      'Giao thức nào hoạt động ở tầng Giao vận và đảm bảo truyền tin cậy?',
    options: ['UDP', 'TCP', 'IP', 'ICMP'],
    correct: 1,
    explanation:
      'TCP có bắt tay 3 bước, đánh số thứ tự và gửi lại gói bị mất nên truyền tin cậy.',
    topic: 'TCP',
    difficulty: 'easy',
  },
  {
    content: 'Cổng mặc định của giao thức HTTPS là bao nhiêu?',
    options: ['80', '21', '443', '8080'],
    correct: 2,
    explanation: 'HTTP dùng cổng 80, HTTPS dùng cổng 443.',
    topic: 'Ứng dụng',
    difficulty: 'easy',
  },
  {
    content: 'Dịch vụ DNS dùng để làm gì?',
    options: [
      'Cấp phát địa chỉ IP tự động',
      'Phân giải tên miền thành địa chỉ IP',
      'Mã hóa dữ liệu truyền đi',
      'Định tuyến gói tin giữa các mạng',
    ],
    correct: 1,
    explanation: 'DNS đổi tên miền như example.com thành địa chỉ IP.',
    topic: 'Ứng dụng',
    difficulty: 'easy',
  },
  {
    content: 'Địa chỉ IPv4 có độ dài bao nhiêu bit?',
    options: ['16', '32', '64', '128'],
    correct: 1,
    explanation: 'IPv4 dài 32 bit, IPv6 dài 128 bit.',
    topic: 'IP',
    difficulty: 'easy',
  },
  {
    content: 'Subnet mask /24 tương ứng với giá trị nào?',
    options: ['255.0.0.0', '255.255.0.0', '255.255.255.0', '255.255.255.128'],
    correct: 2,
    explanation: '/24 nghĩa là 24 bit đầu bằng 1, tức 255.255.255.0.',
    topic: 'IP',
    difficulty: 'medium',
  },
  {
    content: 'Thiết bị nào hoạt động chủ yếu ở tầng Mạng (tầng 3)?',
    options: ['Hub', 'Switch', 'Router', 'Repeater'],
    correct: 2,
    explanation:
      'Router định tuyến theo địa chỉ IP (tầng 3). Switch làm việc với địa chỉ MAC (tầng 2).',
    topic: 'Thiết bị mạng',
    difficulty: 'medium',
  },
  {
    content: 'Giao thức ARP dùng để làm gì?',
    options: [
      'Tìm địa chỉ MAC từ địa chỉ IP',
      'Tìm địa chỉ IP từ tên miền',
      'Kiểm tra kết nối giữa hai máy',
      'Cấp phát địa chỉ IP',
    ],
    correct: 0,
    explanation:
      'ARP hỏi "ai đang giữ IP này?" để lấy địa chỉ MAC tương ứng trong mạng LAN.',
    topic: 'IP',
    difficulty: 'medium',
  },
  {
    content: 'Bắt tay 3 bước của TCP gồm các gói theo thứ tự nào?',
    options: [
      'SYN, ACK, FIN',
      'SYN, SYN-ACK, ACK',
      'ACK, SYN, SYN-ACK',
      'SYN, FIN, ACK',
    ],
    correct: 1,
    explanation: 'Máy khách gửi SYN, máy chủ đáp SYN-ACK, máy khách gửi ACK.',
    topic: 'TCP',
    difficulty: 'medium',
  },
  {
    content:
      'Mạng 192.168.1.0/26 có tối đa bao nhiêu địa chỉ dùng được cho máy?',
    options: ['30', '62', '64', '126'],
    correct: 1,
    explanation:
      '/26 còn 6 bit cho máy: 2^6 = 64 địa chỉ, trừ địa chỉ mạng và broadcast còn 62.',
    topic: 'IP',
    difficulty: 'hard',
  },
]

async function main() {
  console.log('Đang seed...')

  // ---------- 1. Tài khoản ----------
  // upsert: có email rồi thì giữ nguyên (update rỗng), chưa có thì tạo.
  // SQL: INSERT INTO users (...) VALUES (...) ON CONFLICT (email) DO NOTHING
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {},
    create: {
      email: ADMIN_EMAIL,
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
      fullName: 'Quản trị viên',
      role: 'admin',
    },
  })
  console.log(`Tài khoản admin: ${admin.email} (id ${admin.id})`)

  const learner = await prisma.user.upsert({
    where: { email: LEARNER_EMAIL },
    update: {},
    create: {
      email: LEARNER_EMAIL,
      passwordHash: await bcrypt.hash(LEARNER_PASSWORD, 12),
      fullName: 'Người học',
      role: 'learner',
    },
  })
  console.log(`Tài khoản learner: ${learner.email} (id ${learner.id})`)

  // ---------- 2. Xóa môn mẫu cũ ----------
  // Subject không có trường unique ngoài id nên không upsert được: xóa đi rồi tạo lại.
  // Câu hỏi, đáp án, đề của môn này tự bị xóa theo nhờ onDelete: Cascade.
  // SQL: DELETE FROM subjects WHERE owner_id = <learner.id> AND name = 'Mạng máy tính'
  const deleted = await prisma.subject.deleteMany({
    where: { ownerId: learner.id, name: SUBJECT_NAME },
  })
  console.log(`Đã xóa ${deleted.count} môn mẫu cũ`)

  // ---------- 3. Môn học kèm câu hỏi và đáp án ----------
  // Nested write: một lệnh ghi vào 3 bảng subjects, questions, answer_options.
  // Không cần ghi subjectId, questionId: Prisma tự điền khóa ngoại cho bản ghi con.
  // SQL: INSERT INTO subjects ... RETURNING id;
  //      INSERT INTO questions (subject_id, ...) VALUES (<id môn>, ...) ... (10 câu)
  //      INSERT INTO answer_options (question_id, ...) ... (4 đáp án mỗi câu)
  const subject = await prisma.subject.create({
    data: {
      ownerId: learner.id,
      name: SUBJECT_NAME,
      description: 'Môn mẫu để thử ôn tập và thi thử',
      questions: {
        create: questions.map((q) => ({
          content: q.content,
          explanation: q.explanation,
          topic: q.topic,
          difficulty: q.difficulty,
          answerOptions: {
            create: q.options.map((option, index) => ({
              content: option,
              isCorrect: index === q.correct,
              position: index + 1,
            })),
          },
        })),
      },
    },
    // Trả về kèm danh sách câu hỏi vừa tạo (cần id để nối vào đề ở bước 4).
    // SQL: SELECT * FROM questions WHERE subject_id = <id môn> ORDER BY id
    include: { questions: { orderBy: { id: 'asc' } } },
  })
  console.log(
    `Môn học: ${subject.name} (id ${subject.id}), ${subject.questions.length} câu hỏi`,
  )

  // ---------- 4. Đề gồm toàn bộ câu hỏi của môn ----------
  // Đề nối với câu hỏi qua bảng trung gian set_questions (setId, questionId, position).
  // SQL: INSERT INTO question_sets (subject_id, title, type) VALUES (...) RETURNING id;
  //      INSERT INTO set_questions (set_id, question_id, position) VALUES (...), (...) ...
  const questionSet = await prisma.questionSet.create({
    data: {
      subjectId: subject.id,
      title: SET_TITLE,
      type: 'manual',
      setQuestions: {
        create: subject.questions.map((question, index) => ({
          questionId: question.id,
          position: index + 1,
        })),
      },
    },
  })
  console.log(`Đề: ${questionSet.title} (id ${questionSet.id})`)

  console.log('Seed xong.')
}

main()
  .catch((error) => {
    console.error('Seed thất bại:', error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
