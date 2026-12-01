import prisma from '../../lib/prisma.js'
import type { Prisma, Subject } from '../../generated/prisma/client.js'
import type { CreateSubjectWithId } from './subject.service.js'
import type { ListSubjectsQuery, UpdateSubject } from './subject.schema.js'

export type SubjectRepositoryOutPut = Omit<Subject, 'ownerId'> & {
  _count: {
    questions: number
    questionSets: number
  }
}

const select = {
  id: true,
  name: true,
  description: true,
  createdAt: true,
  _count: { select: { questions: true, questionSets: true } },
}

const ORDER_BY: Record<
  ListSubjectsQuery['sort'],
  Prisma.SubjectOrderByWithRelationInput
> = {
  name: { name: 'asc' },
  '-name': { name: 'desc' },
  createdAt: { createdAt: 'asc' },
  '-createdAt': { createdAt: 'desc' },
}

export class SubjectRepository {
  async findManyByUserId(
    userId: number,
    query: ListSubjectsQuery,
  ): Promise<{ rows: SubjectRepositoryOutPut[]; total: number }> {
    const { page, pageSize, q, sort } = query

    const where: Prisma.SubjectWhereInput = {
      ownerId: userId,
      name: q ? { contains: q, mode: 'insensitive' } : undefined,
    }

    const [rows, total] = await prisma.$transaction([
      prisma.subject.findMany({
        where,
        orderBy: [ORDER_BY[sort], { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select,
      }),
      prisma.subject.count({ where }),
    ])

    return { rows, total }
  }

  async createSubject(
    subject: CreateSubjectWithId,
  ): Promise<SubjectRepositoryOutPut> {
    return await prisma.subject.create({
      data: subject,
      select,
    })
  }

  async findOneById(
    ownerId: number,
    subjectId: number,
  ): Promise<SubjectRepositoryOutPut | null> {
    return await prisma.subject.findFirst({
      where: { id: subjectId, ownerId },
      select,
    })
  }

  async updateSubject(
    subjectId: number,
    updateData: UpdateSubject,
  ): Promise<SubjectRepositoryOutPut> {
    return await prisma.subject.update({
      where: { id: subjectId },
      data: updateData,
      select,
    })
  }

  async deleteSubject(subjectId: number): Promise<Subject | never> {
    return await prisma.subject.delete({
      where: { id: subjectId },
    })
  }
}
