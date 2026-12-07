const store = require('../data/store');
const { publicUser, publicEvent } = require('../utils/serializers');

function getProfile(req, res) {
  res.json({ user: publicUser(req.user) });
}

function getMyRegistrations(req, res) {
  res.json({ events: store.listEventsByParticipant(req.user.id).map(publicEvent) });
}

function getMyOrganizedEvents(req, res) {
  res.json({ events: store.listEventsByOrganizer(req.user.id).map(publicEvent) });
}

module.exports = { getProfile, getMyRegistrations, getMyOrganizedEvents };
