-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_email_key`(`email`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Category` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MenuItem` (
    `id` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `price` INTEGER NOT NULL,
    `imageUrl` VARCHAR(191) NULL,
    `isAvailable` BOOLEAN NOT NULL DEFAULT true,
    `stock` INTEGER NULL,
    `prepMinutes` INTEGER NOT NULL DEFAULT 10,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,

    INDEX `MenuItem_categoryId_idx`(`categoryId`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Order` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `codeDate` VARCHAR(191) NOT NULL,
    `token` VARCHAR(191) NOT NULL,
    `customerName` VARCHAR(191) NOT NULL,
    `customerPhone` VARCHAR(191) NOT NULL,
    `note` TEXT NULL,
    `paymentMethod` ENUM('QRIS', 'CASH') NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'PENDING_VALIDATION', 'PAYMENT_NOT_RECEIVED', 'PAID', 'ORDERED', 'PREPARING', 'READY', 'COMPLETED', 'EXPIRED', 'NO_SHOW') NOT NULL,
    `subtotal` INTEGER NOT NULL,
    `uniqueCode` INTEGER NOT NULL DEFAULT 0,
    `totalAmount` INTEGER NOT NULL,
    `pendingAmountKey` INTEGER NULL,
    `pickupSlot` DATETIME(3) NOT NULL,
    `expiresAt` DATETIME(3) NULL,
    `paymentProofUrl` VARCHAR(191) NULL,
    `paidClaimedAt` DATETIME(3) NULL,
    `validatedAt` DATETIME(3) NULL,
    `validatedById` VARCHAR(191) NULL,
    `cashReceivedAt` DATETIME(3) NULL,
    `readyAt` DATETIME(3) NULL,
    `onTheWayAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Order_token_key`(`token`),
    UNIQUE INDEX `Order_pendingAmountKey_key`(`pendingAmountKey`),
    INDEX `Order_status_pickupSlot_idx`(`status`, `pickupSlot`),
    INDEX `Order_customerPhone_idx`(`customerPhone`),
    INDEX `Order_status_expiresAt_idx`(`status`, `expiresAt`),
    UNIQUE INDEX `Order_codeDate_code_key`(`codeDate`, `code`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderItem` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `menuItemId` VARCHAR(191) NOT NULL,
    `nameSnap` VARCHAR(191) NOT NULL,
    `priceSnap` INTEGER NOT NULL,
    `qty` INTEGER NOT NULL,
    `note` VARCHAR(191) NULL,

    INDEX `OrderItem_orderId_idx`(`orderId`),
    INDEX `OrderItem_menuItemId_idx`(`menuItemId`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderEvent` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `fromStatus` ENUM('PENDING_PAYMENT', 'PENDING_VALIDATION', 'PAYMENT_NOT_RECEIVED', 'PAID', 'ORDERED', 'PREPARING', 'READY', 'COMPLETED', 'EXPIRED', 'NO_SHOW') NULL,
    `toStatus` ENUM('PENDING_PAYMENT', 'PENDING_VALIDATION', 'PAYMENT_NOT_RECEIVED', 'PAID', 'ORDERED', 'PREPARING', 'READY', 'COMPLETED', 'EXPIRED', 'NO_SHOW') NOT NULL,
    `actor` VARCHAR(191) NOT NULL,
    `note` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrderEvent_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DailyCounter` (
    `codeDate` VARCHAR(191) NOT NULL,
    `lastSeq` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`codeDate`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SlotUsage` (
    `slotStart` DATETIME(3) NOT NULL,
    `activeCount` INTEGER NOT NULL DEFAULT 0,
    `cashCount` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`slotStart`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomerFlag` (
    `phone` VARCHAR(191) NOT NULL,
    `noShowCount` INTEGER NOT NULL DEFAULT 0,
    `cashBlocked` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`phone`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StoreSettings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `storeName` VARCHAR(191) NOT NULL DEFAULT 'Sego Bebek Cak Dul',
    `address` VARCHAR(191) NULL,
    `mapsUrl` VARCHAR(191) NULL,
    `contactWhatsapp` VARCHAR(191) NULL,
    `qrisImageUrl` VARCHAR(191) NULL,
    `isOpenManual` BOOLEAN NOT NULL DEFAULT true,
    `openTime` VARCHAR(191) NOT NULL DEFAULT '09:00',
    `closeTime` VARCHAR(191) NOT NULL DEFAULT '20:00',
    `slotIntervalMinutes` INTEGER NOT NULL DEFAULT 15,
    `slotCapacity` INTEGER NOT NULL DEFAULT 5,
    `minLeadMinutes` INTEGER NOT NULL DEFAULT 20,
    `lastOrderBeforeClose` INTEGER NOT NULL DEFAULT 30,
    `qrisPayWindowMinutes` INTEGER NOT NULL DEFAULT 15,
    `pickupToleranceMinutes` INTEGER NOT NULL DEFAULT 30,
    `cashEnabled` BOOLEAN NOT NULL DEFAULT true,
    `cashMaxAmount` INTEGER NOT NULL DEFAULT 100000,
    `cashMaxActivePerPhone` INTEGER NOT NULL DEFAULT 1,
    `cashQuotaPerSlot` INTEGER NOT NULL DEFAULT 2,
    `cashBlockAfterNoShows` INTEGER NOT NULL DEFAULT 2,
    `requireOtpForCash` BOOLEAN NOT NULL DEFAULT false,
    `termsText` TEXT NULL,

    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Notification` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NULL,
    `toPhone` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `provider` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OtpCode` (
    `phone` VARCHAR(191) NOT NULL,
    `codeHash` VARCHAR(191) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `verifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`phone`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MenuItem` ADD CONSTRAINT `MenuItem_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_menuItemId_fkey` FOREIGN KEY (`menuItemId`) REFERENCES `MenuItem`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrderEvent` ADD CONSTRAINT `OrderEvent_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

