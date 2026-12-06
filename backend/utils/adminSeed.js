const User = require('../models/User');

/**
 * Securely provisions an initial administrator account using environment variables
 * if one does not already exist. Never creates an admin via public registration.
 */
async function ensureAdminProvisioned() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Municipal Administrator';

  if (!email || !password || password === 'change_this_secure_password') {
    return;
  }

  try {
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (!existing) {
      await User.create({
        name,
        email: email.toLowerCase().trim(),
        phone: '+91 00000 00000',
        password,
        role: 'admin',
      });
      console.log(`[AdminSeed] Provisioned administrator account: ${email}`);
    }
  } catch (error) {
    console.error(`[AdminSeed] Failed to provision admin: ${error.message}`);
  }
}

module.exports = { ensureAdminProvisioned };
