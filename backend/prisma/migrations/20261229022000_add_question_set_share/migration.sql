-- Chia sẻ đề qua mã/link (lưu bản sao vào môn của người nhận)
-- AlterTable
ALTER TABLE "question_sets" ADD COLUMN     "share_code" VARCHAR(32),
ADD COLUMN     "shared_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "question_sets_share_code_key" ON "question_sets"("share_code");
