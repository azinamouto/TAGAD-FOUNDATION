import { z } from 'zod';

export const uuidSchema = z.string().uuid({ message: 'Invalid UUID format' });
export const uuidParamSchema = z.object({
  id: uuidSchema,
});
export const itemUuidParamSchema = z.object({
  id: uuidSchema,
  itemId: uuidSchema,
});

// Common pagination and filter schema
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  officeId: z.string().optional(),
  barangayId: z.string().optional(),
  sector: z.string().optional(),
  sex: z.enum(['MALE', 'FEMALE']).optional(),
  status: z.string().optional(),
  quarter: z.coerce.number().int().min(1).max(4).optional(),
});

// Authentication schemas
export const loginSchema = z.object({
  email: z.string().email({ message: 'Invalid email address format' }),
  password: z.string().min(1, { message: 'Password is required' }),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, { message: 'Refresh token is required' }),
});

// User schemas
export const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, { message: 'Password must be at least 6 characters' }),
  fullName: z.string().trim().min(2, { message: 'Full name is required' }),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'ENCODER', 'VIEWER']).default('ENCODER'),
  office: z.string().trim().min(1).optional(),
  officeId: z.string().uuid().optional().nullable(),
  barangayId: z.string().uuid().optional().nullable(),
});

export const updateUserSchema = z.object({
  email: z.string().email().optional(),
  fullName: z.string().trim().min(2).optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'ENCODER', 'VIEWER']).optional(),
  office: z.string().trim().min(1).optional(),
  officeId: z.string().uuid().optional().nullable(),
  barangayId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

// Beneficiary schemas
const beneficiaryFields = z.object({
  firstName: z.string().min(1, { message: 'First name is required' }),
  lastName: z.string().min(1, { message: 'Last name is required' }),
  middleName: z.string().optional().nullable(),
  sex: z.enum(['MALE', 'FEMALE'], { message: 'Sex must be either MALE or FEMALE' }),
  age: z.union([z.number(), z.string().trim().min(1)]).transform(Number).pipe(
    z.number().int().min(0).max(150, { message: 'Age must be between 0 and 150' })
  ),
  sector: z.string().min(1, { message: 'Sector is required' }),
  barangayId: z.string().min(1, { message: 'Barangay is required' }).optional(),
  barangay: z.string().min(1).optional(),
  office: z.string().optional(),
  program: z.string().optional(),
  officeId: z.string().optional().nullable(),
  contactNumber: z.string().optional().nullable(),
  addressStreet: z.string().optional().nullable(),
  householdId: z.string().optional().nullable(),
  birthdate: z.string().optional().nullable(),
});

// Both aliases retain the existing name-based client contract as well as IDs.
export const createBeneficiarySchema = beneficiaryFields.refine(
  data => Boolean(data.barangayId || data.barangay),
  { message: 'Barangay is required', path: ['barangayId'] }
);
export const updateBeneficiarySchema = beneficiaryFields.partial();

// Program schemas
export const createProgramSchema = z.object({
  title: z.string().min(3, { message: 'Program title must be at least 3 characters' }),
  description: z.string().optional().nullable(),
  sector: z.string().min(1, { message: 'Sector is required' }),
  fiscalYear: z.coerce.number().int().min(2000).max(2100),
  officeId: z.string().optional(),
  office: z.string().trim().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED']).default('ACTIVE'),
  budgetTarget: z.coerce.number().min(0).default(0),
  budgetActual: z.coerce.number().min(0).default(0),
  targetMale: z.coerce.number().int().min(0).default(0),
  targetFemale: z.coerce.number().int().min(0).default(0),
  actualMale: z.coerce.number().int().min(0).default(0),
  actualFemale: z.coerce.number().int().min(0).default(0),
});

// Compatibility forms use year/budget; validate after translating those aliases.
export const legacyCreateProgramSchema = z.preprocess((value: any) => value && typeof value === 'object' ? {
  ...value, fiscalYear: value.fiscalYear ?? value.year, budgetTarget: value.budgetTarget ?? value.budget,
} : value, createProgramSchema);

export const updateProgramSchema = createProgramSchema.extend({
  status: createProgramSchema.shape.status.unwrap(),
  budgetTarget: createProgramSchema.shape.budgetTarget.unwrap(),
  budgetActual: createProgramSchema.shape.budgetActual.unwrap(),
  targetMale: createProgramSchema.shape.targetMale.unwrap(),
  targetFemale: createProgramSchema.shape.targetFemale.unwrap(),
  actualMale: createProgramSchema.shape.actualMale.unwrap(),
  actualFemale: createProgramSchema.shape.actualFemale.unwrap(),
}).partial();

export const legacyUpdateProgramSchema = z.preprocess((value: any) => value && typeof value === 'object' ? {
  ...value, fiscalYear: value.fiscalYear ?? value.year, budgetTarget: value.budgetTarget ?? value.budget,
} : value, updateProgramSchema);

