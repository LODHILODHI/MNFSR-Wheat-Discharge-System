-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `role` ENUM('SUPER_ADMIN', 'ADMIN') NOT NULL,
    `warehouse_id` VARCHAR(191) NULL,
    `active_warehouse_id` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `must_change_password` BOOLEAN NOT NULL DEFAULT true,
    `last_login_at` DATETIME(3) NULL,
    `deactivated_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `users_active_warehouse_id_key`(`active_warehouse_id`),
    INDEX `users_warehouse_id_idx`(`warehouse_id`),
    INDEX `users_role_is_active_idx`(`role`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `ip_address` VARCHAR(191) NULL,
    `user_agent` VARCHAR(512) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sessions_token_hash_key`(`token_hash`),
    INDEX `sessions_user_id_idx`(`user_id`),
    INDEX `sessions_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `login_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `ip_address` VARCHAR(191) NOT NULL,
    `success` BOOLEAN NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `login_attempts_email_created_at_idx`(`email`, `created_at`),
    INDEX `login_attempts_ip_address_created_at_idx`(`ip_address`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouses` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `province` VARCHAR(191) NOT NULL,
    `district` VARCHAR(191) NOT NULL,
    `address` TEXT NOT NULL,
    `capacity_mt` DECIMAL(12, 3) NULL,
    `in_charge_name` VARCHAR(191) NULL,
    `in_charge_phone` VARCHAR(191) NULL,
    `setup_completed_at` DATETIME(3) NULL,
    `setup_completed_by_id` VARCHAR(191) NULL,
    `setup_snapshot` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `warehouses_code_key`(`code`),
    INDEX `warehouses_province_district_idx`(`province`, `district`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_balances` (
    `id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `wheat_type` ENUM('LOCAL', 'IMPORTED') NOT NULL,
    `bag_weight_kg` DECIMAL(8, 3) NOT NULL,
    `condition` ENUM('GOOD', 'DAMAGED') NOT NULL,
    `bags` INTEGER NOT NULL DEFAULT 0,
    `quantity_kg` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `stock_balances_warehouse_id_wheat_type_idx`(`warehouse_id`, `wheat_type`),
    UNIQUE INDEX `stock_balances_wh_type_weight_cond_key`(`warehouse_id`, `wheat_type`, `bag_weight_kg`, `condition`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_ledger` (
    `id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `wheat_type` ENUM('LOCAL', 'IMPORTED') NOT NULL,
    `bag_weight_kg` DECIMAL(8, 3) NOT NULL,
    `condition` ENUM('GOOD', 'DAMAGED') NOT NULL,
    `bags_delta` INTEGER NOT NULL,
    `kg_delta` DECIMAL(14, 3) NOT NULL,
    `source_type` ENUM('OPENING_STOCK', 'STOCK_IN', 'DISPATCH', 'RECOVERY', 'EDIT', 'VOID') NOT NULL,
    `source_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `stock_ledger_warehouse_id_created_at_idx`(`warehouse_id`, `created_at`),
    INDEX `stock_ledger_source_type_source_id_idx`(`source_type`, `source_id`),
    INDEX `stock_ledger_wheat_type_condition_idx`(`wheat_type`, `condition`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_ins` (
    `id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `wheat_type` ENUM('LOCAL', 'IMPORTED') NOT NULL,
    `source_reference` VARCHAR(191) NOT NULL,
    `stock_in_date` DATE NOT NULL,
    `remarks` TEXT NULL,
    `total_bags` INTEGER NOT NULL,
    `total_kg` DECIMAL(14, 3) NOT NULL,
    `status` ENUM('ACTIVE', 'VOIDED') NOT NULL DEFAULT 'ACTIVE',
    `created_by_id` VARCHAR(191) NOT NULL,
    `voided_by_id` VARCHAR(191) NULL,
    `voided_at` DATETIME(3) NULL,
    `void_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `stock_ins_warehouse_id_stock_in_date_idx`(`warehouse_id`, `stock_in_date`),
    INDEX `stock_ins_wheat_type_idx`(`wheat_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_in_lines` (
    `id` VARCHAR(191) NOT NULL,
    `stock_in_id` VARCHAR(191) NOT NULL,
    `bag_weight_kg` DECIMAL(8, 3) NOT NULL,
    `number_of_bags` INTEGER NOT NULL,
    `total_kg` DECIMAL(14, 3) NOT NULL,

    INDEX `stock_in_lines_stock_in_id_idx`(`stock_in_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dispatches` (
    `id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `wheat_type` ENUM('LOCAL', 'IMPORTED') NOT NULL,
    `challan_number` VARCHAR(191) NOT NULL,
    `requested_kg` DECIMAL(14, 3) NOT NULL,
    `released_kg` DECIMAL(14, 3) NOT NULL,
    `difference_kg` DECIMAL(14, 3) NOT NULL,
    `request_reference` VARCHAR(191) NULL,
    `request_date` DATE NULL,
    `over_release_remark` TEXT NULL,
    `destination_place` VARCHAR(191) NOT NULL,
    `destination_province` VARCHAR(191) NOT NULL,
    `destination_district` VARCHAR(191) NOT NULL,
    `destination_address` TEXT NOT NULL,
    `receiver_name` VARCHAR(191) NOT NULL,
    `receiver_phone` VARCHAR(191) NOT NULL,
    `vehicle_registration` VARCHAR(191) NOT NULL,
    `vehicle_type` VARCHAR(191) NOT NULL,
    `transporter` VARCHAR(191) NOT NULL,
    `driver_name` VARCHAR(191) NOT NULL,
    `driver_cnic` VARCHAR(191) NOT NULL,
    `driver_phone` VARCHAR(191) NOT NULL,
    `licence_number` VARCHAR(191) NOT NULL,
    `licence_expiry` DATE NOT NULL,
    `plate_visible_confirmed` BOOLEAN NOT NULL,
    `total_bags` INTEGER NOT NULL,
    `status` ENUM('ACTIVE', 'VOIDED') NOT NULL DEFAULT 'ACTIVE',
    `created_by_id` VARCHAR(191) NOT NULL,
    `voided_by_id` VARCHAR(191) NULL,
    `voided_at` DATETIME(3) NULL,
    `void_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dispatches_challan_number_key`(`challan_number`),
    INDEX `dispatches_warehouse_id_created_at_idx`(`warehouse_id`, `created_at`),
    INDEX `dispatches_wheat_type_idx`(`wheat_type`),
    INDEX `dispatches_vehicle_registration_idx`(`vehicle_registration`),
    INDEX `dispatches_driver_cnic_idx`(`driver_cnic`),
    INDEX `dispatches_destination_place_idx`(`destination_place`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dispatch_lines` (
    `id` VARCHAR(191) NOT NULL,
    `dispatch_id` VARCHAR(191) NOT NULL,
    `bag_weight_kg` DECIMAL(8, 3) NOT NULL,
    `number_of_bags` INTEGER NOT NULL,
    `total_kg` DECIMAL(14, 3) NOT NULL,

    INDEX `dispatch_lines_dispatch_id_idx`(`dispatch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recoveries` (
    `id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `wheat_type` ENUM('LOCAL', 'IMPORTED') NOT NULL,
    `recovery_number` VARCHAR(191) NOT NULL,
    `recovered_from_name` VARCHAR(191) NOT NULL,
    `recovered_from_father` VARCHAR(191) NOT NULL,
    `recovered_from_cnic` VARCHAR(191) NOT NULL,
    `recovered_from_phone` VARCHAR(191) NOT NULL,
    `recovered_from_address` TEXT NOT NULL,
    `recovery_date` DATE NOT NULL,
    `place` VARCHAR(191) NOT NULL,
    `reason` TEXT NOT NULL,
    `fir_case_number` VARCHAR(191) NULL,
    `recovering_officer_name` VARCHAR(191) NOT NULL,
    `remarks` TEXT NULL,
    `good_bags` INTEGER NOT NULL,
    `good_kg` DECIMAL(14, 3) NOT NULL,
    `damaged_bags` INTEGER NOT NULL,
    `damaged_kg` DECIMAL(14, 3) NOT NULL,
    `status` ENUM('ACTIVE', 'VOIDED') NOT NULL DEFAULT 'ACTIVE',
    `created_by_id` VARCHAR(191) NOT NULL,
    `voided_by_id` VARCHAR(191) NULL,
    `voided_at` DATETIME(3) NULL,
    `void_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `recoveries_recovery_number_key`(`recovery_number`),
    INDEX `recoveries_warehouse_id_recovery_date_idx`(`warehouse_id`, `recovery_date`),
    INDEX `recoveries_wheat_type_idx`(`wheat_type`),
    INDEX `recoveries_recovered_from_cnic_idx`(`recovered_from_cnic`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recovery_lines` (
    `id` VARCHAR(191) NOT NULL,
    `recovery_id` VARCHAR(191) NOT NULL,
    `bag_weight_kg` DECIMAL(8, 3) NOT NULL,
    `number_of_bags` INTEGER NOT NULL,
    `total_kg` DECIMAL(14, 3) NOT NULL,
    `condition` ENUM('GOOD', 'DAMAGED') NOT NULL,

    INDEX `recovery_lines_recovery_id_idx`(`recovery_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attachments` (
    `id` VARCHAR(191) NOT NULL,
    `entity_type` ENUM('DISPATCH', 'RECOVERY', 'STOCK_IN', 'COMPLAINT', 'WAREHOUSE_SETUP') NOT NULL,
    `entity_id` VARCHAR(191) NOT NULL,
    `kind` ENUM('CNIC', 'LICENCE', 'VEHICLE_FRONT', 'VEHICLE_BACK', 'VEHICLE_LEFT', 'VEHICLE_RIGHT', 'PHOTO', 'DOCUMENT', 'OTHER') NOT NULL,
    `stored_path` VARCHAR(191) NOT NULL,
    `original_name` VARCHAR(191) NOT NULL,
    `mime_type` VARCHAR(191) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `uploaded_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `attachments_entity_type_entity_id_idx`(`entity_type`, `entity_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `complaints` (
    `id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `raised_by_id` VARCHAR(191) NOT NULL,
    `target_type` ENUM('DISPATCH', 'RECOVERY', 'WAREHOUSE_SETUP') NOT NULL,
    `target_id` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `correct_values` JSON NOT NULL,
    `status` ENUM('PENDING', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `resolution_note` TEXT NULL,
    `reject_reason` TEXT NULL,
    `resolved_by_id` VARCHAR(191) NULL,
    `resolved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `complaints_warehouse_id_status_idx`(`warehouse_id`, `status`),
    INDEX `complaints_target_type_target_id_idx`(`target_type`, `target_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `complaint_messages` (
    `id` VARCHAR(191) NOT NULL,
    `complaint_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `complaint_messages_complaint_id_created_at_idx`(`complaint_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `action` ENUM('CREATE', 'UPDATE', 'VOID', 'LOGIN', 'LOGOUT', 'PASSWORD_CHANGE', 'COMPLAINT_CREATE', 'COMPLAINT_REPLY', 'COMPLAINT_RESOLVE', 'COMPLAINT_REJECT', 'SETUP', 'DEACTIVATE', 'REPLACE_ADMIN') NOT NULL,
    `entity_type` VARCHAR(191) NOT NULL,
    `entity_id` VARCHAR(191) NOT NULL,
    `old_values` JSON NULL,
    `new_values` JSON NULL,
    `reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entity_type_entity_id_idx`(`entity_type`, `entity_id`),
    INDEX `audit_logs_user_id_created_at_idx`(`user_id`, `created_at`),
    INDEX `audit_logs_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouses` ADD CONSTRAINT `warehouses_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouses` ADD CONSTRAINT `warehouses_setup_completed_by_id_fkey` FOREIGN KEY (`setup_completed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_balances` ADD CONSTRAINT `stock_balances_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_ledger` ADD CONSTRAINT `stock_ledger_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_ledger` ADD CONSTRAINT `stock_ledger_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_ins` ADD CONSTRAINT `stock_ins_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_ins` ADD CONSTRAINT `stock_ins_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_ins` ADD CONSTRAINT `stock_ins_voided_by_id_fkey` FOREIGN KEY (`voided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_in_lines` ADD CONSTRAINT `stock_in_lines_stock_in_id_fkey` FOREIGN KEY (`stock_in_id`) REFERENCES `stock_ins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatches` ADD CONSTRAINT `dispatches_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatches` ADD CONSTRAINT `dispatches_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatches` ADD CONSTRAINT `dispatches_voided_by_id_fkey` FOREIGN KEY (`voided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dispatch_lines` ADD CONSTRAINT `dispatch_lines_dispatch_id_fkey` FOREIGN KEY (`dispatch_id`) REFERENCES `dispatches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recoveries` ADD CONSTRAINT `recoveries_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recoveries` ADD CONSTRAINT `recoveries_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recoveries` ADD CONSTRAINT `recoveries_voided_by_id_fkey` FOREIGN KEY (`voided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_lines` ADD CONSTRAINT `recovery_lines_recovery_id_fkey` FOREIGN KEY (`recovery_id`) REFERENCES `recoveries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attachments` ADD CONSTRAINT `attachments_uploaded_by_id_fkey` FOREIGN KEY (`uploaded_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_raised_by_id_fkey` FOREIGN KEY (`raised_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_resolved_by_id_fkey` FOREIGN KEY (`resolved_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaint_messages` ADD CONSTRAINT `complaint_messages_complaint_id_fkey` FOREIGN KEY (`complaint_id`) REFERENCES `complaints`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `complaint_messages` ADD CONSTRAINT `complaint_messages_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
