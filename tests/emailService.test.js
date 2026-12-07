const emailService = require('../src/services/emailService');

const user = { name: 'Alice', email: 'alice@example.com', role: 'attendee' };
const event = { title: 'Node.js Meetup', date: '2099-06-15', time: '18:30', location: 'Online' };

describe('emailService (JSON transport, no SMTP configured)', () => {
  it('builds a welcome email', async () => {
    const info = await emailService.sendWelcomeEmail(user);
    const msg = JSON.parse(info.message);
    expect(msg.to[0].address).toBe('alice@example.com');
    expect(msg.subject).toBe('Welcome to Virtual Events');
  });

  it('builds an event registration email with the event details', async () => {
    const info = await emailService.sendEventRegistrationEmail(user, event);
    const msg = JSON.parse(info.message);
    expect(msg.subject).toContain('Node.js Meetup');
    expect(msg.text).toContain('2099-06-15');
    expect(msg.text).toContain('18:30');
    expect(msg.text).toContain('Online');
  });

  it('dispatch swallows and logs failures', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(emailService.dispatch(Promise.reject(new Error('boom')))).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
