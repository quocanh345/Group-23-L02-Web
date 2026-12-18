// Nạp dữ liệu cho buổi demo. Chạy: npm run demo:seed (trong backend/)
// Chạy lại bao nhiêu lần cũng ra đúng một bộ dữ liệu như lúc đầu.
//
// Chỉ đụng tới tài khoản demo: mỗi lần chạy xóa toàn bộ môn, đề, câu hỏi, lượt làm
// bài và lượt AI của tài khoản này rồi tạo lại. Dữ liệu của tài khoản khác giữ nguyên.
//
// Giống seed.ts: script chạy một lần, không đi qua request nên gọi prisma trực tiếp.
import prisma from '../src/lib/prisma.js'
import bcrypt from 'bcryptjs'

const DEMO_EMAIL = 'demo@example.com'
const DEMO_PASSWORD = 'Demo@345'
const DEMO_NAME = 'Nguyễn Minh Anh'

const DAY_MS = 24 * 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

type Difficulty = 'easy' | 'medium' | 'hard'

type DemoQuestion = {
  content: string
  options: string[]
  correct: number // vị trí đáp án đúng trong options, tính từ 0
  explanation: string
  topic: string
  difficulty: Difficulty
}

type DemoSubject = {
  name: string
  description: string
  questions: DemoQuestion[]
}

// ---------- Nội dung: 3 môn, mỗi môn 12 câu ----------

