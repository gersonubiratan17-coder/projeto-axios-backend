// src/middleware/rateLimit.js
import rateLimit from "express-rate-limit";

// Função helper para lidar com IPs atrás de proxy (Cloudflare/AWS/Vercel)
const keyGenerator = (req) => {
    return req.headers["x-forwarded-for"] || req.connection.remoteAddress;
};

/**
 * Rate limit global de segurança
 */
export const rateLimitGlobal = rateLimit({
  windowMs: 10 * 1000, // 10s
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator, // Fix Proxy
  message: { error: "Muitas requisições. Acalme-se." }
});

/**
 * Proteção crítica: Criação de Pagamento
 * Impede scripts de inundarem seu banco de dados
 */
export const rateLimitPaymentCreate = rateLimit({
  windowMs: 60 * 1000, // 1 minuto
  max: 20, // 20 pagamentos por minuto por IP
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
  message: { error: "Limite de criação de pagamentos excedido." }
});

/**
 * Rota pública de status (polling do frontend)
 */
export const rateLimitPaymentStatus = rateLimit({
  windowMs: 5 * 1000, // 5 segundos
  max: 50, // Permite polling agressivo do frontend, mas com teto
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
});

/**
 * Webhook (Precisa ser mais permissivo para não perder notificações)
 */
export const rateLimitWebhook = rateLimit({
  windowMs: 60 * 1000, 
  max: 60, // 1 por segundo é razoável
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
});