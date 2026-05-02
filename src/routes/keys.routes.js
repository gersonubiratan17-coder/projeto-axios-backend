// src/routes/keys.routes.js
import { Router } from "express";
import {
  createApiKey,
  listApiKeys,
  rotateApiKey,
} from "../controllers/keys.controller.js";
import { authRequiredMerchantKey } from "../middleware/auth.js";
import { rateLimitGlobal } from "../middleware/rateLimit.js";

const router = Router();

// TODAS AS ROTAS REQUEREM AUTH AGORA
// Ninguém cria chave sem ser autenticado.
// (O primeiro cadastro do merchant será feito por uma rota especial de /auth/signup que faremos depois)

router.post("/create", rateLimitGlobal, authRequiredMerchantKey, createApiKey);
router.get("/list", rateLimitGlobal, authRequiredMerchantKey, listApiKeys);
router.post("/rotate", rateLimitGlobal, authRequiredMerchantKey, rotateApiKey);

export default router;