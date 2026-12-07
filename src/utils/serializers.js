/** Strips sensitive fields before sending a user to the client. */
function publicUser(user) {
  const { passwordHash, ...rest } = user;
  return rest;
}

/** Event as returned by the API: participant ids are replaced by a count. */
function publicEvent(event) {
  const { participants, ...rest } = event;
  return {
    ...rest,
    participantCount: participants.length,
    spotsLeft: event.capacity == null ? null : event.capacity - participants.length,
  };
}

module.exports = { publicUser, publicEvent };
