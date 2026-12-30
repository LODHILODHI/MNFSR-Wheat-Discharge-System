-- AlterTable
ALTER TABLE `attachments`
    MODIFY `entity_type` ENUM('DISPATCH', 'DISPATCH_VEHICLE', 'RECOVERY', 'STOCK_IN', 'COMPLAINT', 'WAREHOUSE_SETUP') NOT NULL;

-- CreateTable
CREATE TABLE `dispatch_vehicles` (
    `id` VARCHAR(191) NOT NULL,
    `dispatch_id` VARCHAR(191) NOT NULL,
    `sort_order` INTEGER NOT NULL,
    `quantity_kg` DECIMAL(14, 3) NOT NULL,
    `quantity_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    `bag_weight_kg` DECIMAL(8, 3) NULL,
    `bags` INTEGER NULL,
    `vehicle_registration` VARCHAR(191) NOT NULL,
    `vehicle_type` VARCHAR(191) NOT NULL,
    `transporter` VARCHAR(191) NOT NULL,
    `driver_name` VARCHAR(191) NOT NULL,
    `driver_cnic` VARCHAR(191) NOT NULL,
    `driver_phone` VARCHAR(191) NOT NULL,
    `licence_number` VARCHAR(191) NOT NULL,
    `licence_expiry` DATE NOT NULL,
    `plate_visible_confirmed` BOOLEAN NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `dispatch_vehicles_dispatch_id_sort_order_key`(`dispatch_id`, `sort_order`),
    INDEX `dispatch_vehicles_dispatch_id_idx`(`dispatch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `dispatch_vehicles`
    ADD CONSTRAINT `dispatch_vehicles_dispatch_id_fkey`
    FOREIGN KEY (`dispatch_id`) REFERENCES `dispatches`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill one vehicle row for each existing Stock Out.
INSERT INTO `dispatch_vehicles` (
    `id`,
    `dispatch_id`,
    `sort_order`,
    `quantity_kg`,
    `quantity_unit`,
    `bag_weight_kg`,
    `bags`,
    `vehicle_registration`,
    `vehicle_type`,
    `transporter`,
    `driver_name`,
    `driver_cnic`,
    `driver_phone`,
    `licence_number`,
    `licence_expiry`,
    `plate_visible_confirmed`,
    `created_at`
)
SELECT
    CONCAT('dv_', `id`),
    `id`,
    1,
    `released_kg`,
    `released_unit`,
    `released_bag_weight_kg`,
    `released_bags`,
    `vehicle_registration`,
    `vehicle_type`,
    `transporter`,
    `driver_name`,
    `driver_cnic`,
    `driver_phone`,
    `licence_number`,
    `licence_expiry`,
    `plate_visible_confirmed`,
    `created_at`
FROM `dispatches`;
