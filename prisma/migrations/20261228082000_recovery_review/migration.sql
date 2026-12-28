-- AlterTable
ALTER TABLE `recoveries`
  ADD COLUMN `reviewed_at` DATETIME(3) NULL,
  ADD COLUMN `reviewed_by_id` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `recoveries_reviewed_at_idx` ON `recoveries`(`reviewed_at`);

-- AddForeignKey
ALTER TABLE `recoveries`
  ADD CONSTRAINT `recoveries_reviewed_by_id_fkey`
  FOREIGN KEY (`reviewed_by_id`) REFERENCES `users`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
