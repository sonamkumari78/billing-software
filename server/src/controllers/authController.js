
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Workspace, Role, WorkspaceMember, PasswordOtp, LoginAttempt } = require('../models');
const { sendMail } = require('../services/mailer');

// Helper: list of workspaces this user belongs to
async function getMyWorkspaces(userId) {
  const memberships = await WorkspaceMember.findAll({
    where: { userId, status: 'active' },
    include: [
      { model: Workspace, attributes: ['id', 'name', 'slug', 'status'] },
      { model: Role, attributes: ['id', 'name', 'isAdmin'] },
    ],
  });

  return memberships
    .filter((m) => m.Workspace && m.Workspace.status === 'active')
    .map((m) => ({
      id: m.Workspace.id,
      name: m.Workspace.name,
      slug: m.Workspace.slug,
      role: m.Role.name,
      isAdmin: m.Role.isAdmin,
    }));
}

// 5 wrong passwords in a row → the account is locked for 15 minutes
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

async function recordFailure(email) {
  const [row] = await LoginAttempt.findOrCreate({ where: { email }, defaults: { failedCount: 0 } });
  const failedCount = row.failedCount + 1;
  if (failedCount >= MAX_FAILED) {
    await row.update({ failedCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60 * 1000) });
  } else {
    await row.update({ failedCount });
  }
  return MAX_FAILED - failedCount; // tries left (0 or less = just locked)
}

// POST /api/v1/auth/login
async function login(req, res) {
  const { email, password } = req.body;

  // 1. CHECK input
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  // 1b. Is this email locked because of too many wrong passwords?
  const attempt = await LoginAttempt.findOne({ where: { email } });
  if (attempt && attempt.lockedUntil && attempt.lockedUntil > new Date()) {
    const minutes = Math.ceil((attempt.lockedUntil - new Date()) / 60000);
    // 429 (not 401), so the app does not think the login has expired
    return res.status(429).json({
      success: false,
      message: `Too many wrong passwords. This account is locked for ${minutes} more minute(s). You can also reset your password with "Forgot password".`,
    });
  }

  // 2. FIND user
  const user = await User.findOne({ where: { email } });
  if (!user || !user.isActive) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  // 3. CHECK password
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const left = await recordFailure(email);
    const warning = left > 0 && left <= 2 ? ` ${left} attempt(s) left before the account is locked.` : '';
    return res.status(401).json({ success: false, message: `Invalid email or password.${warning}` });
  }

  // Right password → forget the earlier wrong tries
  if (attempt) await attempt.update({ failedCount: 0, lockedUntil: null });

  // 4. CREATE token (valid 1 day)
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '1d' });

  // 5. REPLY
  res.json({
    success: true,
    message: 'Login successful',
    token,
    user: { id: user.id, name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin },
    workspaces: user.isSuperAdmin ? [] : await getMyWorkspaces(user.id),
  });
}

// GET /api/v1/auth/me
async function me(req, res) {
  const u = req.user;
  res.json({
    success: true,
    user: { id: u.id, name: u.name, email: u.email, isSuperAdmin: u.isSuperAdmin },
    workspaces: u.isSuperAdmin ? [] : await getMyWorkspaces(u.id),
  });
}

// PUT /api/v1/auth/change-password   body: { oldPassword, newPassword }   (must be logged in)
async function changePassword(req, res) {
  const { oldPassword, newPassword } = req.body || {};

  if (!oldPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Current password and new password are required' });
  }
  if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
    return res.status(400).json({ success: false, message: 'New password must be at least 8 characters with letters and numbers' });
  }

  // req.user comes from the login token (auth middleware)
  const ok = await bcrypt.compare(oldPassword, req.user.passwordHash);
  if (!ok) {
    // 400 (not 401), so the app does not think the login has expired
    return res.status(400).json({ success: false, message: 'Current password is wrong' });
  }
  if (oldPassword === newPassword) {
    return res.status(400).json({ success: false, message: 'New password must be different from the current one' });
  }

  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  await req.user.save();

  res.json({ success: true, message: 'Password changed' });
}



// POST /api/v1/auth/forgot-password   body: { email }
async function forgotPassword(req, res) {
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  // Same reply whether the email exists or not (hides which emails are registered)
  const reply = { success: true, message: 'If this email is registered, an OTP has been sent to it.' };

  const user = await User.findOne({ where: { email } });
  if (!user || !user.isActive) return res.json(reply);

  // 1. Make a random 6-digit OTP
  const otp = String(crypto.randomInt(100000, 1000000));

  // 2. Cancel older OTPs, save the new one (hashed), valid 10 minutes
  await PasswordOtp.update({ used: true }, { where: { userId: user.id, used: false } });
  await PasswordOtp.create({
    userId: user.id,
    otpHash: await bcrypt.hash(otp, 10),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  // 3. Send the email
  try {
    await sendMail({
      to: user.email,
      subject: 'Your password reset OTP',
      text: `Hello ${user.name},\n\nYour OTP is: ${otp}\nIt is valid for 10 minutes.\n\nIf you did not ask for this, ignore this email.`,
      html: `<p>Hello ${user.name},</p><p>Your OTP is: <b style="font-size:20px">${otp}</b></p><p>It is valid for 10 minutes.</p><p>If you did not ask for this, ignore this email.</p>`,
    });
  } catch (err) {
    console.error('Email failed:', err.message);
    return res.status(500).json({ success: false, message: 'Could not send email. Please try again later.' });
  }

  res.json(reply);
}

// POST /api/v1/auth/reset-password   body: { email, otp, newPassword }
async function resetPassword(req, res) {
  const { email, otp, newPassword } = req.body || {};

  if (!email || !otp || !newPassword) {
    return res.status(400).json({ success: false, message: 'email, otp and newPassword are required' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
  }

  const invalid = () => res.status(400).json({ success: false, message: 'Invalid or expired OTP' });

  const user = await User.findOne({ where: { email } });
  if (!user) return invalid();

  // Latest unused OTP of this user
  const record = await PasswordOtp.findOne({
    where: { userId: user.id, used: false },
    order: [['id', 'DESC']],
  });

  if (!record || record.expiresAt < new Date() || record.attempts >= 5) return invalid();

  const ok = await bcrypt.compare(String(otp), record.otpHash);
  if (!ok) {
    record.attempts += 1;   // count wrong tries
    await record.save();
    return invalid();
  }

  // Correct OTP → save new password, OTP can't be used again
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  record.used = true;
  await record.save();

  res.json({ success: true, message: 'Password reset successful. Please log in.' });
}

module.exports = { login, me, changePassword, forgotPassword, resetPassword };