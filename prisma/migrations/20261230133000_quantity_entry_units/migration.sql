-- AlterTable
ALTER TABLE `dispatches`
    ADD COLUMN `requested_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    ADD COLUMN `released_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    ADD COLUMN `requested_bag_weight_kg` DECIMAL(8, 3) NULL,
    ADD COLUMN `requested_bags` INTEGER NULL,
    ADD COLUMN `released_bag_weight_kg` DECIMAL(8, 3) NULL,
    ADD COLUMN `released_bags` INTEGER NULL;

-- AlterTable
ALTER TABLE `recoveries`
    ADD COLUMN `good_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    ADD COLUMN `damaged_unit` ENUM('KG', 'MT', 'BAGS') NOT NULL DEFAULT 'KG',
    ADD COLUMN `good_bag_weight_kg` DECIMAL(8, 3) NULL,
    ADD COLUMN `damaged_bag_weight_kg` DECIMAL(8, 3) NULL;
