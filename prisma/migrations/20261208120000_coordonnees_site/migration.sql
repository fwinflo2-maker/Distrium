-- AlterTable
ALTER TABLE `PlatformSettings` ADD COLUMN `contactWhatsapp` VARCHAR(191) NULL,
    ADD COLUMN `contactEmail` VARCHAR(191) NULL,
    ADD COLUMN `legalName` VARCHAR(191) NULL,
    ADD COLUMN `legalAddress` VARCHAR(191) NULL,
    ADD COLUMN `legalRegistration` VARCHAR(191) NULL,
    ADD COLUMN `legalDirector` VARCHAR(191) NULL;
