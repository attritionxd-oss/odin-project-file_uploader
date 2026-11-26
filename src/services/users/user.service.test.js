// prettier-ignore
import { describe, beforeAll, beforeEach, afterAll, it, expect } from "@jest/globals";
import { prisma } from "#lib/prisma.js";
import userService from "./user.service.js";

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE "User" RESTART IDENTITY CASCADE`,
  );
});

afterAll(async () => {
  await prisma.$disconnect;
});

describe("User Service Layer Integration", () => {
  const nonExistentId = "some-id";
  const invalidaIdType = 99;
  const adminPayload = {
    username: "test_admin",
    firstName: "test",
    lastName: "admin",
    hash: "some long hash",
    salt: "some random salt",
  };
  const userPayload1 = {
    username: "test_user1",
    firstName: "test",
    lastName: "user1",
    hash: "some long hash",
    salt: "some random salt",
  };
  const userPayload2 = {
    username: "test_user2",
    firstName: "test",
    lastName: "user2",
    hash: "some long hash",
    salt: "some random salt",
  };

  describe("registerUser()", () => {
    it("should always create a user with default role and status", async () => {
      const user1 = await userService.registerUser(userPayload1);
      expect(user1).toMatchObject({
        ...userPayload1,
        role: "MEMBER",
        status: "PENDING_ACTIVATION",
      });

      const user2 = await userService.registerUser(adminPayload);
      expect(user2).toMatchObject({
        ...adminPayload,
        role: "MEMBER",
        status: "PENDING_ACTIVATION",
      });
    });
  });

  describe("getAll()", () => {
    it("should return data from a seeded table", async () => {
      await userService.registerUser(userPayload1);
      await userService.registerUser(adminPayload);

      const data = await userService.getAll();

      expect(data).toMatchObject([adminPayload, userPayload1]);

      // expect results to be sorted by username
      expect(data.map((record) => record.username)).toMatchObject([
        "test_admin",
        "test_user1",
      ]);
    });

    it("should return all records including terminated ones", async () => {
      await userService.registerUser(userPayload1);
      await userService.registerUser(userPayload2);
      await userService.registerUser(adminPayload);

      await prisma.user.update({
        where: { username: userPayload2.username },
        data: { status: "TERMINATED", deletedAt: new Date(Date.now()) },
      });

      const data = await userService.getAll({
        includeDeleted: true,
        field: "created",
        order: "desc",
      });

      expect(
        data.map((record) => ({
          username: record.username,
          status: record.status,
        })),
      ).toMatchObject([
        { username: adminPayload.username, status: "PENDING_ACTIVATION" },
        { username: userPayload2.username, status: "TERMINATED" },
        { username: userPayload1.username, status: "PENDING_ACTIVATION" },
      ]);
    });

    it("should return all records sorted by fullName", async () => {
      await userService.registerUser(userPayload1);
      await userService.registerUser(userPayload2);
      await userService.registerUser(adminPayload);

      const data = await userService.getAll({
        includeDeleted: true,
        field: "fullName",
        order: "asc",
      });
      expect(data).toMatchObject([
        { username: adminPayload.username },
        { username: userPayload1.username },
        { username: userPayload2.username },
      ]);
    });

    it("should return records' username if first and last names are empty strings", async () => {
      await userService.registerUser({
        username: "test_user3",
      });

      expect(await userService.getAll()).toMatchObject([
        { fullName: "test_user3" },
      ]);
    });

    it("should throw an error if invalid `field` is passed", async () => {
      await expect(
        userService.getAll({ field: "non-existent field" }),
      ).rejects.toThrow("`field` must be a valid field.");
    });
  });

  describe("getAllUsernames()", () => {
    it("should return an array of strings containing all existing usernames", async () => {
      await userService.registerUser(userPayload1);
      await userService.registerUser(userPayload2);

      const usernames = await userService.getAllUsernames();
      expect(usernames).toBeInstanceOf(Array);
      expect(usernames.every((name) => typeof name === "string")).toBe(true);
      expect(usernames).toMatchObject(["test_user1", "test_user2"]);
    });

    it("should return an empty array when table is empty", async () => {
      const emptyArr = await userService.getAllUsernames();
      expect(emptyArr).toHaveLength(0);
      expect(emptyArr).toBeInstanceOf(Array);
    });
  });

  describe("getById()", () => {
    it("should return data when table is seeded", async () => {
      const user = await userService.registerUser(userPayload1);

      expect(await userService.getById(user.id)).toMatchObject(userPayload1);
    });

    it("should return null when specified ID is not found", async () => {
      expect(await userService.getById(nonExistentId)).toBeNull();
    });

    it("should throw an error if no ID is passed", async () => {
      await expect(userService.getById(null)).rejects.toThrow(
        "`id` must be specified",
      );
    });

    it("should throw an error if ID is not a string", async () => {
      expect.assertions(2);

      try {
        await userService.getById(invalidaIdType);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`id` must be a string.");
      }
    });
  });

  describe("getByUsername()", () => {
    it("should return data when table is seeded", async () => {
      await userService.registerUser(userPayload1);

      expect(
        await userService.getByUsername(userPayload1.username),
      ).toMatchObject(userPayload1);
    });

    it("should return null when specified ID is not found", async () => {
      expect(await userService.getByUsername("non-existent-id")).toBeNull();
    });

    it("should throw an error if no username is passed", async () => {
      await expect(userService.getByUsername(null)).rejects.toThrow(
        "`username` must be specified.",
      );
    });

    it("should throw an error if username is not a string", async () => {
      await expect(userService.getByUsername(invalidaIdType)).rejects.toThrow(
        "`username` must be a string.",
      );
    });
  });

  describe("activate()", () => {
    it("should update a record, setting it to 'ACTIVATED'", async () => {
      const user = await userService.registerUser(userPayload1);

      const activated = await userService.activate(user.id);

      expect(activated).toBeDefined();
      expect(activated.status).toBe("ACTIVATED");
      expect(activated).toMatchObject(userPayload1);
    });

    it("should reactivate by setting status='ACTIVATED' deletedAt=null", async () => {
      const user = await userService.registerUser(userPayload1);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          status: "TERMINATED",
          updatedAt: new Date(Date.now()),
          deletedAt: new Date(Date.now()),
        },
      });

      const reactivated = await userService.activate(user.id);

      expect(reactivated.status).toBe("ACTIVATED");
      expect(reactivated.deletedAt).toBeNull();
    });

    it("should return null when specified ID is not found", async () => {
      expect(await userService.activate(nonExistentId)).toBeNull();
    });

    it("should throw an error if no target user ID is passed", async () => {
      expect.assertions(2);

      try {
        await userService.activate(null);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`targetUserId` must be specified.");
      }
    });

    it("should throw an error if target user ID is not a string", async () => {
      expect.assertions(2);

      try {
        await userService.activate(invalidaIdType);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`targetUserId` must be a string.");
      }
    });
  });

  describe("updateRole()", () => {
    it("should change the user's role if user is active", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      const reRoled = await userService.updateRole(user.id, {
        role: "MODERATOR",
      });

      expect(reRoled).toMatchObject({
        role: "MODERATOR",
        status: "ACTIVATED",
      });
    });

    it("should return null if user is not active", async () => {
      const user = await userService.registerUser(userPayload1);

      expect(
        await userService.updateRole(user.id, { role: "MODERATOR" }),
      ).toBeNull();
    });

    it("should return null when specified ID is not found", async () => {
      expect(
        await userService.updateRole(nonExistentId, { role: "MODERATOR" }),
      ).toBeNull();
    });

    it("should throw an error if no target user ID is passed", async () => {
      expect.assertions(2);

      try {
        await userService.updateRole(null, { role: "MODERATOR" });
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`id` must be specified.");
      }
    });

    it("should throw an error if ID is not a number", async () => {
      expect.assertions(2);

      try {
        await userService.updateRole(invalidaIdType, { role: "MODERATOR" });
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`id` must be a string.");
      }
    });
  });

  describe("terminate()", () => {
    it("should fill deletedAt with current timestamp and status='TERMINATED'", async () => {
      const user = await userService.registerUser(userPayload1);

      const terminated = await userService.terminate(user.id);

      expect(terminated).toMatchObject({
        status: "TERMINATED",
      });
      expect(terminated.deletedAt).not.toBeNull();
    });

    it("should return null when specified ID is not found", async () => {
      expect(await userService.terminate(nonExistentId)).toBeNull();
    });

    it("should return null when user is already terminated", async () => {
      const user = await userService.registerUser(userPayload1);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          status: "TERMINATED",
          updatedAt: new Date(Date.now()),
          deletedAt: new Date(Date.now()),
        },
      });

      const terminateAttempt = await userService.terminate(user.id);
      expect(terminateAttempt).toBeNull();
    });

    it("should throw an error if no ID is passed", async () => {
      expect.assertions(2);

      try {
        await userService.terminate(null);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`id` must be specified.");
      }
    });

    it("should throw an error if ID is not a string", async () => {
      expect.assertions(2);

      try {
        await userService.terminate(invalidaIdType);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`id` must be a string.");
      }
    });
  });

  describe("updateProfile()", () => {
    it("should update the firstName and lastName", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      const updated = await userService.updateProfile(user.id, {
        firstName: "new first name",
        lastName: "new last_name",
      });

      expect(updated).toMatchObject({
        firstName: "new first name",
        lastName: "new last_name",
      });
    });

    it("should update the firstName", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      const updated = await userService.updateProfile(user.id, {
        firstName: "new first name",
      });

      expect(updated).toMatchObject({
        firstName: "new first name",
        lastName: userPayload1.lastName,
      });
    });

    it("should update the lastName", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      const updated = await userService.updateProfile(user.id, {
        lastName: "new last_name",
      });

      expect(updated).toMatchObject({
        firstName: userPayload1.firstName,
        lastName: "new last_name",
      });
    });

    it("should result to no changes if first and last name is omitted", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      const updated = await userService.updateProfile(user.id);

      expect(updated).toMatchObject(userPayload1);
    });

    it("should throw when user is not activated", async () => {
      const user = await userService.registerUser(userPayload1);

      expect.assertions(1);
      await expect(
        userService.updateProfile(user.id, { firstName: "new first name" }),
      ).rejects.toThrow("User must be active.");
    });

    it("should throw an error if first name is not a string", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      expect.assertions(1);
      await expect(
        userService.updateProfile(user.id, { firstName: 99 }),
      ).rejects.toThrow("`firstName` must be a string.");
    });

    it("should throw an error if last name is not a string", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      expect.assertions(1);
      await expect(
        userService.updateProfile(user.id, { lastName: 99 }),
      ).rejects.toThrow("`lastName` must be a string.");
    });

    it("should return null when specified ID is not found", async () => {
      expect(
        await userService.updateProfile(nonExistentId, { firstName: "new" }),
      ).toBeNull();
    });

    it("should throw an error if no ID is passed", async () => {
      expect.assertions(1);
      await expect(userService.updateProfile(null)).rejects.toThrow(
        "`id` must be specified.",
      );
    });
  });

  describe("changePassword()", () => {
    it("should update the password", async () => {
      const user = await userService.registerUser(userPayload1);
      await userService.activate(user.id);

      const updated = await userService.changePassword(user.id, {
        hash: "new long hash",
        salt: "new random salt",
      });

      expect(updated).toMatchObject({
        hash: "new long hash",
        salt: "new random salt",
        status: "ACTIVATED",
      });
    });

    it("should return null when specified ID is not found", async () => {
      expect(
        await userService.changePassword(nonExistentId, {
          hash: "new long hash",
          salt: "new random salt",
        }),
      ).toBeNull();
    });

    it("should throw when user is not activated", async () => {
      const user = await userService.registerUser(userPayload1);

      expect.assertions(1);
      await expect(
        userService.changePassword(user.id, {
          hash: "new long hash",
          salt: "new random salt",
        }),
      ).rejects.toThrow("User must be active.");
    });

    it("should throw an error if no ID is passed", async () => {
      expect.assertions(2);

      try {
        await userService.changePassword(null, { hash: "h", salt: "s" });
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect(await error.message).toBe("`id` must be specified.");
      }
    });
  });
});
