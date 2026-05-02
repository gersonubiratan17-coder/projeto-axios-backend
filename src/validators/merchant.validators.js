// src/validators/merchant.validators.js
import { z } from "zod";
import { isAddress } from "ethers";

// --- SCHEMA DE CADASTRO (SIGNUP) ---
const signupSchema = z.object({
    name: z.string().min(3, "Nome muito curto").max(255),
    email: z.string().email("Email inválido").max(255),
    
    // Validação estrita de endereço Polygon
    settlement_address: z.string().refine((val) => isAddress(val), {
        message: "Endereço de carteira inválido (deve ser formato 0x...)",
    }).transform((val) => val.toLowerCase()),
    
    password: z.string().min(8, "Senha deve ter no mínimo 8 caracteres"),
    
    // Webhook é opcional no cadastro
    webhook_url: z.string().url("URL inválida").optional().or(z.literal("")),
});

export function validateMerchantSignup(req, res, next) {
    const result = signupSchema.safeParse(req.body);

    if (!result.success) {
        const errorMsg = result.error.issues.map(i => i.message).join(" | ");
        return res.status(400).json({ success: false, error: errorMsg });
    }

    req.body = result.data;
    next();
}

// --- SCHEMA DE LOGIN (NOVO) ---
const loginSchema = z.object({
    email: z.string().email("Email inválido"),
    password: z.string().min(1, "Senha obrigatória")
});

export function validateMerchantLogin(req, res, next) {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
        // Retorna erro simples se faltar dados
        return res.status(400).json({ success: false, error: "Dados de login inválidos." });
    }

    req.body = result.data;
    next();
}