-- AlterTable
ALTER TABLE `CashEntry` ADD COLUMN `bankName` VARCHAR(191) NULL,
    ADD COLUMN `cancelReason` VARCHAR(191) NULL,
    ADD COLUMN `chequeAmount` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `number` VARCHAR(191) NULL,
    ADD COLUMN `reference` VARCHAR(191) NULL,
    ADD COLUMN `validatedAt` DATETIME(3) NULL,
    ADD COLUMN `validatedById` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `Inventory` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `target` VARCHAR(191) NOT NULL DEFAULT 'articles',
    `scope` VARCHAR(191) NOT NULL DEFAULT 'all',
    `categoryId` VARCHAR(191) NULL,
    `note` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'VALIDATED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `cancelledById` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(191) NULL,

    INDEX `Inventory_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InventoryLine` (
    `id` VARCHAR(191) NOT NULL,
    `inventoryId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NULL,
    `packagingId` VARCHAR(191) NULL,
    `theoretical` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `counted` DECIMAL(14, 3) NULL,
    `unitCost` DECIMAL(16, 2) NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Loss` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `reason` VARCHAR(191) NOT NULL,
    `note` VARCHAR(191) NULL,
    `photoUrl` VARCHAR(191) NULL,
    `unitCost` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `status` ENUM('DRAFT', 'VALIDATED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `cancelledById` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(191) NULL,

    INDEX `Loss_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PackagingBreakage` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `cause` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NULL,
    `billed` BOOLEAN NOT NULL DEFAULT false,
    `amount` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `sourceType` VARCHAR(191) NULL,
    `sourceId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PackagingBreakage_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SupplierPayment` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `purchaseId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(16, 2) NOT NULL,
    `mode` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NULL,
    `cashSessionId` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'VALIDATED', 'CANCELLED') NOT NULL DEFAULT 'VALIDATED',
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `cancelledById` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(191) NULL,

    INDEX `SupplierPayment_tenantId_purchaseId_idx`(`tenantId`, `purchaseId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `InventoryLine` ADD CONSTRAINT `InventoryLine_inventoryId_fkey` FOREIGN KEY (`inventoryId`) REFERENCES `Inventory`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
