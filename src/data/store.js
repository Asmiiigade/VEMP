/**
 * In-memory data store. All data lives in plain arrays and is lost when the
 * process restarts.
 */
const { randomUUID } = require('crypto');

const users = [];
const events = [];

// ---------- Users ----------

function createUser({ name, email, passwordHash, role }) {
  const user = {
    id: randomUUID(),
    name,
    email,
    passwordHash,
    role,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  return user;
}

function findUserById(id) {
  return users.find((u) => u.id === id) || null;
}

function findUserByEmail(email) {
  return users.find((u) => u.email === email) || null;
}

// ---------- Events ----------

function createEvent(data) {
  const now = new Date().toISOString();
  const event = {
    id: randomUUID(),
    title: data.title,
    description: data.description,
    date: data.date,
    time: data.time,
    location: data.location ?? null,
    capacity: data.capacity ?? null,
    organizerId: data.organizerId,
    participants: [],
    createdAt: now,
    updatedAt: now,
  };
  events.push(event);
  return event;
}

function listEvents() {
  return [...events].sort((a, b) =>
    `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)
  );
}

function findEventById(id) {
  return events.find((e) => e.id === id) || null;
}

function updateEvent(id, changes) {
  const event = findEventById(id);
  if (!event) return null;
  Object.assign(event, changes, { updatedAt: new Date().toISOString() });
  return event;
}

function deleteEvent(id) {
  const index = events.findIndex((e) => e.id === id);
  if (index === -1) return null;
  return events.splice(index, 1)[0];
}

function listEventsByParticipant(userId) {
  return listEvents().filter((e) => e.participants.includes(userId));
}

function listEventsByOrganizer(userId) {
  return listEvents().filter((e) => e.organizerId === userId);
}

/** Clears all data. Used by the test suite. */
function reset() {
  users.length = 0;
  events.length = 0;
}

module.exports = {
  createUser,
  findUserById,
  findUserByEmail,
  createEvent,
  listEvents,
  findEventById,
  updateEvent,
  deleteEvent,
  listEventsByParticipant,
  listEventsByOrganizer,
  reset,
};
