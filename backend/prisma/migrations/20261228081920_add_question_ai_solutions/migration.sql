-- CreateEnum
CREATE TYPE "ai_solution_status" AS ENUM ('solved', 'insufficient_context');

-- CreateEnum
CREATE TYPE "ai_solution_detail_level" AS ENUM ('concise', 'detailed');

-- CreateTable
CREATE TABLE "question_ai_solutions" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "detail_level" "ai_solution_detail_level" NOT NULL DEFAULT 'concise',
    "status" "ai_solution_status" NOT NULL DEFAULT 'solved',
    "suggested_option_id" INTEGER,
    "suggested_option_position" INTEGER,
    "explanation" TEXT NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "options_hash" CHAR(64) NOT NULL,
    "images_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "question_ai_solutions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "question_ai_solutions_suggested_option_id_idx" ON "question_ai_solutions"("suggested_option_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_ai_solutions_question_id_detail_level_key" ON "question_ai_solutions"("question_id", "detail_level");

-- AddForeignKey
ALTER TABLE "question_ai_solutions" ADD CONSTRAINT "question_ai_solutions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_ai_solutions" ADD CONSTRAINT "question_ai_solutions_suggested_option_id_fkey" FOREIGN KEY ("suggested_option_id") REFERENCES "answer_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;
