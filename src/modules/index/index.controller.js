import { renderWithLayout } from "#modules/renderer/renderHelper.js";
import { prisma } from "#lib/prisma.js";

export const indexController = {
  index: async (req, res, next) => {
    try {
      const users = await prisma.user.findMany({
        orderBy: {
          id: "asc",
        },
      });
      renderWithLayout(res, "outlets/index-page", {
        title: "Homepage",
        users,
        error: null,
      });
    } catch (error) {
      next(error);
    }
  },
};
