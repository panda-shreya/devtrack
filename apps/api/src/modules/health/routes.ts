import { Router } from "express";
import { getApiHealth } from "./controller.js";

export function createHealthRouter(): Router {
  const router = Router();
  router.get("/", getApiHealth);
  return router;
}
