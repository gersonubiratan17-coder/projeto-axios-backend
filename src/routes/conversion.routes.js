import { Router } from "express";
import { convertCurrencyHandler } from "../controllers/conversion.controller.js"; // Agora aponta pro Controller
import { rateLimitGlobal } from "../middleware/rateLimit.js";

const router = Router();

// GET /convert/:amount
router.get("/:amount", rateLimitGlobal, convertCurrencyHandler);

export default router;