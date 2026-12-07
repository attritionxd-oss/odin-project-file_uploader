/* eslint-disable no-console */

import { fileURLToPath } from "node:url";
import { prisma } from "#lib/prisma.js";
import { hashPassword } from "#utils/passwordUtils.js";
import { rawUsers } from "./rawUsers.js";

const PASSWORDS_BY_ROLE = {
  ADMIN: process.env.SEED_ADMIN_PASSWORD || "admin123",
  MODERATOR: process.env.SEED_MOD_PASSWORD || "mod123",
  MEMBER: process.env.SEED_USER_PASSOWRD || "member123",
};

function getPasswordForRole(role, username) {
  const plainPassword = PASSWORDS_BY_ROLE[role];
  if (!plainPassword) {
    throw new Error(
      `No seed password configured for role "${role}" (user: ${username}).`,
    );
  }
  return plainPassword;
}

async function seed({ resetPasswords = false } = {}) {
  if (process.env.NODE_ENV !== "production") {
    throw new Error(
      `Refusing to run production seed script outside production (NODE_ENV="${process.env.NODE_ENV ?? "undefined"}").`,
    );
  }

  const targetUsernames = rawUsers.map((u) => u.username);

  const existingUsers = await prisma.user.findMany({
    where: {
      username: {
        in: targetUsernames,
      },
    },
    select: { username: true },
  });

  if (existingUsers.length > 0) {
    const found = existingUsers.map((u) => u.username).join(", ");
    console.log(`Skipping production seed: users already exist (${found}).`);
  }

  for (const rawUser of rawUsers) {
    const { ...dataPayload } = rawUser;
    const needsPasswordHash = Boolean(resetPasswords);
    const credentials = needsPasswordHash
      ? await hashPassword(
          getPasswordForRole(dataPayload.role, dataPayload.username),
        )
      : null;

    try {
      const user = await prisma.user.upsert({
        where: { username: dataPayload.username },
        create: {
          ...dataPayload,
          ...(credentials
            ? { hash: credentials.hash, salt: credentials.salt }
            : {}),
          ...(dataPayload.status === "TERMINATED"
            ? { deletedAt: new Date(Date.now()) }
            : {}),
        },
        update: {
          ...dataPayload,
          ...(dataPayload.status === "TERMINATED"
            ? { deletedAt: new Date(Date.now()) }
            : {}),
        },
      });

      if (!user) {
        throw new Error("Error creating user:", rawUser.username);
      }

      console.log(`Seeded: id: ${user.id} username: ${rawUser.username}`);
    } catch (error) {
      console.error("[SEED USER ERROR]", error);
    }
  }
}

const isDirectExecution = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectExecution) {
  const resetPasswords = process.argv.includes("--reset-passwords");

  seed({ resetPasswords })
    .catch((error) => {
      console.error("[SEED ERROR]", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
