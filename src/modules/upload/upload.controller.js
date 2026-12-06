import { formatTimestamp } from "#utils/formatTimestamp.js";
import { matchedData } from "express-validator";
import {
  buildCollisionSafeKey,
  buildUserBucketName,
  createStorageAdapter,
} from "#services/storage/storage.service.js";
import { renderWithLayout } from "#modules/renderer/renderHelper.js";
import {
  ALLOWED_SHARE_DURATIONS,
  computeExpirationTimestamp,
} from "#utils/computeExpirationTimestamp.js";
import { validateUuidV4 } from "#utils/validateUuidv4.js";

const DISPLAYABLE_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function buildShareUrl(req, fileId, { type = "files" } = {}) {
  const ALLOWED_TYPES = {
    files: "files",
    directories: "directories",
  };
  const protocol = req.get("x-forwarded-proto") || req.protocol || "http";
  const host = req.get("x-forwarded-host") || req.get("host") || "localhost";
  return `${protocol}://${host}/uploads/${ALLOWED_TYPES[type]}/${fileId}/share`;
}

export function createUploadController({
  prisma,
  storage = createStorageAdapter(),
}) {
  function isDirectoryShareActive(dir, now = new Date()) {
    if (!dir || !dir.isShared) return false;
    if (!dir.shareExpiresAt) return true;
    return now < new Date(dir.shareExpiresAt);
  }

  async function isDirectoryEffectivelyShared(directoryId) {
    const now = new Date();
    let currentId = directoryId;

    while (currentId) {
      const dir = await prisma.directory.findUnique({
        where: { id: currentId },
        select: {
          id: true,
          isShared: true,
          shareExpiresAt: true,
          parentId: true,
        },
      });
      if (!dir) break;
      if (isDirectoryShareActive(dir, now)) return true;
      currentId = dir.parentId;
    }
    return false;
  }

  async function canUserReadFile(file, userId) {
    if (userId && file.ownerId === userId) return true;
    if (file.isShared) return true;

    if (file.directoryId) {
      const userCanReadFile = await isDirectoryEffectivelyShared(
        file.directoryId,
      );
      return userCanReadFile;
    }
    return false;
  }

  function getImageDisplayUrl(file) {
    if (!file || !DISPLAYABLE_IMAGE_MIME_TYPES.has(file.mimeType)) {
      return null;
    }
    return `/uploads/files/${file.id}/download`;
  }

  function isFileEffectivelyShared(file) {
    if (!file) return false;
    if (file.isShared) return true;

    /* note: directory-level share override
     *  uncomment this if the contents of a shared directory should be viewable,
     *  i.e., regardless of individual file isShared status, all files within a
     *  directory with `isShared = true` will be shared
     */
    /* 
    if (file.directoryId) {
      const dir = await isDirectoryEffectivelyShared(file.directoryId);
      return dir;
    }
    */
    return false;
  }

  return {
    getImageDisplayUrl,
    buildShareUrl,
    async listWorkspace(req, res, next) {
      try {
        const parentId = req.query.dirId || null;
        const [directoriesRaw, filesRaw, currentDirRaw] = await Promise.all([
          prisma.directory.findMany({
            where: { ownerId: req.user.id, parentId },
            orderBy: { name: "asc" },
          }),
          prisma.fileItem.findMany({
            where: { ownerId: req.user.id, directoryId: parentId },
            orderBy: { createdAt: "desc" },
          }),
          !parentId
            ? {}
            : prisma.directory.findUnique({
                where: { ownerId: req.user.id, id: parentId },
              }),
        ]);

        const now = new Date();
        const directories = directoriesRaw.map((dir) => {
          const active = isDirectoryShareActive(dir, now);
          const shareUrl = buildShareUrl(req, dir.id, { type: "directories" });
          const createdAtFmt = !dir.createdAt
            ? null
            : formatTimestamp(dir.createdAt, { variant: "medium" });
          const updatedAtFmt = !dir.updatedAt
            ? null
            : formatTimestamp(dir.updatedAt, { variant: "medium" });
          const shareExpiresAtFmt = !dir.shareExpiresAt
            ? "n/a"
            : formatTimestamp(dir.shareExpiresAt, { variant: "medium" });

          const dirMetaFmt = JSON.stringify(
            {
              Name: dir.name,
              Created: createdAtFmt,
              Updated: updatedAtFmt,
              Shared: dir.isShared ? "Yes" : "No",
              Expires: shareExpiresAtFmt,
            },
            null,
            2,
          )
            .replaceAll(`"`, "")
            .replaceAll("{", "")
            .replaceAll("}", "")
            .replaceAll("  ", "")
            .trim();

          return {
            ...dir,
            isShared: active,
            shareUrl,
            shareExpiresAt: active ? dir.shareExpiresAt : null,
            shareExpiresAtFmt: active ? shareExpiresAtFmt : null,
            createdAtFmt,
            updatedAtFmt,
            dirMetaFmt,
          };
        });

        const files = filesRaw.map((file) => {
          const type = file.mimeType.includes("/")
            ? file.mimeType.split("/")[0]
            : file.mimetype;
          const displayUrl = getImageDisplayUrl(file);
          const shareUrl = buildShareUrl(req, file.id);
          // only using KB-based formatting since uploads are limited to 1 MB
          const sizeKBytes =
            file.sizeBytes > 0
              ? String(file.sizeBytes / 1000).split(".")
              : file.sizeBytes;
          const sizeKBytesFmt =
            file.sizeBytes > 0
              ? `${sizeKBytes[0]}.${sizeKBytes[1].split("").slice(0, 1)}`
              : file.sizeBytes;
          const createdAtFmt = !file.createdAt
            ? null
            : formatTimestamp(file.createdAt, { variant: "medium" });
          const updatedAtFmt = !file.updatedAt
            ? null
            : formatTimestamp(file.updatedAt, { variant: "medium" });

          const fileMetaFmt = JSON.stringify(
            {
              Filename: file.name,
              Type: file.type,
              Size: `${sizeKBytesFmt} KB`,
              Created: createdAtFmt,
              Updated: createdAtFmt,
              Shared: file.isShared ? "Yes" : "No",
            },
            null,
            2,
          )
            .replaceAll(`"`, "")
            .replaceAll("{", "")
            .replaceAll("}", "")
            .replaceAll("  ", "")
            .trim();

          return {
            ...file,
            displayUrl,
            shareUrl,
            type,
            sizeKBytesFmt,
            createdAtFmt,
            updatedAtFmt,
            fileMetaFmt,
          };
        });

        const currentDir = {
          ...currentDirRaw,
          id: currentDirRaw.id,
          name: currentDirRaw.name,
          shareUrl: !currentDirRaw.id
            ? undefined
            : buildShareUrl(req, parentId, {
                type: "directories",
              }),
        };

        const renameFeedback = req.flash("renameError");
        const newDirFeedback = req.flash("directoryNameError");

        if (req.accepts("html") && !req.xhr) {
          return res.render("layouts/uploads/uploads", {
            title: "My Files",
            user: req.user,
            currentDirId: parentId,
            currentDir,
            directories,
            files,
            renameFeedback,
            newDirFeedback,
            errors: [],
          });
        }
        return res.json({ currentDirId: parentId, directories: files });
      } catch (error) {
        return next(error);
      }
    },

    async viewSharedDirectory(req, res, next) {
      try {
        const dirId = req.params.id;
        const directory = await prisma.directory.findUnique({
          where: { id: dirId },
          include: {
            fileItems: true,
          },
        });
        if (!directory) {
          const error = new Error("Directory not found.");
          error.statusCode = 404;
          return next(error);
        }
        const { username, firstName, lastName } = await prisma.user.findUnique({
          where: { id: directory.ownerId },
        });

        const isShared = await isDirectoryEffectivelyShared(directory.id);
        const isOwner = Boolean(req.user && req.user.id === directory.ownerId);
        if (!isShared && !isOwner) {
          const error = new Error("This directory is not shared.");
          error.statusCode = req.user ? 403 : 401;
          return next(error);
        }

        const files = directory.fileItems.map((file) => {
          const type = file.mimeType.includes("/")
            ? file.mimeType.split("/")[0]
            : file.mimetype;
          const displayUrl = getImageDisplayUrl(file);
          const shareUrl = buildShareUrl(req, file.id);
          // only using KB-based formatting since uploads are limited to 1 MB
          const sizeKBytes =
            file.sizeBytes > 0
              ? String(file.sizeBytes / 1000).split(".")
              : file.sizeBytes;
          const sizeKBytesFmt =
            file.sizeBytes > 0
              ? `${sizeKBytes[0]}.${sizeKBytes[1].split("").slice(0, 1)}`
              : file.sizeBytes;
          const createdAtFmt = !file.createdAt
            ? null
            : formatTimestamp(file.createdAt, { variant: "medium" });
          const updatedAtFmt = !file.updatedAt
            ? null
            : formatTimestamp(file.updatedAt, { variant: "medium" });

          const fileMetaFmt = JSON.stringify(
            {
              Filename: file.name,
              Type: file.type,
              Size: `${sizeKBytesFmt} KB`,
              Created: createdAtFmt,
              Updated: createdAtFmt,
              Shared: file.isShared ? "Yes" : "No",
            },
            null,
            2,
          )
            .replaceAll(`"`, "")
            .replaceAll("{", "")
            .replaceAll("}", "")
            .replaceAll("  ", "")
            .trim();

          return {
            ...file,
            displayUrl,
            shareUrl,
            type,
            sizeKBytesFmt,
            createdAtFmt,
            updatedAtFmt,
            fileMetaFmt,
          };
        });

        if (req.accepts("html") && !req.xhr) {
          return renderWithLayout(res, "outlets/uploads/shared-directory", {
            title: directory.name,
            owner: { username, firstName, lastName },
            directory,
            files,
            errors: [],
          });
        }
      } catch (error) {
        return next(error);
      }
    },

    async viewSharedFile(req, res, next) {
      try {
        const fileRaw = await prisma.fileItem.findUnique({
          where: { id: req.params.id },
        });
        if (!fileRaw) {
          const error = new Error("File not found.");
          error.statusCode = 404;
          return next(error);
        }
        const file = {
          ...fileRaw,
          createdAtFmt: !fileRaw.createdAt
            ? null
            : formatTimestamp(fileRaw.createdAt, { variant: "medium" }),
          updatedAtFmt: !fileRaw.updatedAt
            ? null
            : formatTimestamp(fileRaw.updatedAt, { variant: "medium" }),
          type: fileRaw.mimeType.includes("/")
            ? fileRaw.mimeType.split("/")[0]
            : fileRaw.mimeType,
        };

        const isShared = await isFileEffectivelyShared(file);
        const isOwner = Boolean(req.user && req.user.id === file.ownerId);

        if (!isShared && !isOwner) {
          const error = new Error(
            "This file is not shared. Ask the file owner to share the file.",
          );
          error.statusCode = req.user ? 403 : 401;
          return next(error);
        }

        const type = file.mimeType.includes("/")
          ? file.mimeType.split("/")[0]
          : file.mimetype;
        const imageUrl = DISPLAYABLE_IMAGE_MIME_TYPES.has(file.mimeType)
          ? `/uploads/files/${file.id}/download`
          : null;
        if (req.accepts("html") && !req.xhr) {
          return renderWithLayout(res, "outlets/uploads/shared-file", {
            title: file.name,
            file,
            type,
            isShared,
            imageUrl,
            downloadUrl: `uploads/files/${file.id}/download`,
            errors: [],
          });
        }
        return res.json({ file });
      } catch (error) {
        return next(error);
      }
    },

    async createDirectory(req, res, next) {
      const redirectWithError = (status, message, dirId) => {
        req.flash("directoryNameError", {
          name: req.body?.name ?? "",
          message,
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(dirId ? `/uploads?dirId=${dirId}` : "/uploads");
        }
        return res.status(status).json({ error: message });
      };

      try {
        const normalizedParentId = req.body?.parentId || null;
        let redirectToId = "";
        if (Boolean(normalizedParentId) && !validateUuidV4(req.body.parentId)) {
          const error = new Error("Directory not found.");
          error.statusCode = 404;
          return next(error);
        } else {
          redirectToId = req.body?.parentId;
        }

        const validationErrors = req.validationErrors;
        if (validationErrors?.length > 0) {
          return redirectWithError(422, validationErrors[0].msg, redirectToId);
        }

        const { name, parentId } = matchedData(req);

        if (parentId) {
          const parent = await prisma.directory.findFirst({
            where: { id: parentId, ownerId: req.user.id },
          });
          if (!parent) {
            const error = new Error("Parent directory not found.");
            error.statusCode = 404;
            return next(error);
          }
        }

        const directory = await prisma.directory.create({
          data: {
            name,
            parentId: parentId,
            ownerId: req.user.id,
          },
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(
            parentId ? `/uploads?dirId=${parentId}` : "/uploads",
          );
        }

        return res.status(201).json({ directory });
      } catch (error) {
        return next(error);
      }
    },

    async uploadFile(req, res, next) {
      try {
        if (!req.file) {
          const error = new Error("No file provided.");
          error.statusCode = 400;
          return next(error);
        }

        const validationErrors = req.validationErrors;
        if (validationErrors?.length > 0) {
          const error = new Error(validationErrors[0].msg);
          error.statusCode = 422;
          return next(error);
        }

        const directoryId = req.body.directoryId || null;
        if (directoryId) {
          const dir = await prisma.directory.findFirst({
            where: { id: directoryId, ownerId: req.user.id },
          });
          if (!dir) {
            const error = new Error("Target directory not found.");
            error.statusCode = 404;
            return next(error);
          }
        }

        const bucketName = buildUserBucketName(req.user.id);
        const storageKey = buildCollisionSafeKey({
          directoryId,
          originalname: req.file.originalname,
        });

        await storage.ensureBucket({ bucket: bucketName, isPublic: false });
        await storage.uploadObject({
          bucket: bucketName,
          key: storageKey,
          buffer: req.file.buffer,
          contentType: req.file.mimetype,
        });

        const fileItem = await prisma.fileItem.create({
          data: {
            name: req.file.originalname,
            storageKey,
            bucketName,
            mimeType: req.file.mimetype,
            sizeBytes: req.file.size,
            ownerId: req.user.id,
            directoryId,
          },
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(
            directoryId ? `/uploads?dirId=${directoryId}` : "/uploads",
          );
        }
        return res.status(201).json({ file: fileItem });
      } catch (error) {
        return next(error);
      }
    },

    async downloadFile(req, res, next) {
      try {
        const file = await prisma.fileItem.findUnique({
          where: { id: req.params.id },
        });
        if (!file) {
          const error = new Error("File not found.");
          error.statusCode = 404;
          return next(error);
        }

        const allowed = await canUserReadFile(file, req.user?.id);
        if (!allowed) {
          const error = new Error("Access denied.");
          error.statusCode = req.user ? 403 : 401;
          return next(error);
        }

        const object = await storage.downloadObject({
          bucket: file.bucketName,
          key: file.storageKey,
        });

        res.setHeader("Content-Type", file.mimeType || object.contentType);
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${encodeURIComponent(file.name)}"`,
        );
        return res.status(200).send(object.buffer);
      } catch (error) {
        return next(error);
      }
    },

    async renameFile(req, res, next) {
      try {
        const fileId = req.params.id;

        const redirectWithError = (status, message, dirId) => {
          req.flash("renameError", {
            fileId,
            name: req.body?.name ?? "",
            message,
          });

          if (req.accepts("html") && !req.xhr) {
            return res.redirect(dirId ? `/uploads?dirId=${dirId}` : "/uploads");
          }
          return res.status(status).json({ error: message, fileId });
        };

        const validationErrors = req.validationErrors;
        let redirectToId = "";
        if (!validateUuidV4(req.body.redirectToId)) {
          const error = new Error("Directory not found.");
          error.statusCode = 404;
          return next(error);
        } else {
          redirectToId = req.body.redirectToId;
        }
        if (validationErrors?.length > 0) {
          return redirectWithError(422, validationErrors[0].msg, redirectToId);
        }

        const { name: submittedName } = matchedData(req);

        const existing = await prisma.fileItem.findUnique({
          where: { id: fileId },
        });
        if (!existing) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("File not found.");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(404).json({ error: "File not found" });
        }
        if (existing.ownerId !== req.user.id) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("Forbidden");
            error.statusCode = 403;
            return next(error);
          }
          return res.status(403).json({ error: "Forbidden" });
        }

        const updated = await prisma.fileItem.update({
          where: { id: existing.id },
          data: { name: submittedName },
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(
            existing.directoryId
              ? `/uploads?dirId=${existing.directoryId}`
              : "/uploads",
          );
        }
        return res.json({ file: updated });
      } catch (error) {
        return next(error);
      }
    },

    async setFileShared(req, res, next) {
      try {
        const existing = await prisma.fileItem.findUnique({
          where: { id: req.params.id },
        });
        if (!existing) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("File not found.");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(404).json({ error: "File not found" });
        }
        if (existing.ownerId !== req.user.id) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("Forbidden");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(403).json({ error: "Forbidden" });
        }

        const updated = await prisma.fileItem.update({
          where: { id: existing.id },
          data: { isShared: Boolean(!existing.isShared) },
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(
            existing.directoryId
              ? `/uploads?dirId=${existing.directoryId}`
              : "/uploads",
          );
        }
        return res.json({ file: updated });
      } catch (error) {
        return next(error);
      }
    },

    async setDirectoryShared(req, res, next) {
      try {
        const existing = await prisma.directory.findUnique({
          where: { id: req.params.id },
        });
        if (!existing) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("Directory not found.");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(404).json({ error: "Directory not found" });
        }
        if (existing.ownerId !== req.user.id) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("Forbidden");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(403).json({ error: "Forbidden" });
        }

        const { isShared, duration } = matchedData(req);
        const nextShared = Boolean(isShared);
        let shareExpiresAt = null;

        if (nextShared) {
          if (!ALLOWED_SHARE_DURATIONS.has(duration)) {
            const error = new Error(
              "Duration must be one of 1d, 7d, 10d, 30d, 3m, 6m, 1y.",
            );
            error.statusCode = 422;
            return next(error);
          }
          shareExpiresAt = computeExpirationTimestamp(duration);
        }

        const updated = await prisma.directory.update({
          where: { id: existing.id },
          data: { isShared: nextShared, shareExpiresAt },
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(
            existing.parentId
              ? `/uploads?dirId=${existing.parentId}`
              : "/uploads",
          );
        }
        return res.json({ directory: updated });
      } catch (error) {
        return next(error);
      }
    },

    async deleteFile(req, res, next) {
      try {
        const existing = await prisma.fileItem.findUnique({
          where: { id: req.params.id },
        });
        if (!existing) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("File not found.");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(404).json({ error: "File not found" });
        }
        if (existing.ownerId !== req.user.id) {
          if (req.accepts("html") && !req.xhr) {
            const error = new Error("Forbidden");
            error.statusCode = 404;
            return next(error);
          }
          return res.status(403).json({ error: "Forbidden" });
        }

        await storage.deleteObject({
          bucket: existing.bucketName,
          key: existing.storageKey,
        });

        await prisma.fileItem.delete({
          where: { id: existing.id },
        });

        if (req.accepts("html") && !req.xhr) {
          return res.redirect(
            existing.directoryId
              ? `/uploads?dirId=${existing.directoryId}`
              : "/uploads",
          );
        }
        return res.status(200).json({ deleted: true, id: existing.id });
      } catch (error) {
        return next(error);
      }
    },
  };
}
