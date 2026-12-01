import { SubjectRepository } from './subject.repository.js'
import { NotFoundError } from '../../lib/errors.js'
import type {
  CreateSubject,
  ListSubjectsQuery,
  UpdateSubject,
} from './subject.schema.js'
import type { SubjectRepositoryOutPut } from './subject.repository.js'

export type CreateSubjectWithId = CreateSubject & {
  ownerId: number
}

class SubjectService {
  constructor(private readonly subjectRepository: SubjectRepository) {}
  toSubject(subject: SubjectRepositoryOutPut) {
    const { _count, ...rest } = subject
    return {
      ...rest,
      questionCount: _count.questions,
      questionSetCount: _count.questionSets,
    }
  }

  async checkSubject(userId: number, subjectId: number) {
    const sub = await this.subjectRepository.findOneById(userId, subjectId)
    if (!sub) throw new NotFoundError()
    return sub
  }

  async findAll(userId: number, query: ListSubjectsQuery) {
    const { rows, total } = await this.subjectRepository.findManyByUserId(
      userId,
      query,
    )
    return { subjects: rows.map((row) => this.toSubject(row)), total }
  }

  async create(userId: number, subject: CreateSubject) {
    const data = { ownerId: userId, ...subject } as CreateSubjectWithId
    const subjectOutput = await this.subjectRepository.createSubject(data)
    return this.toSubject(subjectOutput)
  }

  async findById(userId: number, subjectId: number) {
    const subjectOutput = await this.checkSubject(userId, subjectId)
    return this.toSubject(subjectOutput)
  }

  async update(userId: number, subjectId: number, subject: UpdateSubject) {
    await this.checkSubject(userId, subjectId)
    const subjectOutput = await this.subjectRepository.updateSubject(
      subjectId,
      subject,
    )
    return this.toSubject(subjectOutput)
  }

  async delete(userId: number, subjectId: number) {
    await this.checkSubject(userId, subjectId)
    return this.subjectRepository.deleteSubject(subjectId)
  }
}

export const subjectService = new SubjectService(new SubjectRepository())
