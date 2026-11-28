const { z } = require('zod');
const { email, password } = require('./common');

const urlOpt = z.string().trim().max(200).refine((v) => !v || /^https?:\/\//i.test(v), 'Must start with http:// or https://').optional();

exports.listCompanies = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
  status: z.enum(['active', 'suspended']).optional(),
  plan: z.enum(['free', 'pro', 'enterprise']).optional(),
  q: z.string().trim().max(100).optional(),
});

exports.createCompany = z.object({
  companyName: z.string().trim().min(2, 'Company name is required').max(120),
  industry: z.string().trim().max(80).optional(),
  website: urlOpt,
  size: z.enum(['1-10', '11-50', '51-200', '201-500', '500+']).or(z.literal('')).optional(),
  plan: z.enum(['free', 'pro', 'enterprise']).default('free'),
  timezone: z.string().trim().max(60).optional(),
  adminName: z.string().trim().min(2, 'Admin full name is required').max(100),
  adminEmail: email,
  adminPassword: password,
  adminJobTitle: z.string().trim().max(100).optional(),
});

exports.setStatus = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  plan: z.enum(['free', 'pro', 'enterprise']).optional(),
}).refine((d) => d.status || d.plan, { message: 'Provide status or plan' });
