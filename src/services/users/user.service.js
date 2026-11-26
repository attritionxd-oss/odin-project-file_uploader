import { prisma } from "#lib/prisma.js";

const userService = {
  registerUser: async ({ username, firstName, lastName, hash, salt }) => {
    const user = await prisma.user.create({
      data: {
        username,
        firstName,
        lastName,
        hash,
        salt,
      },
    });

    return user;
  },

  getAll: async ({
    includeDeleted = false,
    field = "username",
    order = "asc",
  } = {}) => {
    const ORDER_BY = {
      username: { username: order },
      id: { id: order },
      firstName: { firstName: order },
      lastName: { lastName: order },
      fullName: undefined,
      status: { status: order },
      role: { role: order },
      created: { createdAt: order },
      updated: { updatedAt: order },
      deleted: { deletedAt: order },
    };
    if (!Object.keys(ORDER_BY).includes(field)) {
      throw new Error("`field` must be a valid field.");
    }

    const usersRaw = await prisma.user.findMany({
      where: { ...(includeDeleted ? {} : { NOT: { status: "TERMINATED" } }) },
      orderBy: ORDER_BY[field],
    });

    const users = usersRaw.map((user) => {
      const parts = [user.firstName, user.lastName]
        .map((part) => part?.trim())
        .filter(Boolean);

      return {
        ...user,
        fullName: parts.length > 0 ? parts.join(" ") : user.username,
      };
    });

    if (field === "fullName") {
      const direction = order === "desc" ? -1 : 1;
      users.sort(
        (a, b) =>
          direction *
          a.fullName.localeCompare(b.fullName, undefined, {
            sensitivity: "base",
          }),
      );
    }

    return users;
  },

  getAllUsernames: async () => {
    /**
     * performance note
     * while this works well for small apps, apps with more users may perform
     * better using `getByUsername`
     * (instead of loading all usernames into memory)
     * (note: to drop the hash and salt in the returned data)
     */
    const users = await prisma.user.findMany();
    return users.map((user) => user.username);
  },

  getById: async (id) => {
    if (!id) {
      throw new Error("`id` must be specified.");
    }
    if (typeof id !== "string") {
      throw new Error("`id` must be a string.");
    }
    const user = await prisma.user.findUnique({
      where: { id },
    });
    return user;
  },

  getByUsername: async (username) => {
    if (!username || username === "") {
      throw new Error("`username` must be specified.");
    }
    if (typeof username !== "string") {
      throw new Error("`username` must be a string.");
    }
    const user = await prisma.user.findUnique({ where: { username } });
    return user;
  },

  activate: async (targetUserId = null) => {
    if (!targetUserId) {
      throw new Error("`targetUserId` must be specified.");
    }
    if (typeof targetUserId !== "string") {
      throw new Error("`targetUserId` must be a string.");
    }

    if (!(await prisma.user.findUnique({ where: { id: targetUserId } }))) {
      return null;
    }
    const user = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        status: "ACTIVATED",
        updatedAt: new Date(Date.now()),
        deletedAt: null,
      },
    });
    return user;
  },

  updateRole: async (id, { role = "MEMBER" }) => {
    if (!id) {
      throw new Error("`id` must be specified.");
    }
    if (typeof id !== "string") {
      throw new Error("`id` must be a string.");
    }

    const validUser = await prisma.user.findUnique({
      where: { id: id, status: "ACTIVATED" },
    });
    if (!validUser) {
      return null;
    }
    const user = await prisma.user.update({
      where: { id },
      data: {
        role,
        updatedAt: new Date(Date.now()),
      },
    });
    return user;
  },

  terminate: async (id) => {
    if (!id) {
      throw new Error("`id` must be specified.");
    }
    if (typeof id !== "string") {
      throw new Error("`id` must be a string.");
    }
    const validateUser = await prisma.user.findUnique({ where: { id } });
    if (!validateUser || validateUser.status === "TERMINATED") {
      return null;
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        status: "TERMINATED",
        updatedAt: new Date(Date.now()),
        deletedAt: new Date(Date.now()),
      },
    });
    return user;
  },

  updateProfile: async (id, { firstName = "", lastName = "" } = {}) => {
    if (!id) {
      throw new Error("`id` must be specified.");
    }
    if (typeof firstName !== "string") {
      throw new Error("`firstName` must be a string.");
    }
    if (typeof lastName !== "string") {
      throw new Error("`lastName` must be a string.");
    }
    const validateUser = await prisma.user.findUnique({ where: { id } });
    if (!validateUser) {
      return null;
    }
    if (validateUser.status !== "ACTIVATED") {
      throw new Error("User must be active.");
    }
    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(firstName !== "" ? { firstName } : {}),
        ...(lastName !== "" ? { lastName } : {}),
        updatedAt: new Date(Date.now()),
      },
    });
    return user;
  },

  changePassword: async (id, { hash = null, salt = null } = {}) => {
    if (!id) {
      throw new Error("`id` must be specified.");
    }
    const validateUser = await prisma.user.findUnique({ where: { id } });
    if (!validateUser) {
      return null;
    }
    if (validateUser.status !== "ACTIVATED") {
      throw new Error("User must be active.");
    }

    const user = await prisma.user.update({
      where: { id },
      data: { hash, salt },
    });
    return user;
  },
};

export default userService;
