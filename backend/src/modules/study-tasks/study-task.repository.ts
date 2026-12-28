import prisma from '../../lib/prisma.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CreateStudyTaskInput,
  ListStudyTasksQuery,
  UpdateStudyTaskInput,
} from './study-task.schema.js'

const taskSelect = {
  id: true,
  date: true,
  title: true,
  time: true,
  completed: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.StudyTaskSelect

export class StudyTaskRepository {
  async findManyByUser(userId: number, query: ListStudyTasksQuery) {
    const where: Prisma.StudyTaskWhereInput = {
      userId,
      ...(query.from || query.to
        ? {
            date: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {}),
    }

    return prisma.studyTask.findMany({
      where,
      select: taskSelect,
      orderBy: [{ date: 'asc' }, { time: 'asc' }, { id: 'asc' }],
    })
  }

  async findOneById(userId: number, id: number) {
    return prisma.studyTask.findFirst({
      where: { id, userId },
      select: taskSelect,
    })
  }

  async create(userId: number, data: CreateStudyTaskInput) {
    return prisma.studyTask.create({
      data: {
        userId,
        date: data.date,
        title: data.title,
        time: data.time,
        completed: data.completed,
      },
      select: taskSelect,
    })
  }

  async update(id: number, data: UpdateStudyTaskInput) {
    return prisma.studyTask.update({
      where: { id },
      data,
      select: taskSelect,
    })
  }

  async delete(id: number) {
    await prisma.studyTask.delete({ where: { id } })
  }
}
