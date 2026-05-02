// src/utils/signature.js
import crypto from "crypto";

/**
 * 1. Criar Assinatura (Smart)
 * Aceita tanto Objeto quanto Buffer/String crua
 */
export function signPayload(payload, secret) {
  let dataToSign;

  if (Buffer.isBuffer(payload)) {
    dataToSign = payload;
  } else if (typeof payload === 'string') {
    dataToSign = payload;
  } else {
    // Se for objeto, converte (mas cuidado com ordem das chaves)
    dataToSign = JSON.stringify(payload);
  }

  return crypto.createHmac("sha256", secret).update(dataToSign).digest("hex");
}

/**
 * 2. Validar Assinatura
 * Uso seguro com Timing Safe Equal
 */
export function verifySignature(rawBody, receivedSignature, secret) {
  if (!receivedSignature || !rawBody) return false;

  // Recalcula o hash usando o corpo CRU (Raw) que chegou
  const expected = signPayload(rawBody, secret);

  const a = Buffer.from(receivedSignature);
  const b = Buffer.from(expected);

  if (a.length !== b.length) return false;
  
  return crypto.timingSafeEqual(a, b);
}

// O Middleware antigo 'verifyWebhookMiddleware' pode ser removido daqui
// pois agora validamos dentro do webhook.controller.js usando o rawBody