import { NotFoundError } from '../../lib/errors.js'
import { StudyTaskRepository } from './study-task.repository.js'
import type {
  CreateStudyTaskInput,
  ListStudyTasksQuery,
  UpdateStudyTaskInput,
} from './study-task.schema.js'

class StudyTaskService {
  constructor(private readonly studyTaskRepository: StudyTaskRepository) {}

  async findAll(userId: number, query: ListStudyTasksQuery) {
    return this.studyTaskRepository.findManyByUser(userId, query)
  }

  async create(userId: number, data: CreateStudyTaskInput) {
    return this.studyTaskRepository.create(userId, data)
  }

  async update(userId: number, id: number, data: UpdateStudyTaskInput) {
    const existing = await this.studyTaskRepository.findOneById(userId, id)

    if (!existing) {
      throw new NotFoundError('Công việc học tập không tồn tại')
    }

    return this.studyTaskRepository.update(id, data)
  }

  async delete(userId: number, id: number) {
    const existing = await this.studyTaskRepository.findOneById(userId, id)

    if (!existing) {
      throw new NotFoundError('Công việc học tập không tồn tại')
    }

    await this.studyTaskRepository.delete(id)
  }
}

export const studyTaskService = new StudyTaskService(new StudyTaskRepository())
