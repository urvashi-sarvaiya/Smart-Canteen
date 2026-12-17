import { z } from 'zod';
import { customerTypes } from '../models/fields.js';
import { HttpError } from '../middleware/errors.js';

export const name = z.string().trim().min(1).max(120).regex(/^[^\p{Cc}]+$/u);
export const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
const passwordInput = z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72);
export const password = passwordInput.refine((value) => value.length >= 12);

const details = {
  phoneNumber: z.string().trim().regex(/^\+?[1-9]\d{7,14}$/),
  collegeId: z.string().trim().min(1).max(64).regex(/^[\p{L}\p{N}._/-]+$/u).toUpperCase(),
  customerType: z.enum(customerTypes),
};

export const register = z.strictObject({ name, email, password, ...details });
export const googleProfile = z.strictObject({ name: name.optional(), ...details });
export const login = z.strictObject({ email, password: passwordInput });
export const change = z.strictObject({ currentPassword: passwordInput, newPassword: password });
export const admin = z.strictObject({ name, email, password });

export function validate(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      const field = result.error.issues[0].path[0];
      const message = ['newPassword', 'password'].includes(field)
        ? 'Invalid password. New passwords require at least 12 characters and at most 72 bytes.'
        : field ? `Invalid or missing ${field}.` : 'Invalid request fields.';
      throw new HttpError(400, message);
    }
    request.body = result.data;
    next();
  };
}
