// src/routes/webhook.routes.js
import { Router } from "express";
import { webhookPaymentHandler } from "../controllers/webhook.controller.js";
import { rateLimitWebhook } from "../middleware/rateLimit.js";

const router = Router();

/**
 * Rota de Recebimento de Notificações
 * - Rate Limit específico (mais permissivo que o global, mas existe)
 * - Validação de Assinatura HMAC (feita no Controller)
 */
router.post(
    "/payment", 
    rateLimitWebhook, // <-- Proteção Anti-DDoS
    webhookPaymentHandler
);

export default router;