const subjects: DemoSubject[] = [
  {
    name: 'Mạng máy tính',
    description: 'Mô hình OSI, TCP/IP, địa chỉ IP và các dịch vụ mạng cơ bản.',
    questions: [
      {
        content:
          'Trong mô hình OSI, tầng nào chịu trách nhiệm định tuyến gói tin giữa các mạng?',
        options: [
          'Tầng Liên kết dữ liệu',
          'Tầng Mạng',
          'Tầng Giao vận',
          'Tầng Phiên',
        ],
        correct: 1,
        explanation:
          'Tầng Mạng (tầng 3) chọn đường đi cho gói tin dựa trên địa chỉ IP.',
        topic: 'OSI',
        difficulty: 'easy',
      },
      {
        content: 'Mô hình TCP/IP (theo cách chia phổ biến) gồm bao nhiêu tầng?',
        options: ['3', '4', '5', '7'],
        correct: 1,
        explanation:
          'Gồm 4 tầng: Truy cập mạng, Internet, Giao vận và Ứng dụng.',
        topic: 'OSI',
        difficulty: 'easy',
      },
      {
        content: 'Điểm khác biệt chính giữa TCP và UDP là gì?',
        options: [
          'UDP kiểm soát tắc nghẽn còn TCP thì không',
          'TCP hướng kết nối và đảm bảo thứ tự gói tin, UDP thì không',
          'UDP chỉ dùng được trong mạng LAN',
          'TCP không dùng số hiệu cổng',
        ],
        correct: 1,
        explanation:
          'TCP thiết lập kết nối, đánh số thứ tự và gửi lại gói bị mất. UDP gửi thẳng, không đảm bảo.',
        topic: 'TCP/UDP',
        difficulty: 'easy',
      },
      {
        content: 'Ứng dụng nào sau đây thường dùng UDP?',
        options: [
          'Gửi email qua SMTP',
          'Đăng nhập từ xa qua SSH',
          'Gọi video trực tuyến',
          'Tải tệp qua FTP',
        ],
        correct: 2,
        explanation:
          'Gọi video chấp nhận mất vài gói tin để đổi lấy độ trễ thấp, nên hợp với UDP.',
        topic: 'TCP/UDP',
        difficulty: 'medium',
      },
      {
        content:
          'Khi đóng kết nối TCP theo cách thông thường, mỗi bên gửi cờ nào?',
        options: ['SYN', 'FIN', 'URG', 'PSH'],
        correct: 1,
        explanation:
          'Mỗi bên gửi FIN để báo đã gửi xong và chờ bên kia trả lời ACK.',
        topic: 'TCP/UDP',
        difficulty: 'medium',
      },
      {
        content: 'Địa chỉ nào sau đây là địa chỉ IP riêng (private)?',
        options: ['8.8.8.8', '172.16.5.4', '203.162.4.1', '1.1.1.1'],
        correct: 1,
        explanation:
          'Các dải riêng là 10.0.0.0/8, 172.16.0.0/12 và 192.168.0.0/16. 172.16.5.4 thuộc dải thứ hai.',
        topic: 'IP',
        difficulty: 'easy',
      },
      {
        content: 'Mạng 10.0.0.0/30 có bao nhiêu địa chỉ dùng được cho máy?',
        options: ['1', '2', '4', '6'],
        correct: 1,
        explanation:
          '/30 còn 2 bit cho máy: 2^2 = 4 địa chỉ, trừ địa chỉ mạng và broadcast còn 2.',
        topic: 'IP',
        difficulty: 'medium',
      },
      {
        content: 'Địa chỉ broadcast của mạng 192.168.10.0/24 là gì?',
        options: [
          '192.168.10.0',
          '192.168.10.1',
          '192.168.10.255',
          '192.168.255.255',
        ],
        correct: 2,
        explanation:
          'Broadcast là địa chỉ có toàn bộ phần máy bằng 1. Với /24 đó là 192.168.10.255.',
        topic: 'IP',
        difficulty: 'medium',
      },
      {
        content: 'Máy có địa chỉ 192.168.1.130/25 thuộc mạng nào?',
        options: [
          '192.168.1.0',
          '192.168.1.64',
          '192.168.1.128',
          '192.168.1.192',
        ],
        correct: 2,
        explanation:
          '/25 chia octet cuối thành 2 mạng: 0–127 và 128–255. 130 nằm trong mạng 192.168.1.128.',
        topic: 'IP',
        difficulty: 'hard',
      },
      {
        content:
          'Giao thức nào tự động cấp địa chỉ IP cho máy khi máy vào mạng?',
        options: ['DNS', 'DHCP', 'ARP', 'NAT'],
        correct: 1,
        explanation:
          'DHCP cấp địa chỉ IP, subnet mask, gateway và DNS cho máy khách.',
        topic: 'Ứng dụng',
        difficulty: 'easy',
      },
      {
        content: 'Cổng mặc định của SSH là bao nhiêu?',
        options: ['21', '22', '23', '25'],
        correct: 1,
        explanation: 'FTP dùng 21, SSH dùng 22, Telnet dùng 23, SMTP dùng 25.',
        topic: 'Ứng dụng',
        difficulty: 'easy',
      },
      {
        content:
          'Switch dùng thông tin nào để chuyển khung (frame) tới đúng cổng?',
        options: [
          'Địa chỉ IP đích',
          'Địa chỉ MAC đích',
          'Số hiệu cổng TCP',
          'Tên miền',
        ],
        correct: 1,
        explanation:
          'Switch làm việc ở tầng 2: học bảng địa chỉ MAC rồi chuyển khung theo MAC đích.',
        topic: 'Thiết bị mạng',
        difficulty: 'medium',
      },
    ],
  },
  {
    name: 'Cơ sở dữ liệu',
    description:
      'SQL, khóa, chuẩn hóa và giao dịch trong cơ sở dữ liệu quan hệ.',
    questions: [
      {
        content: 'Lệnh SQL nào dùng để lấy dữ liệu từ bảng?',
        options: ['INSERT', 'SELECT', 'UPDATE', 'DELETE'],
        correct: 1,
        explanation:
          'SELECT đọc dữ liệu. INSERT, UPDATE, DELETE dùng để thêm, sửa, xóa.',
        topic: 'SQL',
        difficulty: 'easy',
      },
      {
        content: 'Mệnh đề nào dùng để lọc các nhóm sau khi GROUP BY?',
        options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'],
        correct: 1,
        explanation:
          'WHERE lọc từng dòng trước khi gom nhóm, HAVING lọc các nhóm sau khi gom.',
        topic: 'SQL',
        difficulty: 'medium',
      },
      {
        content: 'LEFT JOIN trả về những dòng nào?',
        options: [
          'Chỉ các dòng khớp ở cả hai bảng',
          'Mọi dòng của bảng bên trái, kèm dòng khớp ở bảng bên phải (không khớp thì NULL)',
          'Mọi dòng của bảng bên phải',
          'Mọi cặp dòng của hai bảng (tích Descartes)',
        ],
        correct: 1,
        explanation:
          'LEFT JOIN giữ mọi dòng bên trái. Dòng nào không có cặp bên phải thì các cột bên phải là NULL.',
        topic: 'SQL',
        difficulty: 'medium',
      },
      {
        content: 'COUNT(*) khác COUNT(ten_cot) như thế nào?',
        options: [
          'Không khác nhau',
          'COUNT(*) đếm mọi dòng, COUNT(ten_cot) bỏ qua các dòng có ten_cot là NULL',
          'COUNT(ten_cot) đếm cả các giá trị NULL',
          'COUNT(*) chỉ đếm các dòng không trùng nhau',
        ],
        correct: 1,
        explanation:
          'COUNT(ten_cot) chỉ đếm giá trị khác NULL. Muốn đếm giá trị không trùng thì dùng COUNT(DISTINCT ten_cot).',
        topic: 'SQL',
        difficulty: 'hard',
      },
      {
        content: 'Khóa chính (primary key) phải thỏa điều kiện nào?',
        options: [
          'Được trùng nhưng không được NULL',
          'Không được trùng và không được NULL',
          'Không được trùng nhưng được NULL',
          'Chỉ được gồm đúng một cột',
        ],
        correct: 1,
        explanation:
          'Khóa chính xác định duy nhất mỗi dòng nên không trùng và không NULL. Khóa chính có thể gồm nhiều cột.',
        topic: 'Khóa',
        difficulty: 'easy',
      },
      {
        content: 'Khóa ngoại (foreign key) dùng để làm gì?',
        options: [
          'Tăng tốc mọi câu truy vấn',
          'Đảm bảo giá trị tham chiếu tới một dòng có thật ở bảng khác',
          'Mã hóa dữ liệu nhạy cảm',
          'Tự động sinh giá trị tăng dần',
        ],
        correct: 1,
        explanation:
          'Khóa ngoại giữ toàn vẹn tham chiếu: không thể trỏ tới một dòng không tồn tại.',
        topic: 'Khóa',
        difficulty: 'easy',
      },
      {
        content: 'ON DELETE CASCADE trên khóa ngoại có nghĩa là gì?',
        options: [
          'Không cho xóa dòng cha khi còn dòng con tham chiếu tới',
          'Xóa dòng cha thì các dòng con tham chiếu tới nó cũng bị xóa theo',
          'Xóa dòng cha thì khóa ngoại của các dòng con thành NULL',
          'Xóa toàn bộ bảng con',
        ],
        correct: 1,
        explanation:
          'CASCADE xóa dây chuyền. Đặt khóa ngoại thành NULL là ON DELETE SET NULL, cấm xóa là RESTRICT.',
        topic: 'Khóa',
        difficulty: 'medium',
      },
      {
        content: 'Một bảng đạt dạng chuẩn 1 (1NF) khi nào?',
        options: [
          'Mọi thuộc tính chỉ chứa giá trị nguyên tố (không đa trị, không nhóm lặp)',
          'Không có phụ thuộc bắc cầu',
          'Vế trái của mọi phụ thuộc hàm đều là siêu khóa',
          'Khóa chính chỉ gồm một cột',
        ],
        correct: 0,
        explanation:
          '1NF yêu cầu mỗi ô chỉ chứa một giá trị, ví dụ không lưu nhiều số điện thoại trong một cột.',
        topic: 'Chuẩn hóa',
        difficulty: 'medium',
      },
      {
        content:
          'Bảng đạt dạng chuẩn 2 (2NF) khi đã đạt 1NF và thỏa điều kiện nào?',
        options: [
          'Không có thuộc tính không khóa nào phụ thuộc một phần vào khóa chính',
          'Không có thuộc tính nào được NULL',
          'Mọi cột đều được đánh chỉ mục',
          'Không có hai dòng trùng nhau',
        ],
        correct: 0,
        explanation:
          'Với khóa chính gồm nhiều cột, mỗi thuộc tính không khóa phải phụ thuộc vào cả khóa, không chỉ một phần.',
        topic: 'Chuẩn hóa',
        difficulty: 'hard',
      },
      {
        content:
          'Bảng SinhVien(MaSV, TenSV, MaLop, TenLop) có MaSV là khóa chính, MaSV → MaLop và MaLop → TenLop. Bảng vi phạm dạng chuẩn nào?',
        options: ['1NF', '2NF', '3NF', 'Không vi phạm'],
        correct: 2,
        explanation:
          'TenLop phụ thuộc bắc cầu vào MaSV qua MaLop nên vi phạm 3NF. Cách sửa: tách bảng Lop(MaLop, TenLop).',
        topic: 'Chuẩn hóa',
        difficulty: 'hard',
      },
      {
        content: 'Chữ "A" trong tính chất ACID của giao dịch là gì?',
        options: [
          'Tính nguyên tử: giao dịch thực hiện trọn vẹn hoặc không thực hiện gì',
          'Tính sẵn sàng',
          'Tính xác thực',
          'Tính bất đồng bộ',
        ],
        correct: 0,
        explanation:
          'ACID gồm Atomicity (nguyên tử), Consistency (nhất quán), Isolation (cô lập), Durability (bền vững).',
        topic: 'Giao dịch',
        difficulty: 'easy',
      },
      {
        content: 'Lệnh nào hủy toàn bộ thay đổi của giao dịch đang chạy?',
        options: ['COMMIT', 'ROLLBACK', 'SAVE', 'BEGIN'],
        correct: 1,
        explanation:
          'ROLLBACK hủy các thay đổi chưa COMMIT. COMMIT thì ghi hẳn các thay đổi.',
        topic: 'Giao dịch',
        difficulty: 'easy',
      },
    ],
  },
  {
    name: 'Lập trình JavaScript',
    description:
      'Kiểu dữ liệu, phạm vi biến, hàm, mảng và lập trình bất đồng bộ.',
    questions: [
      {
        content: 'Kết quả của typeof null là gì?',
        options: ['"null"', '"undefined"', '"object"', '"number"'],
        correct: 2,
        explanation:
          'typeof null trả về "object". Đây là lỗi có từ phiên bản đầu của JavaScript và được giữ lại.',
        topic: 'Kiểu dữ liệu',
        difficulty: 'medium',
      },
      {
        content: 'Biểu thức 0.1 + 0.2 === 0.3 cho kết quả gì?',
        options: ['true', 'false', 'Lỗi cú pháp', 'undefined'],
        correct: 1,
        explanation:
          'Số thực lưu theo dấu phẩy động nên 0.1 + 0.2 = 0.30000000000000004, khác 0.3.',
        topic: 'Kiểu dữ liệu',
        difficulty: 'medium',
      },
      {
        content: 'Toán tử == khác === ở điểm nào?',
        options: [
          'Không khác nhau',
          '=== so sánh cả kiểu dữ liệu, còn == có thể ép kiểu trước khi so sánh',
          '== so sánh cả kiểu dữ liệu, còn === thì không',
          '=== chỉ dùng được cho chuỗi',
        ],
        correct: 1,
        explanation:
          'Ví dụ 1 == "1" là true vì bị ép kiểu, còn 1 === "1" là false.',
        topic: 'Kiểu dữ liệu',
        difficulty: 'easy',
      },
      {
        content: 'Với biến khai báo bằng const, phát biểu nào đúng?',
        options: [
          'Không gán lại được, nhưng nếu là object thì vẫn sửa được thuộc tính bên trong',
          'Không sửa được gì, kể cả thuộc tính bên trong object',
          'Gán lại được trong cùng phạm vi',
          'Luôn là biến toàn cục',
        ],
        correct: 0,
        explanation:
          'const chỉ cấm gán lại biến. Object mà biến trỏ tới vẫn sửa được, muốn cấm thì dùng Object.freeze.',
        topic: 'Biến và phạm vi',
        difficulty: 'easy',
      },
      {
        content:
          'Đoạn code for (var i = 0; i < 3; i++) { setTimeout(() => console.log(i)) } in ra gì?',
        options: ['0 1 2', '3 3 3', '0 0 0', 'Báo lỗi'],
        correct: 1,
        explanation:
          'var có phạm vi hàm nên 3 callback dùng chung một biến i, lúc chạy thì i đã bằng 3. Đổi sang let sẽ in 0 1 2.',
        topic: 'Biến và phạm vi',
        difficulty: 'hard',
      },
      {
        content: 'Arrow function khác function thông thường ở điểm nào?',
        options: [
          'Không có this riêng mà dùng this của phạm vi bên ngoài',
          'Luôn chạy bất đồng bộ',
          'Không nhận được tham số',
          'Luôn trả về undefined',
        ],
        correct: 0,
        explanation:
          'Arrow function lấy this từ nơi nó được viết, nên hay dùng làm callback bên trong method.',
        topic: 'Hàm',
        difficulty: 'medium',
      },
      {
        content: '[1, 2, 3].map((x) => x * 2) trả về gì?',
        options: ['[2, 4, 6]', '12', '[1, 2, 3]', 'undefined'],
        correct: 0,
        explanation:
          'map tạo mảng mới, mỗi phần tử là kết quả của hàm truyền vào. Mảng gốc không đổi.',
        topic: 'Mảng',
        difficulty: 'easy',
      },
      {
        content:
          'Phương thức nào trả về mảng mới chỉ gồm các phần tử thỏa điều kiện?',
        options: ['forEach', 'filter', 'find', 'some'],
        correct: 1,
        explanation:
          'filter trả về mảng mới. find trả về phần tử đầu tiên thỏa, some trả về true/false, forEach không trả gì.',
        topic: 'Mảng',
        difficulty: 'easy',
      },
      {
        content: '[1, 2, 3].reduce((sum, x) => sum + x, 0) cho kết quả gì?',
        options: ['0', '6', '[1, 2, 3]', '"123"'],
        correct: 1,
        explanation: 'reduce cộng dồn từ giá trị ban đầu 0: 0 + 1 + 2 + 3 = 6.',
        topic: 'Mảng',
        difficulty: 'medium',
      },
      {
        content:
          "Đoạn code console.log('A'); setTimeout(() => console.log('B'), 0); Promise.resolve().then(() => console.log('C')); console.log('D') in ra theo thứ tự nào?",
        options: ['A B C D', 'A D C B', 'A D B C', 'A C D B'],
        correct: 1,
        explanation:
          'Code đồng bộ chạy trước (A, D). Sau đó tới microtask của Promise (C), cuối cùng mới tới callback của setTimeout (B).',
        topic: 'Bất đồng bộ',
        difficulty: 'hard',
      },
      {
        content:
          'Trong một script thông thường (không phải module), từ khóa await dùng được ở đâu?',
        options: [
          'Ở bất kỳ đâu',
          'Bên trong hàm async',
          'Bên trong vòng lặp for',
          'Bên trong khối try',
        ],
        correct: 1,
        explanation:
          'await chỉ dùng trong hàm async. Riêng ES module cho phép await ở cấp ngoài cùng (top-level await).',
        topic: 'Bất đồng bộ',
        difficulty: 'medium',
      },
      {
        content: 'Promise.all([p1, p2]) bị reject khi nào?',
        options: [
          'Khi tất cả các promise đều reject',
          'Ngay khi có một promise bị reject',
          'Không bao giờ bị reject',
          'Khi promise cuối cùng trong mảng bị reject',
        ],
        correct: 1,
        explanation:
          'Promise.all reject ngay với lỗi của promise đầu tiên bị reject. Muốn chờ đủ mọi kết quả thì dùng Promise.allSettled.',
        topic: 'Bất đồng bộ',
        difficulty: 'medium',
      },
    ],
  },
]

