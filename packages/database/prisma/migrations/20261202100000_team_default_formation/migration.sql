-- Two more systems of play, and the Team default a new Match lineup opens with.

ALTER TYPE "Formation" ADD VALUE 'F_5_4_1';
ALTER TYPE "Formation" ADD VALUE 'F_3_4_3';

ALTER TABLE "Team" ADD COLUMN "defaultFormation" "Formation" NOT NULL DEFAULT 'F_4_3_3';
