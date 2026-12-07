const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/userController');

const router = Router();

router.use(authenticate);

router.get('/me', ctrl.getProfile);
router.get('/me/registrations', ctrl.getMyRegistrations);
router.get('/me/events', authorize('organizer'), ctrl.getMyOrganizedEvents);

module.exports = router;
