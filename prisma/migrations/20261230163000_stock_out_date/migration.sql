-- AlterTable
ALTER TABLE `dispatches` ADD COLUMN `dispatch_date` DATE NULL;

-- Existing Stock Out rows keep the Karachi calendar day they were recorded.
UPDATE `dispatches`
SET `dispatch_date` = DATE(DATE_ADD(`created_at`, INTERVAL 5 HOUR))
WHERE `dispatch_date` IS NULL;

ALTER TABLE `dispatches` MODIFY `dispatch_date` DATE NOT NULL;

-- CreateIndex
CREATE INDEX `dispatches_warehouse_id_dispatch_date_idx` ON `dispatches`(`warehouse_id`, `dispatch_date`);
