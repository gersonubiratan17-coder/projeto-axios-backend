// src/utils/hash.js
import crypto from "crypto";

export function hashApiKey(apiKey) {
  return crypto.createHash("sha256").update(apiKey).digest("hex");
}

/**
 * Compara uma chave em texto plano com o hash do banco
 */
export function compareKey(plainKey, hash) {
  const computedHash = hashApiKey(plainKey);
  // timingSafeEqual evita ataques de tempo (Side-Channel)
  return crypto.timingSafeEqual(
    Buffer.from(computedHash),
    Buffer.from(hash)
  );
}