// ---------- Đề: mỗi môn 2 đề ----------
// "basic" gồm 8 câu đầu, "full" gồm cả 12 câu. Số trong mảng là vị trí câu trong môn.
const BASIC = [0, 1, 2, 3, 4, 5, 6, 7]
const FULL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

type SetKey = 'basic' | 'full'

const sets: { key: SetKey; title: string; questions: number[] }[] = [
  { key: 'basic', title: 'Đề 1: Kiến thức cơ bản', questions: BASIC },
  { key: 'full', title: 'Đề tổng hợp', questions: FULL },
]

const SET_QUESTIONS: Record<SetKey, number[]> = { basic: BASIC, full: FULL }

type CreatedSubject = {
  questions: { id: number; correctOptionId: number; wrongOptionId: number }[]
  setIds: Record<SetKey, number>
}

// ---------- Lượt làm bài ----------
// Mỗi môn có một chủ đề hay sai (Mạng máy tính: IP, Cơ sở dữ liệu: Chuẩn hóa,
// JavaScript: Bất đồng bộ) để trang thống kê và danh sách câu hay sai có số liệu.
// wrong, blank là vị trí câu trong môn; các câu còn lại của đề trả lời đúng.
type DemoAttempt = {
  subject: number // vị trí môn trong mảng subjects
  set: SetKey
  mode: 'practice' | 'exam'
  timeLimitMin?: number // chỉ thi thử
  daysAgo: number
  hour: number // giờ bắt đầu trong ngày
  durationMin: number
  wrong: number[]
  blank?: number[]
}

