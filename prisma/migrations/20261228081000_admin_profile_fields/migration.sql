-- AlterTable
ALTER TABLE `users`
  ADD COLUMN `father_name` VARCHAR(191) NULL,
  ADD COLUMN `cnic` VARCHAR(191) NULL,
  ADD COLUMN `phone` VARCHAR(191) NULL,
  ADD COLUMN `designation` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `users_cnic_key` ON `users`(`cnic`);
