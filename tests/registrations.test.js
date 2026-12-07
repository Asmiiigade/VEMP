const store = require('../src/data/store');
const emailService = require('../src/services/emailService');
const { app, request, registerUser, registerOrganizer, auth, createEvent } = require('./helpers');

let organizer;
let attendee;
let event;

beforeEach(async () => {
  store.reset();
  jest.restoreAllMocks();
  organizer = await registerOrganizer();
  attendee = await registerUser();
  event = await createEvent(organizer.token, { capacity: 2 });
});

describe('POST /events/:id/register', () => {
  it('registers the user and sends a confirmation email', async () => {
    const spy = jest.spyOn(emailService, 'sendEventRegistrationEmail').mockResolvedValue({});
    const res = await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));

    expect(res.status).toBe(201);
    expect(res.body.event.participantCount).toBe(1);
    expect(res.body.event.spotsLeft).toBe(1);
    expect(store.findEventById(event.id).participants).toEqual([attendee.user.id]);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ email: attendee.user.email }),
      expect.objectContaining({ id: event.id })
    );
  });

  it('does not fail the registration when the email cannot be sent', async () => {
    jest.spyOn(emailService, 'sendEventRegistrationEmail').mockRejectedValue(new Error('SMTP down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    expect(res.status).toBe(201);
  });

  it('rejects a duplicate registration', async () => {
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    const res = await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    expect(res.status).toBe(409);
  });

  it('rejects registration when the event is full', async () => {
    const a2 = await registerUser();
    const a3 = await registerUser();
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    await request(app).post(`/events/${event.id}/register`).set(auth(a2.token));
    const res = await request(app).post(`/events/${event.id}/register`).set(auth(a3.token));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/full/);
  });

  it('lets an organizer register for someone else\'s event but not their own', async () => {
    const other = await registerOrganizer();
    const ok = await request(app).post(`/events/${event.id}/register`).set(auth(other.token));
    expect(ok.status).toBe(201);
    const own = await request(app).post(`/events/${event.id}/register`).set(auth(organizer.token));
    expect(own.status).toBe(400);
  });

  it('rejects registration for an event that already started', async () => {
    store.findEventById(event.id).date = '2000-01-01';
    const res = await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown event and 401 without a token', async () => {
    const missing = await request(app).post('/events/nope/register').set(auth(attendee.token));
    expect(missing.status).toBe(404);
    const anon = await request(app).post(`/events/${event.id}/register`);
    expect(anon.status).toBe(401);
  });
});

describe('DELETE /events/:id/register', () => {
  it('cancels an existing registration', async () => {
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    const res = await request(app).delete(`/events/${event.id}/register`).set(auth(attendee.token));
    expect(res.status).toBe(200);
    expect(res.body.event.participantCount).toBe(0);
  });

  it('returns 404 if the user was not registered', async () => {
    const res = await request(app).delete(`/events/${event.id}/register`).set(auth(attendee.token));
    expect(res.status).toBe(404);
  });
});

describe('viewing registrations and participants', () => {
  it('GET /users/me/registrations lists only the events the user registered for', async () => {
    const other = await createEvent(organizer.token, { title: 'Other event' });
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));

    const res = await request(app).get('/users/me/registrations').set(auth(attendee.token));
    expect(res.status).toBe(200);
    expect(res.body.events.map((e) => e.id)).toEqual([event.id]);
    expect(res.body.events.map((e) => e.id)).not.toContain(other.id);
  });

  it('GET /users/me/events lists events created by the organizer', async () => {
    const res = await request(app).get('/users/me/events').set(auth(organizer.token));
    expect(res.status).toBe(200);
    expect(res.body.events.map((e) => e.id)).toEqual([event.id]);

    const asAttendee = await request(app).get('/users/me/events').set(auth(attendee.token));
    expect(asAttendee.status).toBe(403);
  });

  it('GET /events/:id/participants is available to the owning organizer only', async () => {
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));

    const res = await request(app).get(`/events/${event.id}/participants`).set(auth(organizer.token));
    expect(res.status).toBe(200);
    expect(res.body.participants).toEqual([
      expect.objectContaining({ id: attendee.user.id, email: attendee.user.email }),
    ]);
    expect(res.body.participants[0].passwordHash).toBeUndefined();

    const other = await registerOrganizer();
    const forbidden = await request(app).get(`/events/${event.id}/participants`).set(auth(other.token));
    expect(forbidden.status).toBe(403);
  });
});
