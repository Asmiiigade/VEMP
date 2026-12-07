const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/eventController');

const router = Router();
const organizerOnly = authorize('organizer');

router.use(authenticate);

router.get('/', ctrl.listEvents);
router.post('/', organizerOnly, ctrl.createEvent);
router.get('/:id', ctrl.getEvent);
router.put('/:id', organizerOnly, ctrl.updateEvent);
router.delete('/:id', organizerOnly, ctrl.deleteEvent);

router.post('/:id/register', ctrl.registerForEvent);
router.delete('/:id/register', ctrl.cancelRegistration);
router.get('/:id/participants', organizerOnly, ctrl.listParticipants);

module.exports = router;
