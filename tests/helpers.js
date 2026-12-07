const request = require('supertest');
const app = require('../src/app');

let counter = 0;

async function registerUser(overrides = {}) {
  counter += 1;
  const body = {
    name: `User ${counter}`,
    email: `user${counter}@example.com`,
    password: 'secret123',
    role: 'attendee',
    ...overrides,
  };
  const res = await request(app).post('/register').send(body);
  if (res.status !== 201) throw new Error(`registerUser failed: ${JSON.stringify(res.body)}`);
  return { ...res.body, password: body.password };
}

const registerOrganizer = (o = {}) => registerUser({ role: 'organizer', ...o });

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const futureEvent = (overrides = {}) => ({
  title: 'Node.js Meetup',
  description: 'Talks about Node.js and Express',
  date: '2099-06-15',
  time: '18:30',
  location: 'https://meet.example.com/node',
  ...overrides,
});

async function createEvent(token, overrides = {}) {
  const res = await request(app).post('/events').set(auth(token)).send(futureEvent(overrides));
  if (res.status !== 201) throw new Error(`createEvent failed: ${JSON.stringify(res.body)}`);
  return res.body.event;
}

module.exports = { app, request, registerUser, registerOrganizer, auth, futureEvent, createEvent };
