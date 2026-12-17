import { Router } from 'express';
import {
  getAccomplishments,
  createAccomplishment,
  updateAccomplishment,
  deleteAccomplishment,
} from '../controllers/admin/accomplishmentController';
import { requireAuth, requireRole, requireOfficeScope } from '../middleware/authMiddleware';
import { validate } from '../middleware/validate';
import { uuidParamSchema, legacyAccomplishmentSchema, legacyCreateAccomplishmentSchema } from '../validation/schemas';
import { Role } from '@prisma/client';

const router = Router();

router.use(requireAuth);
router.get('/', getAccomplishments);
router.post('/', requireRole(Role.ADMIN, Role.ENCODER), requireOfficeScope(), validate(legacyCreateAccomplishmentSchema), createAccomplishment);
router.put('/:id', requireRole(Role.ADMIN, Role.ENCODER), requireOfficeScope(), validate(uuidParamSchema, 'params'), validate(legacyAccomplishmentSchema), updateAccomplishment);
router.delete('/:id', requireRole(Role.ADMIN, Role.ENCODER), requireOfficeScope(), validate(uuidParamSchema, 'params'), deleteAccomplishment);

export default router;
