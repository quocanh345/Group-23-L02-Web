import { Prisma, type User } from '../../generated/prisma/client.js'
import prisma from '../../lib/prisma.js'
import { EmailTakenError, UserNotFoundError } from './user.errors.js'

const safeUserSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.UserSelect

// Thêm session_version để tạo JWT. Không trả trường này ra API.
const userWithSessionSelect = {
  ...safeUserSelect,
  sessionVersion: true,
} satisfies Prisma.UserSelect

export type SafeUser = Omit<
  User,
  'passwordHash' | 'googleId' | 'sessionVersion'
>

export type UserWithSession = SafeUser & { sessionVersion: number }

// Dữ liệu authenticate cần để kiểm tra một phiên còn hiệu lực
export type SessionState = Pick<User, 'role' | 'status' | 'sessionVersion'>

type CreateUserData = {
  email: string
  fullName: string
  passwordHash?: string
  googleId?: string
}

type FindUsersOptions = {
  page: number
  pageSize: number
  q?: string
  role?: SafeUser['role']
  status?: SafeUser['status']
  sort: 'createdAt' | '-createdAt'
}

export type UpdatePasswordResult =
  | { kind: 'ok'; role: SafeUser['role']; sessionVersion: number }
  | { kind: 'not_found' }
  | { kind: 'locked' }
  | { kind: 'changed' }

export type AdminUserMutationResult =
  | { kind: 'ok'; user: SafeUser }
  // Người thao tác vừa bị khóa (hoặc bị xóa) bởi một admin khác
  | { kind: 'actor_locked' }
  // Người thao tác vừa bị hạ xuống người học
  | { kind: 'actor_not_admin' }
  | { kind: 'not_found' }
  | { kind: 'last_admin' }

export type UpdateStatusResult = AdminUserMutationResult
export type UpdateRoleResult = AdminUserMutationResult

export class UserRepository {
  async findById(id: number): Promise<SafeUser | null> {
    return await prisma.user.findUnique({
      where: { id },
      select: safeUserSelect,
    })
  }

  async findSessionState(id: number): Promise<SessionState | null> {
    return await prisma.user.findUnique({
      where: { id },
      select: { role: true, status: true, sessionVersion: true },
    })
  }

  async findPasswordById(
    id: number,
  ): Promise<{ passwordHash: string | null } | null> {
    return await prisma.user.findUnique({
      where: { id },
      select: {
        passwordHash: true,
      },
    })
  }

