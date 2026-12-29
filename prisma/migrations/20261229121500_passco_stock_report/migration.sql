-- CreateTable
CREATE TABLE `passco_stock_reports` (
    `id` VARCHAR(191) NOT NULL,
    `source` VARCHAR(191) NOT NULL,
    `stock_date` DATE NOT NULL,
    `opening_carried_from` DATE NOT NULL,
    `unit` VARCHAR(191) NOT NULL,
    `total_losses_formula` TEXT NOT NULL,
    `closing_formula` TEXT NOT NULL,
    `opening_local` DECIMAL(14, 3) NOT NULL,
    `opening_imported` DECIMAL(14, 3) NOT NULL,
    `opening_total` DECIMAL(14, 3) NOT NULL,
    `shortage_theft_local` DECIMAL(14, 3) NOT NULL,
    `shortage_theft_imported` DECIMAL(14, 3) NOT NULL,
    `shortage_theft_total` DECIMAL(14, 3) NOT NULL,
    `damaged_pcsir_unfit_local` DECIMAL(14, 3) NOT NULL,
    `damaged_pcsir_unfit_imported` DECIMAL(14, 3) NOT NULL,
    `damaged_pcsir_unfit_total` DECIMAL(14, 3) NOT NULL,
    `damaged_flood_local` DECIMAL(14, 3) NOT NULL,
    `damaged_flood_imported` DECIMAL(14, 3) NOT NULL,
    `damaged_flood_total` DECIMAL(14, 3) NOT NULL,
    `deteriorated_local` DECIMAL(14, 3) NOT NULL,
    `deteriorated_imported` DECIMAL(14, 3) NOT NULL,
    `deteriorated_total` DECIMAL(14, 3) NOT NULL,
    `total_losses_local` DECIMAL(14, 3) NOT NULL,
    `total_losses_imported` DECIMAL(14, 3) NOT NULL,
    `total_losses_total` DECIMAL(14, 3) NOT NULL,
    `dispatch_local` DECIMAL(14, 3) NOT NULL,
    `dispatch_imported` DECIMAL(14, 3) NOT NULL,
    `dispatch_total` DECIMAL(14, 3) NOT NULL,
    `closing_local` DECIMAL(14, 3) NOT NULL,
    `closing_imported` DECIMAL(14, 3) NOT NULL,
    `closing_total` DECIMAL(14, 3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `passco_stock_reports_stock_date_key`(`stock_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `passco_zone_positions` (
    `id` VARCHAR(191) NOT NULL,
    `report_id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NULL,
    `sr_no` INTEGER NOT NULL,
    `zone` VARCHAR(191) NOT NULL,
    `opening_local` DECIMAL(14, 3) NOT NULL,
    `opening_imported` DECIMAL(14, 3) NOT NULL,
    `opening_total` DECIMAL(14, 3) NOT NULL,
    `shortage_theft_local` DECIMAL(14, 3) NOT NULL,
    `shortage_theft_imported` DECIMAL(14, 3) NOT NULL,
    `shortage_theft_total` DECIMAL(14, 3) NOT NULL,
    `damaged_pcsir_unfit_local` DECIMAL(14, 3) NOT NULL,
    `damaged_pcsir_unfit_imported` DECIMAL(14, 3) NOT NULL,
    `damaged_pcsir_unfit_total` DECIMAL(14, 3) NOT NULL,
    `damaged_flood_local` DECIMAL(14, 3) NOT NULL,
    `damaged_flood_imported` DECIMAL(14, 3) NOT NULL,
    `damaged_flood_total` DECIMAL(14, 3) NOT NULL,
    `deteriorated_local` DECIMAL(14, 3) NOT NULL,
    `deteriorated_imported` DECIMAL(14, 3) NOT NULL,
    `deteriorated_total` DECIMAL(14, 3) NOT NULL,
    `total_losses_local` DECIMAL(14, 3) NOT NULL,
    `total_losses_imported` DECIMAL(14, 3) NOT NULL,
    `total_losses_total` DECIMAL(14, 3) NOT NULL,
    `dispatch_local` DECIMAL(14, 3) NOT NULL,
    `dispatch_imported` DECIMAL(14, 3) NOT NULL,
    `dispatch_total` DECIMAL(14, 3) NOT NULL,
    `closing_local` DECIMAL(14, 3) NOT NULL,
    `closing_imported` DECIMAL(14, 3) NOT NULL,
    `closing_total` DECIMAL(14, 3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `passco_zone_positions_warehouse_id_idx`(`warehouse_id`),
    UNIQUE INDEX `passco_zone_positions_report_id_sr_no_key`(`report_id`, `sr_no`),
    UNIQUE INDEX `passco_zone_positions_report_id_zone_key`(`report_id`, `zone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `passco_zone_positions` ADD CONSTRAINT `passco_zone_positions_report_id_fkey` FOREIGN KEY (`report_id`) REFERENCES `passco_stock_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `passco_zone_positions` ADD CONSTRAINT `passco_zone_positions_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
