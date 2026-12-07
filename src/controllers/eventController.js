const store = require('../data/store');
const emailService = require('../services/emailService');
const HttpError = require('../utils/httpError');
const { validateEvent } = require('../utils/validators');
const { publicEvent, publicUser } = require('../utils/serializers');

const startsAt = (event) => new Date(`${event.date}T${event.time}:00`);

function getEventOr404(id) {
  const event = store.findEventById(id);
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

function assertOwner(event, user) {
  if (event.organizerId !== user.id) {
    throw new HttpError(403, 'Only the organizer who created this event can modify it');
  }
}

// ---------- CRUD ----------

function listEvents(req, res) {
  res.json({ events: store.listEvents().map(publicEvent) });
}

function getEvent(req, res) {
  const event = getEventOr404(req.params.id);
  res.json({ event: publicEvent(event) });
}

function createEvent(req, res) {
  const data = validateEvent(req.body);
  if (startsAt(data) <= new Date()) {
    throw new HttpError(400, 'Event date and time must be in the future');
  }
  const event = store.createEvent({ ...data, organizerId: req.user.id });
  res.status(201).json({ event: publicEvent(event) });
}

function updateEvent(req, res) {
  const event = getEventOr404(req.params.id);
  assertOwner(event, req.user);

  const changes = validateEvent(req.body, { partial: true });
  const merged = { ...event, ...changes };

  if ((changes.date || changes.time) && startsAt(merged) <= new Date()) {
    throw new HttpError(400, 'Event date and time must be in the future');
  }
  if (merged.capacity != null && merged.capacity < event.participants.length) {
    throw new HttpError(
      400,
      `capacity cannot be lower than the current number of participants (${event.participants.length})`
    );
  }

  const updated = store.updateEvent(event.id, changes);
  res.json({ event: publicEvent(updated) });
}

async function deleteEvent(req, res) {
  const event = getEventOr404(req.params.id);
  assertOwner(event, req.user);

  store.deleteEvent(event.id);

  // Notify every registered participant in parallel, without blocking the response.
  const participants = event.participants.map(store.findUserById).filter(Boolean);
  emailService.dispatch(
    Promise.allSettled(participants.map((u) => emailService.sendEventCancelledEmail(u, event)))
  );

  res.status(204).end();
}

// ---------- Participants ----------

function registerForEvent(req, res) {
  const event = getEventOr404(req.params.id);
  const user = req.user;

  if (event.organizerId === user.id) {
    throw new HttpError(400, 'Organizers cannot register for their own event');
  }
  if (startsAt(event) <= new Date()) {
    throw new HttpError(400, 'Registration is closed: this event has already started');
  }
  if (event.participants.includes(user.id)) {
    throw new HttpError(409, 'You are already registered for this event');
  }
  if (event.capacity != null && event.participants.length >= event.capacity) {
    throw new HttpError(409, 'This event is full');
  }

  event.participants.push(user.id);

  emailService.dispatch(emailService.sendEventRegistrationEmail(user, event));

  res.status(201).json({
    message: 'Successfully registered for the event',
    event: publicEvent(event),
  });
}

function cancelRegistration(req, res) {
  const event = getEventOr404(req.params.id);
  const index = event.participants.indexOf(req.user.id);
  if (index === -1) {
    throw new HttpError(404, 'You are not registered for this event');
  }
  event.participants.splice(index, 1);
  res.json({ message: 'Registration cancelled', event: publicEvent(event) });
}

function listParticipants(req, res) {
  const event = getEventOr404(req.params.id);
  assertOwner(event, req.user);
  const participants = event.participants
    .map(store.findUserById)
    .filter(Boolean)
    .map(publicUser);
  res.json({ participants });
}

module.exports = {
  listEvents,
  getEvent,
  createEvent,
  updateEvent,
  deleteEvent,
  registerForEvent,
  cancelRegistration,
  listParticipants,
};