const submittedAttempts: DemoAttempt[] = [
  // Mạng máy tính
  {
    subject: 0,
    set: 'basic',
    mode: 'practice',
    daysAgo: 12,
    hour: 20,
    durationMin: 9,
    wrong: [6, 7],
  },
  {
    subject: 0,
    set: 'full',
    mode: 'exam',
    timeLimitMin: 15,
    daysAgo: 9,
    hour: 21,
    durationMin: 13,
    wrong: [6, 8, 11],
    blank: [3],
  },
  {
    subject: 0,
    set: 'full',
    mode: 'exam',
    timeLimitMin: 15,
    daysAgo: 5,
    hour: 19,
    durationMin: 12,
    wrong: [6, 8],
  },
  {
    subject: 0,
    set: 'basic',
    mode: 'practice',
    daysAgo: 2,
    hour: 20,
    durationMin: 6,
    wrong: [7],
  },
  // Cơ sở dữ liệu
  {
    subject: 1,
    set: 'basic',
    mode: 'practice',
    daysAgo: 11,
    hour: 19,
    durationMin: 10,
    wrong: [3, 7],
  },
  {
    subject: 1,
    set: 'full',
    mode: 'exam',
    timeLimitMin: 20,
    daysAgo: 7,
    hour: 20,
    durationMin: 18,
    wrong: [6, 8, 9],
    blank: [3],
  },
  {
    subject: 1,
    set: 'full',
    mode: 'practice',
    daysAgo: 3,
    hour: 21,
    durationMin: 14,
    wrong: [8, 9],
  },
  // Lập trình JavaScript
  {
    subject: 2,
    set: 'basic',
    mode: 'practice',
    daysAgo: 13,
    hour: 20,
    durationMin: 11,
    wrong: [0, 1, 4, 6],
  },
  {
    subject: 2,
    set: 'full',
    mode: 'practice',
    daysAgo: 10,
    hour: 21,
    durationMin: 15,
    wrong: [4, 9, 11],
  },
  {
    subject: 2,
    set: 'full',
    mode: 'exam',
    timeLimitMin: 15,
    daysAgo: 6,
    hour: 19,
    durationMin: 14,
    wrong: [0, 4, 9],
    blank: [10],
  },
  {
    subject: 2,
    set: 'basic',
    mode: 'exam',
    timeLimitMin: 10,
    daysAgo: 1,
    hour: 20,
    durationMin: 7,
    wrong: [4],
  },
]

