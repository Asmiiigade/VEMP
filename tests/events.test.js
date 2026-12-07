const store = require('../src/data/store');
const emailService = require('../src/services/emailService');
const {
  app,
  request,
  registerUser,
  registerOrganizer,
  auth,
  futureEvent,
  createEvent,
} = require('./helpers');

let organizer;
let attendee;

beforeEach(async () => {
  store.reset();
  jest.restoreAllMocks();
  organizer = await registerOrganizer();
  attendee = await registerUser();
});

describe('POST /events', () => {
  it('lets an organizer create an event', async () => {
    const res = await request(app).post('/events').set(auth(organizer.token)).send(futureEvent({ capacity: 50 }));
    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      title: 'Node.js Meetup',
      date: '2099-06-15',
      time: '18:30',
      capacity: 50,
      organizerId: organizer.user.id,
      participantCount: 0,
      spotsLeft: 50,
    });
    expect(res.body.event.id).toBeDefined();
  });

  it('forbids attendees from creating events', async () => {
    const res = await request(app).post('/events').set(auth(attendee.token)).send(futureEvent());
    expect(res.status).toBe(403);
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/events').send(futureEvent());
    expect(res.status).toBe(401);
  });

  it.each([
    [{ title: undefined }, 'missing title'],
    [{ description: '' }, 'empty description'],
    [{ date: '15-06-2099' }, 'bad date format'],
    [{ date: '2099-02-30' }, 'impossible date'],
    [{ time: '25:00' }, 'bad time'],
    [{ capacity: 0 }, 'zero capacity'],
    [{ capacity: 2.5 }, 'non-integer capacity'],
  ])('validates input (%#: %s)', async (override) => {
    const res = await request(app).post('/events').set(auth(organizer.token)).send(futureEvent(override));
    expect(res.status).toBe(400);
  });

  it('rejects events in the past', async () => {
    const res = await request(app)
      .post('/events')
      .set(auth(organizer.token))
      .send(futureEvent({ date: '2000-01-01' }));
    expect(res.status).toBe(400);
  });
});

describe('GET /events', () => {
  it('lists events sorted by date and time for any authenticated user', async () => {
    await createEvent(organizer.token, { title: 'Later', date: '2099-12-01' });
    await createEvent(organizer.token, { title: 'Sooner', date: '2099-01-01' });
    const res = await request(app).get('/events').set(auth(attendee.token));
    expect(res.status).toBe(200);
    expect(res.body.events.map((e) => e.title)).toEqual(['Sooner', 'Later']);
    expect(res.body.events[0].participants).toBeUndefined();
  });

  it('gets a single event by id', async () => {
    const event = await createEvent(organizer.token);
    const res = await request(app).get(`/events/${event.id}`).set(auth(attendee.token));
    expect(res.status).toBe(200);
    expect(res.body.event.id).toBe(event.id);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await request(app).get('/events/unknown-id').set(auth(attendee.token));
    expect(res.status).toBe(404);
  });
});

describe('PUT /events/:id', () => {
  it('lets the owning organizer update an event', async () => {
    const event = await createEvent(organizer.token);
    const res = await request(app)
      .put(`/events/${event.id}`)
      .set(auth(organizer.token))
      .send({ title: 'Updated title', time: '20:00' });
    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      title: 'Updated title',
      time: '20:00',
      description: event.description,
    });
    expect(res.body.event.updatedAt >= event.updatedAt).toBe(true);
  });

  it('forbids another organizer from updating it', async () => {
    const event = await createEvent(organizer.token);
    const other = await registerOrganizer();
    const res = await request(app).put(`/events/${event.id}`).set(auth(other.token)).send({ title: 'Hijack' });
    expect(res.status).toBe(403);
  });

  it('forbids attendees from updating events', async () => {
    const event = await createEvent(organizer.token);
    const res = await request(app).put(`/events/${event.id}`).set(auth(attendee.token)).send({ title: 'X' });
    expect(res.status).toBe(403);
  });

  it('rejects an empty update and invalid fields', async () => {
    const event = await createEvent(organizer.token);
    const empty = await request(app).put(`/events/${event.id}`).set(auth(organizer.token)).send({});
    expect(empty.status).toBe(400);
    const bad = await request(app).put(`/events/${event.id}`).set(auth(organizer.token)).send({ date: 'tomorrow' });
    expect(bad.status).toBe(400);
  });

  it('does not allow capacity below the current participant count', async () => {
    const event = await createEvent(organizer.token, { capacity: 5 });
    const a2 = await registerUser();
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));
    await request(app).post(`/events/${event.id}/register`).set(auth(a2.token));
    const res = await request(app).put(`/events/${event.id}`).set(auth(organizer.token)).send({ capacity: 1 });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown event', async () => {
    const res = await request(app).put('/events/nope').set(auth(organizer.token)).send({ title: 'X' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /events/:id', () => {
  it('lets the owning organizer delete an event and notifies participants', async () => {
    const spy = jest.spyOn(emailService, 'sendEventCancelledEmail').mockResolvedValue({});
    const event = await createEvent(organizer.token);
    await request(app).post(`/events/${event.id}/register`).set(auth(attendee.token));

    const res = await request(app).delete(`/events/${event.id}`).set(auth(organizer.token));
    expect(res.status).toBe(204);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ id: attendee.user.id }),
      expect.objectContaining({ id: event.id })
    );

    const after = await request(app).get(`/events/${event.id}`).set(auth(organizer.token));
    expect(after.status).toBe(404);
  });

  it('forbids another organizer from deleting it', async () => {
    const event = await createEvent(organizer.token);
    const other = await registerOrganizer();
    const res = await request(app).delete(`/events/${event.id}`).set(auth(other.token));
    expect(res.status).toBe(403);
  });

  it('forbids attendees from deleting events', async () => {
    const event = await createEvent(organizer.token);
    const res = await request(app).delete(`/events/${event.id}`).set(auth(attendee.token));
    expect(res.status).toBe(403);
  });
});
