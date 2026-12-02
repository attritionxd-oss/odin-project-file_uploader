import { body, param } from "express-validator";

export const validateCreateDirectory = [
  body("name")
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage("Directory must be between 1 and 100 characters.")
    .matches(/^[a-zA-Z0-9 _.-]+$/)
    .withMessage("Directory name contains invalid characters."),
  body("parentId")
    .optional()
    .isUUID()
    .withMessage("Invalid parent directory ID."),
];

export const validateRenameFile = [
  param("id").isUUID().withMessage("Invalid file ID."),
  body("name")
    .trim()
    .isLength({ min: 1, max: 150 })
    .withMessage("File name must be between 1 and 150 characters."),
];

export const validateIdParam = [
  param("id").isUUID().withMessage("Invalid resource ID."),
];

export const validateShareToggle = [
  param("id").isUUID().withMessage("Invalid resource ID."),
  body("isShared")
    .toBoolean()
    .isBoolean()
    .withMessage("isShared must be a boolean."),
];