// GAD Plan Item Schema
export const gadPlanItemSchema = z.object({
  id: z.string().optional(),
  programId: z.string().optional().nullable(),
  genderIssue: z.string().min(1, { message: 'Gender issue is required' }),
  causeOfIssue: z.string().optional().nullable(),
  gadResult: z.string().min(1, { message: 'GAD result / objective is required' }),
  activity: z.string().min(1, { message: 'Activity is required' }),
  performanceIndicator: z.string().min(1, { message: 'Performance indicator is required' }),
  targetGroup: z.string().min(1, { message: 'Target group is required' }),
  timeline: z.string().min(1, { message: 'Timeline is required' }),
  responsibleOffice: z.string().min(1, { message: 'Responsible office is required' }),
  budget: z.coerce.number().min(0).default(0),
  fundSource: z.string().default('General Fund (5% GAD)'),
  hgdgScore: z.coerce.number().min(0).max(20).optional().nullable(),
  attributedPercentage: z.coerce.number().min(0).max(100).optional().nullable(),
});

// GAD Plan Schemas
export const createGADPlanSchema = z.object({
  officeId: z.string().optional(),
  fiscalYear: z.coerce.number().int().min(2000).max(2100),
  totalBudget: z.coerce.number().min(0).default(0),
  mandatoryGADPercentage: z.coerce.number().min(0).max(100).default(5.00),
  gadBudget: z.coerce.number().min(0).default(0),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REVISED']).default('DRAFT'),
  items: z.array(gadPlanItemSchema).optional(),
});

// Update payloads must preserve omitted fields: creation defaults also execute
// inside optional fields in Zod 4.
export const updateGADPlanSchema = z.object({
  officeId: z.string().optional(),
  fiscalYear: z.coerce.number().int().min(2000).max(2100).optional(),
  totalBudget: z.coerce.number().min(0).optional(),
  mandatoryGADPercentage: z.coerce.number().min(0).max(100).optional(),
  gadBudget: z.coerce.number().min(0).optional(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REVISED']).optional(),
  items: z.array(gadPlanItemSchema).optional(),
});

export const updatePlanStatusSchema = z.object({
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REVISED']),
  remarks: z.string().trim().max(2000).optional(),
});

// Flat plan-item form used by the current workspace. Preserve the legacy
// year/office fields without accepting arbitrary Prisma write properties.
export const planFormSchema = gadPlanItemSchema.partial().extend({
  office: z.string().trim().min(1).optional(),
  officeId: uuidSchema.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  fiscalYear: updateGADPlanSchema.shape.fiscalYear,
  totalBudget: updateGADPlanSchema.shape.totalBudget,
  gadBudget: updateGADPlanSchema.shape.gadBudget,
  status: updateGADPlanSchema.shape.status,
  programId: uuidSchema.nullable().optional(),
  fundSource: z.string().trim().min(1).optional(),
  budget: z.coerce.number().nonnegative().optional(),
}).strict();

// Accomplishment Schemas
export const createAccomplishmentSchema = z.object({
  programId: z.string().optional().nullable(),
  gadPlanItemId: z.string().optional().nullable(),
  fiscalYear: z.coerce.number().int().min(2000).max(2100),
  quarter: z.coerce.number().int().min(1).max(4).optional().nullable(),
  actualOutput: z.string().trim().min(1, { message: 'Actual output is required' }),
  actualMale: z.coerce.number().int().min(0).default(0),
  actualFemale: z.coerce.number().int().min(0).default(0),
  actualBudgetUsed: z.coerce.number().min(0).default(0),
  outputSummary: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
  varianceExplanation: z.string().optional().nullable(),
});

export const updateAccomplishmentSchema = createAccomplishmentSchema.extend({
  actualMale: createAccomplishmentSchema.shape.actualMale.unwrap(),
  actualFemale: createAccomplishmentSchema.shape.actualFemale.unwrap(),
  actualBudgetUsed: createAccomplishmentSchema.shape.actualBudgetUsed.unwrap(),
}).partial();

export const legacyAccomplishmentSchema = updateAccomplishmentSchema.extend({
  gadPlanId: z.string().min(1).optional(),
  actualBeneficiaryMale: z.coerce.number().int().nonnegative().optional(),
  actualBeneficiaryFemale: z.coerce.number().int().nonnegative().optional(),
});
export const legacyCreateAccomplishmentSchema = legacyAccomplishmentSchema.extend({
  actualOutput: z.string().trim().min(1),
});

// Office Schemas
export const createOfficeSchema = z.object({
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(255),
  headName: z.string().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateOfficeSchema = createOfficeSchema.extend({
  isActive: createOfficeSchema.shape.isActive.unwrap(),
}).partial();

// Public Feedback Schema
export const publicFeedbackSchema = z.object({
  name: z.string().trim().min(1, { message: 'Name is required' }).max(255),
  email: z.string().trim().email({ message: 'Valid email is required' }).max(255),
  subject: z.string().trim().min(3, { message: 'Subject is required' }).max(255),
  message: z.string().trim().min(10, { message: 'Message must be at least 10 characters' }).max(10000),
});
