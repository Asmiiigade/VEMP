const jwt = require('jsonwebtoken');
const store = require('../src/data/store');
const emailService = require('../src/services/emailService');
const { app, request, registerUser, auth } = require('./helpers');

beforeEach(() => {
  store.reset();
  jest.restoreAllMocks();
});

describe('POST /register', () => {
  it('creates an attendee by default and returns a token without the password hash', async () => {
    const res = await request(app)
      .post('/register')
      .send({ name: 'Alice', email: 'Alice@Example.com', password: 'secret123' });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Alice', email: 'alice@example.com', role: 'attendee' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();
    expect(jwt.verify(res.body.token, 'test-secret').sub).toBe(res.body.user.id);
  });

  it('stores the password hashed with bcrypt', async () => {
    await request(app)
      .post('/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'secret123' });
    const stored = store.findUserByEmail('bob@example.com');
    expect(stored.passwordHash).not.toBe('secret123');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('can create an organizer', async () => {
    const res = await request(app)
      .post('/register')
      .send({ name: 'Olga', email: 'olga@example.com', password: 'secret123', role: 'organizer' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('organizer');
  });

  it('sends a welcome email', async () => {
    const spy = jest.spyOn(emailService, 'sendWelcomeEmail').mockResolvedValue({});
    await request(app)
      .post('/register')
      .send({ name: 'Eve', email: 'eve@example.com', password: 'secret123' });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ email: 'eve@example.com' }));
  });

  it('still succeeds if the email fails to send', async () => {
    jest.spyOn(emailService, 'sendWelcomeEmail').mockRejectedValue(new Error('SMTP down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app)
      .post('/register')
      .send({ name: 'Eve', email: 'eve@example.com', password: 'secret123' });
    expect(res.status).toBe(201);
  });

  it('rejects a duplicate email (case-insensitive)', async () => {
    await registerUser({ email: 'dup@example.com' });
    const res = await request(app)
      .post('/register')
      .send({ name: 'Dup', email: 'DUP@example.com', password: 'secret123' });
    expect(res.status).toBe(409);
  });

  it.each([
    [{}, 'empty body'],
    [{ name: 'A', email: 'not-an-email', password: 'secret123' }, 'invalid email'],
    [{ name: 'A', email: 'a@example.com', password: '123' }, 'short password'],
    [{ name: '', email: 'a@example.com', password: 'secret123' }, 'empty name'],
    [{ name: 'A', email: 'a@example.com', password: 'secret123', role: 'admin' }, 'invalid role'],
  ])('rejects invalid input (%#: %s)', async (body) => {
    const res = await request(app).post('/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(Array.isArray(res.body.details)).toBe(true);
  });
});

describe('POST /login', () => {
  it('returns a token for valid credentials', async () => {
    const { user, password } = await registerUser({ email: 'carol@example.com' });
    const res = await request(app).post('/login').send({ email: 'carol@example.com', password });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
    expect(typeof res.body.token).toBe('string');
  });

  it('rejects a wrong password', async () => {
    await registerUser({ email: 'carol@example.com' });
    const res = await request(app)
      .post('/login')
      .send({ email: 'carol@example.com', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  it('rejects an unknown email with the same message', async () => {
    const res = await request(app)
      .post('/login')
      .send({ email: 'nobody@example.com', password: 'secret123' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('requires email and password', async () => {
    const res = await request(app).post('/login').send({});
    expect(res.status).toBe(400);
  });
});

describe('authentication middleware', () => {
  it('rejects requests without a token', async () => {
    const res = await request(app).get('/events');
    expect(res.status).toBe(401);
  });

  it('rejects an invalid token', async () => {
    const res = await request(app).get('/events').set(auth('garbage'));
    expect(res.status).toBe(401);
  });

  it('rejects a token signed with another secret', async () => {
    const { user } = await registerUser();
    const forged = jwt.sign({ sub: user.id, role: 'organizer' }, 'other-secret');
    const res = await request(app).get('/events').set(auth(forged));
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const { user } = await registerUser();
    const expired = jwt.sign({ sub: user.id, role: user.role }, 'test-secret', { expiresIn: -10 });
    const res = await request(app).get('/events').set(auth(expired));
    expect(res.status).toBe(401);
  });

  it('GET /users/me returns the current user', async () => {
    const { user, token } = await registerUser();
    const res = await request(app).get('/users/me').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
  });
});

describe('misc', () => {
  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/register')
      .set('Content-Type', 'application/json')
      .send('{"name": ');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Malformed JSON body');
  });
});
