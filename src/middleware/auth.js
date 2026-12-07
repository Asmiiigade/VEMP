const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../data/store');
const HttpError = require('../utils/httpError');

/** Requires a valid `Authorization: Bearer <token>` header and sets req.user. */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new HttpError(401, 'Authentication token missing'));
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new HttpError(401, 'Invalid or expired token'));
  }

  const user = store.findUserById(payload.sub);
  if (!user) return next(new HttpError(401, 'User no longer exists'));

  req.user = user;
  next();
}

/** Restricts a route to the given roles. Use after `authenticate`. */
function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, `Only ${roles.join(' or ')} users can perform this action`));
    }
    next();
  };
}

module.exports = { authenticate, authorize };
