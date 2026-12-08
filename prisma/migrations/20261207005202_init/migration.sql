-- CreateTable
CREATE TABLE `PlatformAdmin` (
    `id` VARCHAR(191) NOT NULL,
    `login` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PlatformAdmin_login_key`(`login`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Tenant` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'READ_ONLY', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    `plan` VARCHAR(191) NOT NULL DEFAULT 'standard',
    `maxDepots` INTEGER NOT NULL DEFAULT 1,
    `maxUsers` INTEGER NOT NULL DEFAULT 5,
    `subscriptionEndsAt` DATETIME(3) NULL,
    `setupCompleted` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Tenant_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Company` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `countryCode` VARCHAR(2) NOT NULL,
    `legalName` VARCHAR(191) NOT NULL,
    `shortName` VARCHAR(191) NULL,
    `taxId` VARCHAR(191) NULL,
    `taxIdLabel` VARCHAR(191) NOT NULL DEFAULT 'NIU',
    `tradeRegister` VARCHAR(191) NULL,
    `tradeRegisterLabel` VARCHAR(191) NOT NULL DEFAULT 'RCCM',
    `address` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `logoUrl` VARCHAR(191) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'XAF',
    `currencyDecimals` INTEGER NOT NULL DEFAULT 0,
    `secondaryCurrency` VARCHAR(3) NULL,
    `vatOnWholesale` BOOLEAN NOT NULL DEFAULT true,
    `pricesIncludeVat` BOOLEAN NOT NULL DEFAULT true,
    `priceMode` ENUM('FREE', 'CONTROLLED', 'REGULATED') NOT NULL DEFAULT 'FREE',
    `depositMode` ENUM('CASH', 'EXCHANGE', 'LOAN') NOT NULL DEFAULT 'CASH',
    `depositInInvoice` BOOLEAN NOT NULL DEFAULT true,
    `rebatesEnabled` BOOLEAN NOT NULL DEFAULT false,
    `settings` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Company_tenantId_key`(`tenantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VatRate` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `rate` DECIMAL(6, 3) NOT NULL,
    `validFrom` DATE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `VatRate_tenantId_validFrom_idx`(`tenantId`, `validFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Tax` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NULL,
    `kind` ENUM('PER_UNIT', 'PERCENT') NOT NULL,
    `value` DECIMAL(16, 3) NOT NULL,
    `validFrom` DATE NOT NULL,
    `validTo` DATE NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,

    INDEX `Tax_tenantId_idx`(`tenantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExchangeRate` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `rate` DECIMAL(16, 6) NOT NULL,
    `validFrom` DATE NOT NULL,

    INDEX `ExchangeRate_tenantId_currency_validFrom_idx`(`tenantId`, `currency`, `validFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Depot` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `address` VARCHAR(191) NULL,
    `isVehicle` BOOLEAN NOT NULL DEFAULT false,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Depot_tenantId_code_key`(`tenantId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `login` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'MANAGER', 'CASHIER', 'STOREKEEPER', 'SALES', 'DRIVER', 'ACCOUNTANT') NOT NULL,
    `customRoleId` VARCHAR(191) NULL,
    `depotId` VARCHAR(191) NULL,
    `allDepots` BOOLEAN NOT NULL DEFAULT false,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `failedLogins` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_tenantId_login_key`(`tenantId`, `login`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomRole` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `baseRole` ENUM('ADMIN', 'MANAGER', 'CASHIER', 'STOREKEEPER', 'SALES', 'DRIVER', 'ACCOUNTANT') NOT NULL,
    `permissions` JSON NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApiToken` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ApiToken_tokenHash_key`(`tokenHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `entity` VARCHAR(191) NULL,
    `entityId` VARCHAR(191) NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `ip` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_tenantId_createdAt_idx`(`tenantId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentSequence` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `docType` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `last` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `DocumentSequence_tenantId_docType_depotId_year_key`(`tenantId`, `docType`, `depotId`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Category` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `Category_tenantId_name_key`(`tenantId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Packaging` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `type` ENUM('CRATE', 'BOTTLE', 'KEG', 'PALLET', 'OTHER') NOT NULL,
    `depositPrice` DECIMAL(16, 2) NOT NULL,
    `returnable` BOOLEAN NOT NULL DEFAULT true,
    `active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `Packaging_tenantId_code_key`(`tenantId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Supplier` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NULL,
    `address` VARCHAR(191) NULL,
    `taxId` VARCHAR(191) NULL,
    `paymentDays` INTEGER NOT NULL DEFAULT 0,
    `minOrderQty` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `loadingFee` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `Supplier_tenantId_code_key`(`tenantId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Article` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `barcode` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `brand` VARCHAR(191) NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `format` VARCHAR(191) NULL,
    `unitsPerCase` INTEGER NOT NULL DEFAULT 12,
    `packagingId` VARCHAR(191) NULL,
    `purchasePrice` DECIMAL(16, 2) NOT NULL,
    `wholesalePrice` DECIMAL(16, 2) NOT NULL,
    `retailPrice` DECIMAL(16, 2) NULL,
    `minPrice` DECIMAL(16, 2) NULL,
    `regulatedPrice` DECIMAL(16, 2) NULL,
    `alertThreshold` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `fridgeSellable` BOOLEAN NOT NULL DEFAULT false,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Article_tenantId_barcode_idx`(`tenantId`, `barcode`),
    UNIQUE INDEX `Article_tenantId_code_key`(`tenantId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomerType` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `isWholesale` BOOLEAN NOT NULL DEFAULT false,
    `usesWholesalePrice` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `CustomerType_tenantId_code_key`(`tenantId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticlePrice` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `customerTypeId` VARCHAR(191) NOT NULL,
    `price` DECIMAL(16, 2) NOT NULL,

    UNIQUE INDEX `ArticlePrice_articleId_customerTypeId_key`(`articleId`, `customerTypeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PriceHistory` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `field` VARCHAR(191) NOT NULL,
    `oldValue` DECIMAL(16, 2) NULL,
    `newValue` DECIMAL(16, 2) NULL,
    `userId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PriceHistory_tenantId_articleId_idx`(`tenantId`, `articleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Customer` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `customerTypeId` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `district` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `salesRepId` VARCHAR(191) NULL,
    `creditLimit` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `paymentDays` INTEGER NOT NULL DEFAULT 0,
    `depositExempt` BOOLEAN NOT NULL DEFAULT false,
    `pickupFee` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `status` ENUM('ACTIVE', 'BLOCKED', 'PENDING') NOT NULL DEFAULT 'ACTIVE',
    `isWalkIn` BOOLEAN NOT NULL DEFAULT false,
    `creditBalance` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Customer_tenantId_name_idx`(`tenantId`, `name`),
    UNIQUE INDEX `Customer_tenantId_code_key`(`tenantId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomerPackagingBalance` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `lastMoveAt` DATETIME(3) NULL,

    UNIQUE INDEX `CustomerPackagingBalance_customerId_packagingId_key`(`customerId`, `packagingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Sale` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `kind` ENUM('NORMAL', 'FRIDGE', 'TRANSFER_OUT') NOT NULL DEFAULT 'NORMAL',
    `delivery` BOOLEAN NOT NULL DEFAULT false,
    `isOrder` BOOLEAN NOT NULL DEFAULT false,
    `orderStatus` ENUM('NONE', 'TO_PREPARE', 'PREPARED', 'ASSIGNED', 'DELIVERED', 'PARTIAL', 'REFUSED') NOT NULL DEFAULT 'NONE',
    `targetDepotId` VARCHAR(191) NULL,
    `note` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'VALIDATED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `paymentStatus` ENUM('UNPAID', 'PARTIAL', 'PAID') NOT NULL DEFAULT 'UNPAID',
    `totalHT` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `totalVAT` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `totalTaxes` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `totalTTC` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `depositAmount` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `rebateDeducted` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `totalDue` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `paid` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `creditForcedBy` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `cancelledById` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(191) NULL,

    INDEX `Sale_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    INDEX `Sale_tenantId_customerId_idx`(`tenantId`, `customerId`),
    UNIQUE INDEX `Sale_tenantId_number_key`(`tenantId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SaleLine` (
    `id` VARCHAR(191) NOT NULL,
    `saleId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `unitPrice` DECIMAL(16, 2) NOT NULL,
    `discountPct` DECIMAL(6, 3) NOT NULL DEFAULT 0,
    `amountHT` DECIMAL(16, 2) NOT NULL,
    `amountVAT` DECIMAL(16, 2) NOT NULL,
    `amountTax` DECIMAL(16, 2) NOT NULL,
    `amountTTC` DECIMAL(16, 2) NOT NULL,
    `unitCost` DECIMAL(16, 2) NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SalePackaging` (
    `id` VARCHAR(191) NOT NULL,
    `saleId` VARCHAR(191) NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `out` DECIMAL(14, 3) NOT NULL,
    `returned` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `depositUnit` DECIMAL(16, 2) NOT NULL,
    `amount` DECIMAL(16, 2) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Purchase` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `supplierId` VARCHAR(191) NOT NULL,
    `deliveryNoteRef` VARCHAR(191) NULL,
    `invoiceRef` VARCHAR(191) NULL,
    `sourceSaleId` VARCHAR(191) NULL,
    `note` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'VALIDATED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `totalGoods` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `loadingFees` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `depositAmount` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `totalDue` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `paid` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `dueDate` DATE NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `cancelledById` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(191) NULL,

    INDEX `Purchase_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    UNIQUE INDEX `Purchase_tenantId_number_key`(`tenantId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseLine` (
    `id` VARCHAR(191) NOT NULL,
    `purchaseId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `qtyOrdered` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `qtyReceived` DECIMAL(14, 3) NOT NULL,
    `unitPrice` DECIMAL(16, 2) NOT NULL,
    `amount` DECIMAL(16, 2) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchasePackaging` (
    `id` VARCHAR(191) NOT NULL,
    `purchaseId` VARCHAR(191) NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `returnedEmpty` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `receivedFull` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `depositUnit` DECIMAL(16, 2) NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PackagingReturn` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `refundMode` VARCHAR(191) NOT NULL,
    `refundAmount` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `status` ENUM('DRAFT', 'VALIDATED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,
    `cancelledById` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(191) NULL,

    INDEX `PackagingReturn_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PackagingReturnLine` (
    `id` VARCHAR(191) NOT NULL,
    `returnId` VARCHAR(191) NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `goodQty` DECIMAL(14, 3) NOT NULL,
    `brokenQty` DECIMAL(14, 3) NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Stock` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `fridgeQty` DECIMAL(14, 3) NOT NULL DEFAULT 0,

    INDEX `Stock_tenantId_idx`(`tenantId`),
    UNIQUE INDEX `Stock_depotId_articleId_key`(`depotId`, `articleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StockMovement` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `location` VARCHAR(191) NOT NULL DEFAULT 'main',
    `sourceType` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StockMovement_tenantId_depotId_articleId_createdAt_idx`(`tenantId`, `depotId`, `articleId`, `createdAt`),
    INDEX `StockMovement_sourceType_sourceId_idx`(`sourceType`, `sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StockSnapshot` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `articleId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,

    UNIQUE INDEX `StockSnapshot_depotId_articleId_date_key`(`depotId`, `articleId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PackagingStock` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `empties` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `owedToSupplier` DECIMAL(14, 3) NOT NULL DEFAULT 0,

    UNIQUE INDEX `PackagingStock_depotId_packagingId_key`(`depotId`, `packagingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PackagingMovement` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `packagingId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NULL,
    `supplierId` VARCHAR(191) NULL,
    `type` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `sourceType` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PackagingMovement_tenantId_depotId_packagingId_idx`(`tenantId`, `depotId`, `packagingId`),
    INDEX `PackagingMovement_sourceType_sourceId_idx`(`sourceType`, `sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payment` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `number` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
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

    INDEX `Payment_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaymentAllocation` (
    `id` VARCHAR(191) NOT NULL,
    `paymentId` VARCHAR(191) NOT NULL,
    `saleId` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(16, 2) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CashSession` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `openedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `openingFloat` DECIMAL(16, 2) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `expected` DECIMAL(16, 2) NULL,
    `counted` DECIMAL(16, 2) NULL,
    `countDetail` JSON NULL,
    `difference` DECIMAL(16, 2) NULL,
    `differenceReason` VARCHAR(191) NULL,

    INDEX `CashSession_tenantId_depotId_openedAt_idx`(`tenantId`, `depotId`, `openedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CashEntry` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `depotId` VARCHAR(191) NOT NULL,
    `cashSessionId` VARCHAR(191) NULL,
    `date` DATE NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(16, 2) NOT NULL,
    `mode` VARCHAR(191) NOT NULL DEFAULT 'cash',
    `label` VARCHAR(191) NOT NULL,
    `attachmentUrl` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'validated',
    `sourceType` VARCHAR(191) NULL,
    `sourceId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CashEntry_tenantId_depotId_date_idx`(`tenantId`, `depotId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RebateRule` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `direction` VARCHAR(191) NOT NULL,
    `method` VARCHAR(191) NOT NULL,
    `basis` VARCHAR(191) NOT NULL,
    `value` DECIMAL(16, 3) NOT NULL DEFAULT 0,
    `tiers` JSON NULL,
    `tierMode` VARCHAR(191) NULL,
    `target` DECIMAL(16, 3) NULL,
    `filters` JSON NULL,
    `period` VARCHAR(191) NOT NULL,
    `startDate` DATE NOT NULL,
    `endDate` DATE NULL,
    `conditions` JSON NULL,
    `exclusive` BOOLEAN NOT NULL DEFAULT false,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RebateStatement` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `ruleId` VARCHAR(191) NOT NULL,
    `direction` VARCHAR(191) NOT NULL,
    `partyId` VARCHAR(191) NOT NULL,
    `periodStart` DATE NOT NULL,
    `periodEnd` DATE NOT NULL,
    `volume` DECIMAL(16, 3) NOT NULL,
    `amount` DECIMAL(16, 2) NOT NULL,
    `detail` JSON NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'calculated',
    `settled` DECIMAL(16, 2) NOT NULL DEFAULT 0,
    `needsRecalc` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `validatedById` VARCHAR(191) NULL,
    `validatedAt` DATETIME(3) NULL,

    INDEX `RebateStatement_tenantId_direction_periodStart_idx`(`tenantId`, `direction`, `periodStart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Notification` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `role` ENUM('ADMIN', 'MANAGER', 'CASHIER', 'STOREKEEPER', 'SALES', 'DRIVER', 'ACCOUNTANT') NULL,
    `type` VARCHAR(191) NOT NULL,
    `message` VARCHAR(191) NOT NULL,
    `link` VARCHAR(191) NULL,
    `read` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Notification_tenantId_userId_read_idx`(`tenantId`, `userId`, `read`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Company` ADD CONSTRAINT `Company_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Tax` ADD CONSTRAINT `Tax_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Depot` ADD CONSTRAINT `Depot_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_customRoleId_fkey` FOREIGN KEY (`customRoleId`) REFERENCES `CustomRole`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_depotId_fkey` FOREIGN KEY (`depotId`) REFERENCES `Depot`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Article` ADD CONSTRAINT `Article_packagingId_fkey` FOREIGN KEY (`packagingId`) REFERENCES `Packaging`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticlePrice` ADD CONSTRAINT `ArticlePrice_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CustomerPackagingBalance` ADD CONSTRAINT `CustomerPackagingBalance_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Sale` ADD CONSTRAINT `Sale_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SaleLine` ADD CONSTRAINT `SaleLine_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `Sale`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SalePackaging` ADD CONSTRAINT `SalePackaging_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `Sale`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Purchase` ADD CONSTRAINT `Purchase_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchaseLine` ADD CONSTRAINT `PurchaseLine_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `Purchase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PurchasePackaging` ADD CONSTRAINT `PurchasePackaging_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `Purchase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PackagingReturnLine` ADD CONSTRAINT `PackagingReturnLine_returnId_fkey` FOREIGN KEY (`returnId`) REFERENCES `PackagingReturn`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Stock` ADD CONSTRAINT `Stock_articleId_fkey` FOREIGN KEY (`articleId`) REFERENCES `Article`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentAllocation` ADD CONSTRAINT `PaymentAllocation_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentAllocation` ADD CONSTRAINT `PaymentAllocation_saleId_fkey` FOREIGN KEY (`saleId`) REFERENCES `Sale`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
