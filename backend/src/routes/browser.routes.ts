import { Router } from "express";
import type { BrowserController } from "../controllers/browser.controller";

export function createBrowserRoutes(controller: BrowserController): Router {
  const router = Router();

  router.post("/start", controller.startBrowser);
  router.post("/stop", controller.stopBrowser);
  router.get("/status", controller.getStatus);

  return router;
}
