// src/utils/crypto.js
import crypto from "crypto";
import "dotenv/config";

const ALGORITHM = "aes-256-gcm";
const MASTER_KEY_HEX = process.env.ENCRYPTION_KEY; 

if (!MASTER_KEY_HEX || MASTER_KEY_HEX.length !== 64) {
  throw new Error("ENCRYPTION_KEY inválida. Gere uma chave de 32 bytes em hex.");
}

const MASTER_KEY = Buffer.from(MASTER_KEY_HEX, "hex");

export function encryptData(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, MASTER_KEY, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

export function decryptData(encryptedString) {
  if (!encryptedString) return null;
  const parts = encryptedString.split(":");
  if (parts.length !== 3) return null;
  const [ivHex, authTagHex, contentHex] = parts;
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, MASTER_KEY, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
    let decrypted = decipher.update(contentHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch (err) {
    console.error("Falha na descriptografia:", err.message);
    return null;
  }
}