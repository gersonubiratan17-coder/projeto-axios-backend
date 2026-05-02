// src/validators/paymentLink.validators.js
import { z } from "zod";

const createLinkSchema = z.object({
  title: z.string().min(3, "O título deve ter pelo menos 3 caracteres").max(100),
  description: z.string().max(500).optional(),
  price_brl: z.number().positive("O preço deve ser maior que zero"),
  brand_color: z.string().regex(/^#[0-9A-F]{6}$/i, "Cor inválida").optional(),
  slug: z.string().min(3).regex(/^[a-z0-9-]+$/, "Slug deve conter apenas letras minúsculas, números e hifens").optional(),
  checkout_config: z.object({
    collect_name: z.boolean().optional(),
    collect_email: z.boolean().optional(),
    collect_cpf: z.boolean().optional(),
    collect_phone: z.boolean().optional(),
    collect_address: z.boolean().optional()
  }).optional()
});

export function validateCreateLink(req, res, next) {
  const result = createLinkSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error.issues[0].message });
  }
  req.body = result.data;
  next();
}