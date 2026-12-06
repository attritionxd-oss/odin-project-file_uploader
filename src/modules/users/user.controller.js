import userService from "#services/users/user.service.js";
import { renderWithLayout } from "#modules/renderer/renderHelper.js";
import { formatTimestamp } from "#utils/formatTimestamp.js";
import { hashPassword, verifyPassword } from "#utils/passwordUtils.js";
import { matchedData } from "express-validator";

export const userController = {
  showRegister: (req, res) => {
    renderWithLayout(res, "outlets/users/register", {
      title: "Sign up",
      fields: {},
      error: null,
    });
  },

  register: async (req, res, next) => {
    const validationErrors = req.validationErrors;

    if (validationErrors?.length > 0) {
      return renderWithLayout(res, "outlets/users/register", {
        title: "Sign up",
        fields: req.body,
        error: validationErrors,
      });
    }

    try {
      const { username, firstName, lastName, password } = matchedData(req);

      const { hash, salt } = await hashPassword(password);

      const newUser = await userService.registerUser({
        username,
        firstName,
        lastName,
        hash,
        salt,
      });

      if (!newUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.register]
          User could not be created.
          Path ${req.path};
          Body: ${{ username, firstName, lastName }}
        `);
        return next(error);
      }

      delete newUser.hash;
      delete newUser.salt;

      req.login(newUser, (err) => {
        if (err) {
          return next(err);
        }

        return renderWithLayout(res, "outlets/users/register-success", {
          title: "Registration successful!",
          user: newUser,
          currentUser: newUser,
          isAuthenticated: req.isAuthenticated(),
          showSuccessHeader: true,
          error: null,
        });
      });
    } catch (error) {
      next(error);
    }
  },

  showSelfActivation: async (req, res, next) => {
    try {
      const newUser = await userService.getById(req.user.id);
      if (!newUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.showSelfActivation]
          User could not found.
          Path ${req.path}
        `);
        return next(error);
      }
      return renderWithLayout(res, "outlets/users/register-success", {
        title: "Account activation",
        user: newUser,
        showSuccessHeader: false,
        error: null,
      });
    } catch (error) {
      next(error);
    }
  },

  selfActivation: async (req, res, next) => {
    try {
      const validationErrors = req.validationErrors;

      if (validationErrors?.length > 0) {
        return renderWithLayout(res, "outlets/users/register-success", {
          title: "Account activation",
          user: req.user,
          showSuccessHeader: false,
          error: validationErrors,
        });
      }

      const { secretcode } = matchedData(req);

      const codeMatch = process.env.ACTIVATION_SECRET_CODE === secretcode;

      if (!codeMatch) {
        return renderWithLayout(res, "outlets/users/register-success", {
          title: "Account activation",
          user: req.user,
          showSuccessHeader: false,
          error: [
            {
              type: "custom",
              value: "redacted",
              msg: "Secret code is incorrect.",
              path: "secretcode",
              location: "body",
            },
          ],
        });
      }

      const activatedUser = await userService.activate(req.user.id);
      if (!activatedUser) {
        const error = new Error(`User #${req.user.id} was not found.`);
        error.statusCode = 404;
        return next(error);
      } else {
        delete activatedUser.hash;
        delete activatedUser.salt;
        res.locals.currentUser = activatedUser;
        res.locals.isActivated = activatedUser.status === "ACTIVATED";
      }

      return renderWithLayout(res, "outlets/users/activate-success", {
        title: "Activation successful",
        user: res.locals.currentUser,
      });
    } catch (error) {
      next(error);
    }
  },

  showOwnProfile: (req, res) => {
    const user = req.user;

    return renderWithLayout(res, "outlets/users/profile", {
      title: "Edit Profile",
      notification: null,
      fields: user,
      error: null,
    });
  },

  updateOwnProfile: async (req, res, next) => {
    const validationErrors = req.validationErrors;

    if (validationErrors?.length > 0) {
      return renderWithLayout(res, "outlets/users/profile", {
        title: "Edit Profile",
        notification: null,
        fields: { ...req.body, username: req.user.username },
        error: validationErrors,
      });
    }

    try {
      const { firstName, lastName } = matchedData(req);

      const updatedUser = await userService.updateProfile(req.user.id, {
        firstName,
        lastName,
      });
      if (!updatedUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.updateOwnProfile]
          User could not be created. Try again later. 
          Path ${req.path};
          Body: ${req.body}
        `);
        return next(error);
      }

      return renderWithLayout(res, "outlets/users/profile", {
        title: "Edit Profile",
        notification: [{ msg: "Profile has been updated." }],
        fields: { firstName, lastName, username: req.user.username },
        error: null,
      });
    } catch (error) {
      next(error);
    }
  },

  showPasswordChange: (req, res) => {
    return renderWithLayout(res, "outlets/users/password-change", {
      title: "Change Password",
      notification: null,
      error: null,
    });
  },

  passwordChange: async (req, res, next) => {
    const validationErrors = req.validationErrors;

    if (validationErrors?.length > 0) {
      return renderWithLayout(res, "outlets/users/password-change", {
        title: "Change Password",
        notification: null,
        error: validationErrors,
      });
    }

    try {
      const { current_password, new_password } = matchedData(req);

      const storedUser = await userService.getById(req.user.id);
      if (!storedUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.passwordChange > get storedUser]
          User's password could not be updated.
          Path ${req.path};
        `);
        return next(error);
      }

      const passwordMatch = await verifyPassword(
        current_password,
        storedUser.hash,
        storedUser.salt,
      );
      if (!passwordMatch) {
        const passwordMatchError = [
          {
            type: "field",
            value: "",
            msg: "Current Password is incorrect.",
            path: "current_password",
            location: "body",
          },
        ];

        return renderWithLayout(res, "outlets/users/password-change", {
          title: "Change Password",
          notification: null,
          error: passwordMatchError,
        });
      }
      const { hash, salt } = await hashPassword(new_password);

      const updatedUser = await userService.changePassword(req.user.id, {
        hash,
        salt,
      });
      if (!updatedUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.passwordChange > changePassword]
          User's password could not be updated.
          Path ${req.path};
        `);
        return next(error);
      }

      return renderWithLayout(res, "outlets/users/password-change", {
        title: "Change Password",
        notification: [{ msg: "Password has been updated." }],
        error: null,
      });
    } catch (error) {
      next(error);
    }
  },

  manageUsers: async (req, res, next) => {
    try {
      const allowedSortFields = {
        id: "id",
        username: "username",
        firstName: "firstName",
        lastName: "lastName",
        fullName: "fullName",
        status: "status",
        role: "role",
        created: "created",
      };

      const sortQuery = req.query.sort;
      const orderQuery = req.query.order?.toLowerCase();

      const currentSort = allowedSortFields[sortQuery] ? sortQuery : "created";
      const field = allowedSortFields[currentSort];
      const order = orderQuery === "desc" ? "desc" : "asc";

      const users = await userService.getAll({
        includeDeleted: true,
        field,
        order,
      });
      if (!users) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.manageUsers]
          Users could not be loaded.
          Path ${req.path};
        `);
        return next(error);
      }

      const getSortUrl = (columnKey) => {
        const isCurrentColumn = currentSort === columnKey;
        const nextOrder = isCurrentColumn && order === "asc" ? "desc" : "asc";
        return `?sort=${columnKey}&order=${nextOrder}`;
      };

      const usersWithFormatting = users.map((user) => {
        delete user.hash;
        delete user.salt;
        return {
          ...user,
          status: user.status.toLowerCase().replaceAll("_", " "),
          role: user.role.toLowerCase(),
          created_at__formatted: !user.createdAt
            ? ""
            : formatTimestamp(user.createdAt, { variant: "medium" }),
          updated_at__formatted: !user.updatedAt
            ? ""
            : formatTimestamp(user.updatedAt, { variant: "medium" }),
          deleted_at__formatted: !user.deletedAt
            ? ""
            : formatTimestamp(user.deletedAt, { variant: "medium" }),
        };
      });

      renderWithLayout(res, "outlets/admin/manage-users", {
        title: "User management",
        users: usersWithFormatting,
        currentSort,
        currentOrder: order,
        getSortUrl,
      });
    } catch (error) {
      next(error);
    }
  },

  activateUser: async (req, res, next) => {
    try {
      const user_id = req.params.id;
      if (!user_id) {
        const error = new Error(`User #${user_id} was not found.`);
        error.statusCode = 404;
        return next(error);
      }

      const user = await userService.getById(user_id);
      if (!user) {
        const error = new Error(`User #${user_id} was not found.`);
        error.statusCode = 404;
        return next(error);
      }

      const activatedUser = await userService.activate(user.id);
      if (!activatedUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.terminateUser > adminTerminate]
          User #${user_id} does not exist or was deleted.
          Path ${req.path};
        `);
        return next(error);
      }

      res.redirect("/users/manage");
    } catch (error) {
      next(error);
    }
  },

  terminateUser: async (req, res, next) => {
    try {
      const user_id = req.params.id;
      if (!user_id) {
        const error = new Error(`User #${user_id} was not found.`);
        error.statusCode = 404;
        return next(error);
      }

      const user = await userService.getById(user_id);
      if (!user) {
        const error = new Error(`User #${user_id} was not found.`);
        error.statusCode = 404;
        return next(error);
      }

      const terminatedUser = await userService.terminate(user.id);
      if (!terminatedUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.terminateUser > adminTerminate]
          User #${user_id} does not exist or was deleted.
          Path ${req.path};
        `);
        return next(error);
      }

      res.redirect("/users/manage");
    } catch (error) {
      next(error);
    }
  },

  restoreUser: async (req, res, next) => {
    try {
      const user_id = req.params.id;
      if (!user_id) {
        const error = new Error(`User #${user_id} was not found.`);
        error.statusCode = 404;
        return next(error);
      }

      const user = await userService.getById(user_id);
      if (!user) {
        const error = new Error(`User #${user_id} was not found.`);
        error.statusCode = 404;
        return next(error);
      }

      const restoredUser = await userService.activate(user.id);
      if (!restoredUser) {
        const error = new Error("Internal Server Error");
        error.statusCode = 500;

        console.error(`[userController.restoreUser > adminActivate]
          User #${user_id} does not exist or was deleted.
          Path ${req.path};
        `);
        return next(error);
      }

      res.redirect("/users/manage");
    } catch (error) {
      next(error);
    }
  },
};
