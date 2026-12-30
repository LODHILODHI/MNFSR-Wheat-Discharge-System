-- AlterTable
ALTER TABLE `users`
    MODIFY `role` ENUM('SUPER_ADMIN', 'ADMIN', 'PROVINCE') NOT NULL,
    ADD COLUMN `province` VARCHAR(191) NULL,
    ADD COLUMN `active_province` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `users_active_province_key` ON `users`(`active_province`);

-- CreateIndex
CREATE INDEX `users_province_idx` ON `users`(`province`);

-- CreateIndex
CREATE INDEX `dispatches_destination_province_idx` ON `dispatches`(`destination_province`);

-- CreateTable
CREATE TABLE `dispatch_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `dispatch_id` VARCHAR(191) NOT NULL,
    `province` VARCHAR(191) NOT NULL,
    `sent_kg` DECIMAL(14, 3) NOT NULL,
    `received_kg` DECIMAL(14, 3) NOT NULL,
    `damaged_kg` DECIMAL(14, 3) NOT NULL,
    `remarks` TEXT NULL,
    `received_by_id` VARCHAR(191) NOT NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `dispatch_receipts_dispatch_id_key`(`dispatch_id`),
    INDEX `dispatch_receipts_province_received_at_idx`(`province`, `received_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dispatch_receipt_vehicles` (
    `id` VARCHAR(191) NOT NULL,
    `receipt_id` VARCHAR(191) NOT NULL,
    `dispatch_vehicle_id` VARCHAR(191) NOT NULL,
    `sent_kg` DECIMAL(14, 3) NOT NULL,
    `received_kg` DECIMAL(14, 3) NOT NULL,
    `received_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    `received_bag_weight_kg` DECIMAL(8, 3) NULL,
    `received_bags` INTEGER NULL,
    `damaged_kg` DECIMAL(14, 3) NOT NULL,
    `damaged_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    `damaged_bag_weight_kg` DECIMAL(8, 3) NULL,
    `damaged_bags` INTEGER NULL,
    `reason` TEXT NULL,

    UNIQUE INDEX `dispatch_receipt_vehicles_receipt_id_dispatch_vehicle_id_key`(`receipt_id`, `dispatch_vehicle_id`),
    INDEX `dispatch_receipt_vehicles_dispatch_vehicle_id_idx`(`dispatch_vehicle_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `dispatch_receipts`
    ADD CONSTRAINT `dispatch_receipts_dispatch_id_fkey`
    FOREIGN KEY (`dispatch_id`) REFERENCES `dispatches`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatch_receipts`
    ADD CONSTRAINT `dispatch_receipts_received_by_id_fkey`
    FOREIGN KEY (`received_by_id`) REFERENCES `users`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatch_receipt_vehicles`
    ADD CONSTRAINT `dispatch_receipt_vehicles_receipt_id_fkey`
    FOREIGN KEY (`receipt_id`) REFERENCES `dispatch_receipts`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatch_receipt_vehicles`
    ADD CONSTRAINT `dispatch_receipt_vehicles_dispatch_vehicle_id_fkey`
    FOREIGN KEY (`dispatch_vehicle_id`) REFERENCES `dispatch_vehicles`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;
