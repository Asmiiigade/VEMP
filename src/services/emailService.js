/**
 * Email notifications via Nodemailer.
 *
 * If SMTP_* env vars are set, real emails are sent. Otherwise Nodemailer's
 * JSON transport is used: the message is built but not delivered, and a
 * short line is logged (outside of tests) so you can see it would have gone out.
 */
const nodemailer = require('nodemailer');
const config = require('../config');

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = config.email.smtp
      ? nodemailer.createTransport(config.email.smtp)
      : nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

async function sendEmail({ to, subject, text }) {
  const info = await getTransporter().sendMail({ from: config.email.from, to, subject, text });
  if (!config.email.smtp && process.env.NODE_ENV !== 'test') {
    console.log(`[email] (not delivered, no SMTP configured) to=${to} subject="${subject}"`);
  }
  return info;
}

async function sendWelcomeEmail(user) {
  return sendEmail({
    to: user.email,
    subject: 'Welcome to Virtual Events',
    text: `Hi ${user.name},\n\nYour ${user.role} account has been created successfully.\n\nThe Virtual Events team`,
  });
}

async function sendEventRegistrationEmail(user, event) {
  return sendEmail({
    to: user.email,
    subject: `You're registered: ${event.title}`,
    text:
      `Hi ${user.name},\n\nYou are registered for "${event.title}" on ${event.date} at ${event.time}.` +
      `${event.location ? `\nLocation: ${event.location}` : ''}\n\nSee you there!`,
  });
}

async function sendEventCancelledEmail(user, event) {
  return sendEmail({
    to: user.email,
    subject: `Event cancelled: ${event.title}`,
    text: `Hi ${user.name},\n\nUnfortunately "${event.title}" scheduled for ${event.date} at ${event.time} has been cancelled.`,
  });
}

/**
 * Runs an email promise in the background so the HTTP response is not delayed
 * by the mail server. Failures are logged, never thrown to the caller.
 */
function dispatch(promise) {
  return Promise.resolve(promise).catch((err) => {
    console.error('[email] failed to send:', err.message);
  });
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendEventRegistrationEmail,
  sendEventCancelledEmail,
  dispatch,
};
