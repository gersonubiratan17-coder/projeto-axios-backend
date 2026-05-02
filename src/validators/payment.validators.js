// src/validators/payment.validators.js
import { z } from "zod";

const createPaymentSchema = z.object({
  // merchant_id público (ex: loja_rabby_1234)
  merchant_id: z.string().trim().min(3, "ID do merchant inválido").max(255),
  
  // Aceita string "150.00" ou number 150.00, converte para Number
  amount_brl: z.union([z.string(), z.number()])
    .transform((v) => Number(v))
    .refine((n) => !isNaN(n) && n > 0, "O valor deve ser um número positivo maior que zero"),
});

export function validateCreatePayment(req, res, next) {
  const result = createPaymentSchema.safeParse(req.body);

  if (!result.success) {
    // Retorna o primeiro erro encontrado de forma clara
    return res.status(400).json({ 
        success: false, 
        error: result.error.issues[0].message 
    });
  }

  // Substitui o body pelos dados limpos e tipados
  req.body = result.data;
  next();
}