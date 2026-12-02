import { AppError, NotFoundError } from "../../lib/errors.js";
import { subjectService } from "../subjects/subject.service.js";
import { questionService } from "../questions/question.service.js";
import { 
    QuestionSetRepository,
    type QuestionSetSummaryRow,
    type QuestionSetDetailRow,
 } from "./question-set.repository.js";
import type { 
    CreateQuestionSet,
    UpdateQuestionSet,
    ListQuestionSetsQuery,
 } from "./question-set.schema.js";
import { _coercedBigint } from "zod/v4/core";
import { number } from "zod";

 class QuestionSetService {
    constructor(
        private readonly questionSetRepository: QuestionSetRepository,
    ){}

    //Chuyển dữ liệu Prisma thành QuestionSetSummary
    toSummary(questionSet: QuestionSetSummaryRow) {
        const {_count, ...rest} = questionSet

        return {
            ...rest,
            questionCount: _count.setQuestions,
        }
    }

    //Chuyển dữ liệu Prisma thành QuestionSet
    toDetail(questionSet: QuestionSetDetailRow) {
        const {setQuestions, ...summary} = questionSet

        return {
            ...this.toSummary(summary),
            questions: setQuestions.map(({question, position}) => ({
                ...questionService.toQuestion(question),
                position,
            })),
        }
    }

    //Kiểm tra câu hỏi tồn tại và thuộc đúng môn
    private async checkQuestions (
        subjectId: number,
        questionIds: number[],
    ){
        const count = await this.questionSetRepository.countQuestions(
            subjectId,
            questionIds,
        )

        if (count !== questionIds.length) {
            throw new AppError (
                'VALIDATION_ERROR',
                'Danh sách câu hỏi không hợp lệ',
                [
                    {
                        field: 'questionIds',
                        message:
                        'Có câu hỏi không tồn tại hoặc không thuộc môn học này',
                    },
                ],
            )
        }
    }

    async findAll(
        userId: number,
        subjectId: number,
        query: ListQuestionSetsQuery,
    ){
        await subjectService.checkSubject(userId, subjectId)

        const { rows, total } = await this.questionSetRepository.findManyBySubjectId(
            subjectId,
            query,
        )

        return {
            questionSets: rows.map((row) => this.toSummary(row)),
            total
        }
    }

    async create(
        userId: number,
        subjectId: number,
        data: CreateQuestionSet,
    ) {
        await subjectService.checkSubject(userId, subjectId)

        await this.checkQuestions(subjectId, data.questionIds)

        const questionSet = await this.questionSetRepository.create(
            subjectId,
            data,
        )

        return this.toDetail(questionSet)
    }

    async finById(userId: number, id: number) {
        const questionSet = await this.questionSetRepository.findOneById(userId, id)

        if(!questionSet) {
            throw new NotFoundError('Đề không tồn tại')
        }
        return this.toDetail(questionSet)
    }

    async update(
        userId: number,
        id: number,
        data: UpdateQuestionSet,
    ){
        const current = await this.questionSetRepository.findOneById(userId, id)

        if(!current) {
            throw new NotFoundError('Đề không tồn tại')
        }

        if (data.questionIds !== undefined) {
            await this.checkQuestions(
                current.subjectId,
                data.questionIds,
            )
        }
        
        const questionSet = await this.questionSetRepository.update(
            userId,
            id,
            data,
        )
        
        return this.toDetail(questionSet)
    }

    async delete(userId: number, id: number){
        await this.questionSetRepository.delete(userId, id)
    }
 }

 export const questionSetService = new QuestionSetService (
    new QuestionSetRepository(),
 )