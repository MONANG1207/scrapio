import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.'),
  email: z.string().trim().email('Enter a valid work email address.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
  role: z.enum(['seller', 'buyer']),
  businessName: z.string().trim().min(2, 'Enter your factory or business name.'),
});

export const businessProfileSchema = z.object({
  displayName: z.string().trim().min(2, 'Display name is required.'),
  legalName: z.string().trim().min(2, 'Legal registered name is required.'),
  businessType: z.enum([
    'factory',
    'manufacturer',
    'recycler',
    'processor',
    'industrial_buyer',
  ]),
  city: z.string().trim().min(2, 'City is required.'),
  state: z.string().trim().min(2, 'State is required.'),
  gstin: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(val),
      'Enter a valid 15-character GSTIN or leave blank if not applicable.'
    ),
});

export const createListingSchema = z.object({
  categoryId: z.string().min(1, 'Select an industrial scrap category.'),
  title: z.string().trim().min(5, 'Enter a descriptive material title (min 5 chars).'),
  gradeOrCondition: z.string().trim().min(2, 'Describe grade or condition.'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero.'),
  unit: z.enum(['MT', 'kg', 'lot']),
  broadLocation: z.string().trim().min(2, 'Enter industrial area / city.'),
  availabilityWindow: z.string().trim().min(3, 'Enter preferred pickup window.'),
  description: z.string().trim().min(10, 'Provide material details (min 10 chars).'),
});

export const submitOfferSchema = z.object({
  offeredQuantity: z.coerce.number().positive('Offered quantity must be positive.'),
  offeredPricePerUnit: z.coerce.number().positive('Price per unit must be positive.'),
  priceBasis: z.string().trim().min(2, 'Specify price basis (e.g. Ex-Works / Delivered).'),
  validityHours: z.coerce.number().int().min(1, 'Validity must be at least 1 hour.'),
  terms: z.string().trim().min(5, 'Enter commercial terms or inspection notes.'),
});