// Một lượt ôn tập đang làm dở (đã trả lời 3 câu đầu, câu thứ 3 sai) để demo "Làm tiếp"
const inProgressAttempt = {
  subject: 0,
  set: 'full' as SetKey,
  startedHoursAgo: 2,
  correct: [0, 1],
  wrong: [2],
}

// Thời điểm bắt đầu: lùi daysAgo ngày, đặt giờ cố định cho giống thật
function startTime(daysAgo: number, hour: number) {
  const date = new Date(Date.now() - daysAgo * DAY_MS)
  date.setHours(hour, 15, 0, 0)
  return date
}

// Cùng công thức với attempt.service: thang 10, làm tròn 2 chữ số
function scoreOf(correctCount: number, total: number) {
  return Math.round((correctCount * 1000) / total) / 100
}

async function main() {
  console.log('Đang nạp dữ liệu demo...')

  // ---------- 1. Tài khoản demo ----------
  // Luôn đặt lại mật khẩu và họ tên để chắc chắn đăng nhập được khi demo
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12)

  await prisma.$transaction(
    async (tx) => {
      const user = await tx.user.upsert({
        where: { email: DEMO_EMAIL },
        update: { passwordHash, fullName: DEMO_NAME, role: 'learner' },
        create: {
          email: DEMO_EMAIL,
          passwordHash,
          fullName: DEMO_NAME,
          role: 'learner',
        },
      })
      console.log(`Tài khoản demo: ${user.email} (id ${user.id})`)

      // ---------- 2. Xóa dữ liệu cũ của tài khoản demo ----------
      // Xóa môn thì câu hỏi, đề, lượt làm bài, câu trả lời tự xóa theo (onDelete: Cascade)
      const deletedSubjects = await tx.subject.deleteMany({
        where: { ownerId: user.id },
      })
      await tx.attempt.deleteMany({ where: { userId: user.id } })
      await tx.aiUsage.deleteMany({ where: { userId: user.id } })
      console.log(`Đã xóa ${deletedSubjects.count} môn cũ của tài khoản demo`)

      // ---------- 3. Môn, câu hỏi, đề ----------
      // Lùi ngày tạo về 2 tuần trước để khớp với các lượt làm bài bên dưới
      const createdAt = new Date(Date.now() - 15 * DAY_MS)

      // Lưu id vừa tạo để bước 4, 5 nối câu trả lời vào đúng câu, đúng đáp án
      const created: CreatedSubject[] = []

      for (const [index, subject] of subjects.entries()) {
        // Mỗi môn tạo sau môn trước 1 giờ để thứ tự "mới nhất" cố định
        const subjectCreatedAt = new Date(
          createdAt.getTime() + index * 60 * MINUTE_MS,
        )

        const row = await tx.subject.create({
          data: {
            ownerId: user.id,
            name: subject.name,
            description: subject.description,
            createdAt: subjectCreatedAt,
            questions: {
              create: subject.questions.map((q) => ({
                content: q.content,
                explanation: q.explanation,
                topic: q.topic,
                difficulty: q.difficulty,
                createdAt: subjectCreatedAt,
                answerOptions: {
                  create: q.options.map((option, optionIndex) => ({
                    content: option,
                    isCorrect: optionIndex === q.correct,
                    position: optionIndex + 1,
                  })),
                },
              })),
            },
          },
          include: {
            questions: {
              orderBy: { id: 'asc' },
              include: { answerOptions: { orderBy: { position: 'asc' } } },
            },
          },
        })

        const questions = row.questions.map((question) => {
          const correct = question.answerOptions.find((o) => o.isCorrect)
          const wrong = question.answerOptions.find((o) => !o.isCorrect)
          if (!correct || !wrong) throw new Error('Câu hỏi thiếu đáp án')
          return {
            id: question.id,
            correctOptionId: correct.id,
            wrongOptionId: wrong.id,
          }
        })

        const setIds = {} as Record<SetKey, number>
        for (const set of sets) {
          const createdSet = await tx.questionSet.create({
            data: {
              subjectId: row.id,
              title: `${subject.name} - ${set.title}`,
              type: 'manual',
              createdAt: subjectCreatedAt,
              setQuestions: {
                create: set.questions.map((questionIndex, position) => ({
                  questionId: questions[questionIndex].id,
                  position: position + 1,
                })),
              },
            },
          })
          setIds[set.key] = createdSet.id
        }

        created.push({ questions, setIds })
        console.log(
          `Môn: ${row.name} (id ${row.id}), ${questions.length} câu, ${sets.length} đề`,
        )
      }

      // ---------- 4. Lượt làm bài đã nộp ----------
      // Đã nộp thì mọi câu của đề đều có câu trả lời; câu bỏ trống lưu
      // selectedOptionId = null, isCorrect = false (giống khi nộp thật)
      for (const attempt of submittedAttempts) {
        const subject = created[attempt.subject]
        const setQuestions = SET_QUESTIONS[attempt.set]
        const wrong = new Set(attempt.wrong)
        const blank = new Set(attempt.blank ?? [])

        const answers = setQuestions.map((questionIndex) => {
          const question = subject.questions[questionIndex]
          if (blank.has(questionIndex)) {
            return {
              questionId: question.id,
              selectedOptionId: null,
              isCorrect: false,
            }
          }
          if (wrong.has(questionIndex)) {
            return {
              questionId: question.id,
              selectedOptionId: question.wrongOptionId,
              isCorrect: false,
            }
          }
          return {
            questionId: question.id,
            selectedOptionId: question.correctOptionId,
            isCorrect: true,
          }
        })

        const correctCount = answers.filter((a) => a.isCorrect).length
        const startedAt = startTime(attempt.daysAgo, attempt.hour)

        await tx.attempt.create({
          data: {
            userId: user.id,
            setId: subject.setIds[attempt.set],
            mode: attempt.mode,
            timeLimitSec:
              attempt.mode === 'exam'
                ? (attempt.timeLimitMin ?? 15) * 60
                : null,
            startedAt,
            submittedAt: new Date(
              startedAt.getTime() + attempt.durationMin * MINUTE_MS,
            ),
            score: scoreOf(correctCount, answers.length),
            answers: { create: answers },
          },
        })
      }
      console.log(`Đã tạo ${submittedAttempts.length} lượt làm bài đã nộp`)

      // ---------- 5. Lượt ôn tập đang làm dở ----------
      const subject = created[inProgressAttempt.subject]
      await tx.attempt.create({
        data: {
          userId: user.id,
          setId: subject.setIds[inProgressAttempt.set],
          mode: 'practice',
          startedAt: new Date(
            Date.now() - inProgressAttempt.startedHoursAgo * 60 * MINUTE_MS,
          ),
          answers: {
            create: [
              ...inProgressAttempt.correct.map((i) => ({
                questionId: subject.questions[i].id,
                selectedOptionId: subject.questions[i].correctOptionId,
                isCorrect: true,
              })),
              ...inProgressAttempt.wrong.map((i) => ({
                questionId: subject.questions[i].id,
                selectedOptionId: subject.questions[i].wrongOptionId,
                isCorrect: false,
              })),
            ],
          },
        },
      })
      console.log('Đã tạo 1 lượt ôn tập đang làm dở')
    },
    // Nhiều lệnh ghi trong một giao dịch: nới thời gian chờ mặc định (5 giây)
    { timeout: 30_000 },
  )

  console.log(`Xong. Đăng nhập bằng ${DEMO_EMAIL} / ${DEMO_PASSWORD}`)
}

main()
  .catch((error) => {
    console.error('Nạp dữ liệu demo thất bại:', error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