  // Đổi mật khẩu và tăng session_version trong một giao dịch để thu hồi mọi
  // phiên đang mở trên thiết bị khác. Khóa dòng người dùng trước để kiểm tra
  // tài khoản chưa bị khóa và mật khẩu chưa bị đổi ở một yêu cầu song song.
  async updatePasswordIfUnchanged(
    id: number,
    currentHash: string,
    newHash: string,
  ): Promise<UpdatePasswordResult> {
    return await prisma.$transaction(
      async (tx): Promise<UpdatePasswordResult> => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`

        const current = await tx.user.findUnique({
          where: { id },
          select: { passwordHash: true, status: true },
        })

        if (!current) {
          return { kind: 'not_found' }
        }

        if (current.status === 'locked') {
          return { kind: 'locked' }
        }

        if (current.passwordHash !== currentHash) {
          return { kind: 'changed' }
        }

        const updated = await tx.user.update({
          where: { id },
          data: {
            passwordHash: newHash,
            sessionVersion: { increment: 1 },
          },
          select: { role: true, sessionVersion: true },
        })

        return {
          kind: 'ok',
          role: updated.role,
          sessionVersion: updated.sessionVersion,
        }
      },
    )
  }

  async create(data: CreateUserData): Promise<UserWithSession> {
    try {
      return await prisma.user.create({
        data,
        select: userWithSessionSelect,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new EmailTakenError()
        }
      }
      throw error
    }
  }

  async update(
    id: number,
    data: Partial<Omit<User, 'id' | 'createdAt' | 'role'>>,
  ): Promise<SafeUser> {
    try {
      return await prisma.user.update({
        where: { id },
        data,
        select: safeUserSelect,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new EmailTakenError()
        }
        if (error.code === 'P2025') {
          throw new UserNotFoundError()
        }
      }
      throw error
    }
  }

  async delete(id: number): Promise<SafeUser> {
    try {
      return await prisma.user.delete({
        where: { id },
        select: safeUserSelect,
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new UserNotFoundError()
        }
      }
      throw error
    }
  }

  async findByEmail(email: string): Promise<SafeUser | null> {
    // dùng cho kiểm tra đăng kí
    return await prisma.user.findUnique({
      where: { email },
      select: safeUserSelect,
    })
  }

  async findByEmailWithPassword(
    email: string,
  ): Promise<(UserWithSession & { passwordHash: string | null }) | null> {
    // dùng cho đăng nhập để kiểm tra mật khẩu
    return await prisma.user.findUnique({
      where: { email },
      select: { ...userWithSessionSelect, passwordHash: true },
    })
  }

  async findByGoogleId(googleId: string): Promise<UserWithSession | null> {
    // dùng cho đăng nhập bằng Google
    return await prisma.user.findUnique({
      where: { googleId },
      select: userWithSessionSelect,
    })
  }

  async findByEmailWithGoogleId(
    email: string,
  ): Promise<(UserWithSession & { googleId: string | null }) | null> {
    // dùng để gộp đăng nhập Google vào tài khoản có sẵn cùng email
    return await prisma.user.findUnique({
      where: { email },
      select: { ...userWithSessionSelect, googleId: true },
    })
  }

  // Gắn tài khoản Google vào tài khoản chưa liên kết. Trả null nếu tài khoản
  // vừa được liên kết ở request khác, hoặc tài khoản Google đã gắn với người khác.
  async linkGoogleId(
    id: number,
    googleId: string,
  ): Promise<UserWithSession | null> {
    try {
      const result = await prisma.user.updateMany({
        where: { id, googleId: null },
        data: { googleId },
      })

      if (result.count !== 1) {
        return null
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null
      }
      throw error
    }

    return await prisma.user.findUnique({
      where: { id },
      select: userWithSessionSelect,
    })
  }

  async findAll(
    options: FindUsersOptions,
  ): Promise<{ users: SafeUser[]; total: number }> {
    const { page, pageSize, q, role, status, sort } = options

    const where: Prisma.UserWhereInput = {}

    if (role) {
      where.role = role
    }

    if (status) {
      where.status = status
    }

    if (q) {
      where.OR = [
        {
          email: {
            contains: q,
            mode: 'insensitive',
          },
        },
        {
          fullName: {
            contains: q,
            mode: 'insensitive',
          },
        },
      ]
    }

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: safeUserSelect,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [
          { createdAt: sort === 'createdAt' ? 'asc' : 'desc' },
          { id: 'asc' },
        ],
      }),

      prisma.user.count({ where }),
    ])

    return { users, total }
  }

  // Đổi vai trò tài khoản trong một giao dịch, khóa (FOR UPDATE) mọi admin
  // đang hoạt động giống updateStatus để hai admin không thể đồng thời hạ
  // quyền lẫn nhau làm hệ thống mất admin hoạt động cuối cùng.
  async updateRole(
    actorId: number,
    targetId: number,
    role: SafeUser['role'],
  ): Promise<UpdateRoleResult> {
    return await prisma.$transaction(async (tx): Promise<UpdateRoleResult> => {
      const activeAdmins = await tx.$queryRaw<{ id: number }[]>`
          SELECT id FROM users
          WHERE role = 'admin' AND status = 'active'
          ORDER BY id
          FOR UPDATE
        `
      const activeAdminIds = activeAdmins.map((row) => row.id)

      if (!activeAdminIds.includes(actorId)) {
        const actor = await tx.user.findUnique({
          where: { id: actorId },
          select: { status: true },
        })

        return {
          kind:
            !actor || actor.status === 'locked'
              ? 'actor_locked'
              : 'actor_not_admin',
        }
      }

      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: { role: true, status: true },
      })

      if (!target) {
        return { kind: 'not_found' }
      }

      if (target.role === role) {
        const user = await tx.user.findUniqueOrThrow({
          where: { id: targetId },
          select: safeUserSelect,
        })

        return { kind: 'ok', user }
      }

      const remainingAdmins = activeAdminIds.filter((id) => id !== targetId)

      if (
        role !== 'admin' &&
        target.role === 'admin' &&
        target.status === 'active' &&
        remainingAdmins.length === 0
      ) {
        return { kind: 'last_admin' }
      }

      const user = await tx.user.update({
        where: { id: targetId },
        data: { role },
        select: safeUserSelect,
      })

      return { kind: 'ok', user }
    })
  }

  // Khóa hoặc mở khóa tài khoản. Chạy trong một transaction:
  // - Khóa (FOR UPDATE) mọi dòng admin đang hoạt động, nên hai admin đổi trạng
  //   thái cùng lúc phải chờ nhau. Người chờ sau đọc lại dữ liệu mới, ví dụ
  //   thấy mình vừa bị khóa thì dừng. Nhờ vậy luôn còn ít nhất một admin hoạt động.
  // - Khóa: đổi trạng thái và tăng session_version cùng lúc để thu hồi mọi phiên.
  // - Mở khóa: chỉ đổi trạng thái. session_version giữ nguyên nên phiên cũ
  //   không dùng lại được, người dùng phải đăng nhập lại.
  async updateStatus(
    actorId: number,
    targetId: number,
    status: SafeUser['status'],
  ): Promise<UpdateStatusResult> {
    return await prisma.$transaction(
      async (tx): Promise<UpdateStatusResult> => {
        const activeAdmins = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM users
        WHERE role = 'admin' AND status = 'active'
        ORDER BY id
        FOR UPDATE
      `
        const activeAdminIds = activeAdmins.map((row) => row.id)

        if (!activeAdminIds.includes(actorId)) {
          const actor = await tx.user.findUnique({
            where: { id: actorId },
            select: { status: true },
          })

          return {
            kind:
              !actor || actor.status === 'locked'
                ? 'actor_locked'
                : 'actor_not_admin',
          }
        }

        const target = await tx.user.findUnique({
          where: { id: targetId },
          select: { role: true, status: true },
        })

        if (!target) {
          return { kind: 'not_found' }
        }

        // Đã đúng trạng thái: không tăng session_version thêm lần nữa
        if (target.status === status) {
          const user = await tx.user.findUniqueOrThrow({
            where: { id: targetId },
            select: safeUserSelect,
          })

          return { kind: 'ok', user }
        }

        const remainingAdmins = activeAdminIds.filter((id) => id !== targetId)

        if (
          status === 'locked' &&
          target.role === 'admin' &&
          remainingAdmins.length === 0
        ) {
          return { kind: 'last_admin' }
        }

        const user = await tx.user.update({
          where: { id: targetId },
          data:
            status === 'locked'
              ? { status, sessionVersion: { increment: 1 } }
              : { status },
          select: safeUserSelect,
        })

        return { kind: 'ok', user }
      },
    )
  }
}
