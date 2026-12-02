import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  return res.redirect("/uploads");
});

export default router;
