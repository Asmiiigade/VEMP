const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../data/store');
const emailService = require('../services/emailService');
const HttpError = require('../utils/httpError');
const { validateRegistration, validateLogin } = require('../utils/validators');
const { publicUser } = require('../utils/serializers');

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

async function register(req, res) {
  const { name, email, password, role } = validateRegistration(req.body);

  if (store.findUserByEmail(email)) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);
  const user = store.createUser({ name, email, passwordHash, role });

  emailService.dispatch(emailService.sendWelcomeEmail(user));

  res.status(201).json({ user: publicUser(user), token: signToken(user) });
}

async function login(req, res) {
  const { email, password } = validateLogin(req.body);
  const user = store.findUserByEmail(email);

  // Same response for unknown email and wrong password.
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new HttpError(401, 'Invalid email or password');

  res.json({ user: publicUser(user), token: signToken(user) });
}

module.exports = { register, login };
