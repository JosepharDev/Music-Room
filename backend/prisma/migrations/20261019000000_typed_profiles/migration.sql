-- DropEnum
DROP TYPE IF EXISTS "Visibility";

-- CreateEnum
CREATE TYPE "ProfileVisibility" AS ENUM ('PUBLIC', 'FRIENDS', 'PRIVATE');

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "age" INTEGER,
ADD COLUMN     "ageVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "city" TEXT,
ADD COLUMN     "cityVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "country" TEXT,
ADD COLUMN     "countryVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "emailVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "musicalPreferences" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "musicalPreferencesVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "usernameVisibility" "ProfileVisibility" NOT NULL DEFAULT 'PUBLIC';

-- Note on legacy JSON columns (publicInfo, friendsInfo, privateInfo):
-- These legacy JSON columns are preserved in the table for backward compatibility.
-- Migration or conversion of any existing legacy JSON payload content to the new typed columns
-- is deferred and left unexecuted as legacy usage status is outside current verification scope.
-- They will not be dropped in this migration.