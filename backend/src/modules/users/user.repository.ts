import { Prisma, type User } from '../../generated/prisma/client.js'
import prisma from '../../lib/prisma.js'
import { EmailTakenError, UserNotFoundError } from './user.errors.js'

const safeUserSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect

export type SafeUser = Omit<User, 'passwordHash' | 'googleId'>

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
  sort: 'createdAt' | '-createdAt'
}

export class UserRepository {
  async findById(id: number): Promise<SafeUser | null> {
    return await prisma.user.findUnique({
      where: { id },
      select: safeUserSelect,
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

  async updatePasswordIfUnchanged(
    id: number,
    currentHash: string,
    newHash: string,
  ): Promise<boolean> {
    const result = await prisma.user.updateMany({
      where: {
        id,
        passwordHash: currentHash,
      },
      data: {
        passwordHash: newHash,
      },
    })

    return result.count === 1
  }

  async create(data: CreateUserData): Promise<SafeUser> {
    try {
      return await prisma.user.create({
        data,
        select: safeUserSelect,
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
  ): Promise<(SafeUser & { passwordHash: string | null }) | null> {
    // dùng cho đăng nhập để kiểm tra mật khẩu
    return await prisma.user.findUnique({
      where: { email },
      select: { ...safeUserSelect, passwordHash: true },
    })
  }

  async findByGoogleId(googleId: string): Promise<SafeUser | null> {
    // dùng cho đăng nhập bằng Google
    return await prisma.user.findUnique({
      where: { googleId },
      select: safeUserSelect,
    })
  }

  async findByEmailWithGoogleId(
    email: string,
  ): Promise<(SafeUser & { googleId: string | null }) | null> {
    // dùng để gộp đăng nhập Google vào tài khoản có sẵn cùng email
    return await prisma.user.findUnique({
      where: { email },
      select: { ...safeUserSelect, googleId: true },
    })
  }

  // Gắn tài khoản Google vào tài khoản chưa liên kết. Trả null nếu tài khoản
  // vừa được liên kết ở request khác, hoặc tài khoản Google đã gắn với người khác.
  async linkGoogleId(id: number, googleId: string): Promise<SafeUser | null> {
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

    return await this.findById(id)
  }

  async findAll(
    options: FindUsersOptions,
  ): Promise<{ users: SafeUser[]; total: number }> {
    const { page, pageSize, q, role, sort } = options

    const where: Prisma.UserWhereInput = {}

    if (role) {
      where.role = role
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

  async updateRole(id: number, role: SafeUser['role']): Promise<SafeUser> {
    try {
      return await prisma.user.update({
        where: { id },
        data: { role },
        select: safeUserSelect,
      })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new UserNotFoundError()
      }
      throw error
    }
  }
}
