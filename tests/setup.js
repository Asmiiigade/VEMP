process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.BCRYPT_SALT_ROUNDS = '4'; // fast hashing for tests
delete process.env.SMTP_HOST; // never send real email from tests
