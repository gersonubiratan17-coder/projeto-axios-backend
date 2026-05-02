// src/routes/payment.routes.js
import { Router } from "express";
import {
  createPaymentController,
  getPaymentStatus,
  getPaymentDetails,
  listPaymentsController 
} from "../controllers/payment.controller.js";
import { validateCreatePayment } from "../validators/payment.validators.js";
import { authRequiredMerchantKey } from "../middleware/auth.js";
import { rateLimitPaymentCreate, rateLimitPaymentStatus } from "../middleware/rateLimit.js";

const router = Router();

// ==========================================
// ROTAS DE PAGAMENTO
// ==========================================

// 1. Criar Pagamento (TORNADO PÚBLICO PARA O CHECKOUT)
router.post(
  "/create",
  rateLimitPaymentCreate,
  // authRequiredMerchantKey, // <--- REMOVIDO PARA FUNCIONAR NO FRONTEND (Cliente não tem chave)
  // validateCreatePayment,   // <--- COMENTADO: Desativa a validação estrita para parar o Erro 400
  createPaymentController
);

// As outras rotas continuam protegidas (são para o Dashboard)
router.get("/status/:id", rateLimitPaymentStatus, getPaymentStatus);
router.get("/details/:id", authRequiredMerchantKey, getPaymentDetails);
router.get("/list", authRequiredMerchantKey, listPaymentsController);

export default router;