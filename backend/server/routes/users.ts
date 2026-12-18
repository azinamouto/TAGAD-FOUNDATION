import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import users from './admin/users';

// Legacy form sends the display name as "name" and the office as a code.
const router = Router();
router.use(requireAuth, (req, _res, next) => {
  if (req.body && typeof req.body === 'object' && req.body.name !== undefined) {
    req.body.fullName ??= req.body.name;
  }
  next();
}, users);
export default router;
