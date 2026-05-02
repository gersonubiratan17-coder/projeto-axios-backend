// src/routes/wallet.routes.js
import { Router } from "express";
import {
  getWalletInfo,
  postSendUsdc,
} from "../controllers/wallet.controller.js";
import { authRequiredMerchantKey } from "../middleware/auth.js";
import { rateLimitGlobal } from "../middleware/rateLimit.js";

const router = Router();

// ==================================================================
// ROTAS DE GESTÃO DE FUNDOS (CRÍTICAS)
// Requer: Autenticação + Rate Limit
// ==================================================================

// GET /wallet/info -> Saldo e Endereço
router.get(
    "/info", 
    rateLimitGlobal,        // Proteção anti-spam
    authRequiredMerchantKey, // Proteção de acesso (OBRIGATÓRIA)
    getWalletInfo
);

// POST /wallet/send-usdc -> Saque Manual
// ATENÇÃO: Em produção real, recomenda-se que esta rota seja
// acessível apenas por uma "Admin Key" específica ou VPN, 
// mas a authRequiredMerchantKey já evita o roubo público.
router.post(
    "/send-usdc", 
    rateLimitGlobal,
    authRequiredMerchantKey, // O "Cadeado" que faltava
    postSendUsdc
);

export default router;