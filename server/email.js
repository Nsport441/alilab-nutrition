import nodemailer from 'nodemailer';
import db from './db.js';
import { logger } from './logger.js';

/** Seed app_config from env vars at startup (env vars take priority) */
export function emailLanguage(userId) {
  if (userId == null) return 'en';
  const row = db.prepare("SELECT value FROM user_settings WHERE user_id = ? AND key = 'language'").get(userId);
  try {
    return /^fa(?:[-_]|$)/i.test(JSON.parse(row?.value ?? 'null')) ? 'fa' : 'en';
  } catch {
    return 'en';
  }
}

export function seedSmtpFromEnv() {
  const map = {
    SMTP_HOST:   'smtp_host',
    SMTP_PORT:   'smtp_port',
    SMTP_SECURE: 'smtp_secure',
    SMTP_USER:   'smtp_user',
    SMTP_PASS:   'smtp_pass',
    SMTP_FROM:   'smtp_from',
  };
  const upsert = db.prepare(
    'INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  let locked = false;
  for (const [envKey, dbKey] of Object.entries(map)) {
    if (process.env[envKey] != null) {
      upsert.run(dbKey, process.env[envKey]);
      locked = true;
    }
  }
  // Store lock flag so clients can disable the UI fields
  if (locked) upsert.run('smtp_env_locked', 'true');
}

export function isSmtpEnvLocked() {
  const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get('smtp_env_locked');
  return row?.value === 'true';
}

/** Read SMTP config from app_config table (env vars already seeded at startup) */
function getSmtpConfig() {
  const rows = db.prepare('SELECT key, value FROM app_config WHERE key LIKE ?').all('smtp_%');
  const cfg = {};
  for (const { key, value } of rows) cfg[key] = value;
  return cfg;
}

// Merge stored config with any inline overrides. Empty-string overrides
// still count as "user cleared this field"; only undefined falls back
// to storage. Lets the Settings UI test unsaved form values.
function _mergedCfg(overrides) {
  const stored = getSmtpConfig();
  if (!overrides) return stored;
  const merged = { ...stored };
  for (const k of ['smtp_host', 'smtp_port', 'smtp_secure', 'smtp_user', 'smtp_pass', 'smtp_from']) {
    if (overrides[k] !== undefined) merged[k] = overrides[k];
  }
  return merged;
}

/** Build a nodemailer transporter from stored config (or inline overrides), or throw if not configured */
function createTransport(overrides) {
  const cfg = _mergedCfg(overrides);
  if (!cfg.smtp_host) throw new Error('Email not configured. Ask your admin to set up SMTP in Settings.');
  return nodemailer.createTransport({
    host:   cfg.smtp_host,
    port:   parseInt(cfg.smtp_port || '587'),
    secure: cfg.smtp_secure === 'true',
    auth:   cfg.smtp_user ? { user: cfg.smtp_user, pass: cfg.smtp_pass || '' } : undefined,
  });
}

export async function sendMail({ to, subject, html, text }) {
  const cfg = getSmtpConfig();
  const from = cfg.smtp_from || cfg.smtp_user || 'AliLab Nutrition <noreply@nutritrace.app>';
  const transport = createTransport();
  await transport.sendMail({ from, to, subject, html, text });
}

/** Send a real branded test email to prove end-to-end delivery, not just
 *  auth. If `overrides` is provided, uses those values for the connection
 *  (so unsaved form values can be tested). Recipient priority: explicit
 *  `to` arg, then smtp_from, then smtp_user. Returns the address the
 *  email was actually sent to so the UI can show it. */
export async function testSmtp({ overrides, to, origin, recipientName, language } = {}) {
  const cfg = _mergedCfg(overrides);
  const from = cfg.smtp_from || cfg.smtp_user || 'AliLab Nutrition <noreply@nutritrace.app>';
  const recipient = to || cfg.smtp_from || cfg.smtp_user;
  if (!recipient) throw new Error('No recipient. Fill in a From address (or make sure your account has an email set).');
  const transport = createTransport(overrides);
  if (language === 'fa') {
    await transport.sendMail({ from, to: recipient, ...persianEmail(origin || '', {
      title: 'آزمون ارسال ایمیل موفق بود',
      name: recipientName,
      paragraphs: ['این پیام آزمایشی AliLab Nutrition است. تنظیمات SMTP کار می‌کند و ایمیل‌های برنامه از همین مسیر ارسال می‌شوند.'],
    }) });
    return { to: recipient };
  }
  const body = _testEmailBody(recipientName);
  await transport.sendMail({
    from,
    to: recipient,
    subject: 'AliLab Nutrition SMTP Test',
    html: emailWrapper(origin || '', body, null, 'SMTP test from your AliLab Nutrition instance'),
    text: `Hi${recipientName ? ' ' + recipientName : ''},\n\nThis is a test email from your AliLab Nutrition instance. If you're reading this, your SMTP settings work end-to-end. Password resets, invites, and other transactional emails will be delivered through this config.\n\nSafe to delete this email.`,
  });
  return { to: recipient };
}

// Branded body for the SMTP test email. Same wrapper + helpers as
// sendInvite / sendPasswordReset so the test proves the full email
// pipeline (including images + styling) and not just plaintext.
function _testEmailBody(name) {
  return `
    ${greeting(name)}
    <p class="nt-heading" style="margin:0 0 10px;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3;">
      SMTP Test Successful
    </p>
    <p class="nt-body-txt" style="margin:0 0 16px;font-size:15px;color:#8A93A8;line-height:1.7;">
      This is a test email from your <strong style="color:#FFFFFF;">AliLab Nutrition</strong> instance. If you&rsquo;re reading this,
      your SMTP settings work end-to-end.
    </p>
    <p class="nt-body-txt" style="margin:0 0 24px;font-size:15px;color:#8A93A8;line-height:1.7;">
      Password resets, user invites, and other transactional emails will be
      delivered through this SMTP config.
    </p>
    <p class="nt-expiry" style="margin:24px 0 0;font-size:13px;color:#5A6278;text-align:center;line-height:1.6;">
      Safe to delete this email.
    </p>`;
}

export function isEmailConfigured() {
  const cfg = getSmtpConfig();
  return !!cfg.smtp_host;
}

// ── Email templates ────────────────────────────────────────────────────────

// ── Shared template helpers ────────────────────────────────────────────────

const _FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif`;

// Every name, title and link that goes into an email's HTML is escaped
// here, so a name like "<b>Eve</b>" reads as typed instead of as markup.
function _escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function emailWrapper(origin, bodyHtml, footerNote, preheaderText, language = 'en') {
  const rtl = language === 'fa';
  const brandName = rtl ? 'تغذیهٔ علی‌لب' : 'AliLab Nutrition';
  const logoUrl = `${_escapeHtml(origin)}/icons/alilab-nutrition-192.png`;
  const year    = new Date().getFullYear();
  const preheader = preheaderText
    ? `<div style="display:none;font-size:1px;color:#0A0B0F;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${preheaderText}</div>`
    : '';
  return `<!DOCTYPE html>
<html lang="${rtl ? 'fa' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <style>
    @media (prefers-color-scheme: light) {
      .nt-body     { background-color:#F4F6FA !important; }
      .nt-outer    { background-color:#F4F6FA !important; }
      .nt-header   { background-color:#EAF4FF !important; border-color:#DCEAF8 !important; }
      .nt-stripe   { background:#15F7CC !important; }
      .nt-card     { background-color:#FFFFFF !important; border-color:#DDE3EE !important; }
      .nt-footer   { background-color:#F0F2F7 !important; border-color:#DDE3EE !important; }
      .nt-heading  { color:#102544 !important; }
      .nt-body-txt { color:#4B5563 !important; }
      .nt-muted    { color:#9CA3AF !important; }
      .nt-fb-url   { color:#084995 !important; }
      .nt-expiry   { color:#6B7280 !important; }
      .nt-expiry strong { color:#374151 !important; }
      .nt-section  { color:#084995 !important; }
      .nt-stat-lbl { color:#4B5563 !important; }
      .nt-stat-val { color:#111827 !important; }
      .nt-stat-div { border-color:#E5E7EB !important; }
    }
  </style>
</head>
<body class="nt-body" style="margin:0;padding:0;background-color:#0A0B0F;">
${preheader}
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="nt-outer" style="background-color:#0A0B0F;">
  <tr>
    <td align="center" style="padding:48px 16px 40px;">

      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="520" style="max-width:520px;width:100%;">

        <!-- Header -->
        <tr>
          <td class="nt-header" align="center" style="background-color:#071C39;padding:36px 40px 30px;border-radius:16px 16px 0 0;border:1px solid #2E4B6B;border-bottom:none;">
            <img src="${logoUrl}" alt="" width="60" height="60"
              style="display:block;margin:0 auto 18px;border-radius:14px;" />
            <div class="nt-heading" style="font-family:${_FONT};font-size:26px;font-weight:700;color:#FFFFFF;letter-spacing:-0.4px;line-height:1;">
              ${brandName}
            </div>
            <div class="nt-section" style="font-family:${_FONT};font-size:11px;font-weight:600;color:#15F7CC;letter-spacing:0.22em;text-transform:uppercase;margin-top:8px;">
              ${rtl ? 'ثبت و پایش تغذیهٔ شخصی' : 'Personal nutrition tracker'}
            </div>
          </td>
        </tr>

        <!-- Accent stripe -->
        <tr>
          <td class="nt-stripe" style="background:#0788FA;background:linear-gradient(90deg,#0788FA,#04C9E5,#15F7CC);height:2px;border-left:1px solid #2E4B6B;border-right:1px solid #2E4B6B;"></td>
        </tr>

        <!-- Body -->
        <tr>
          <td class="nt-card" style="background-color:#111318;padding:36px 40px;border-left:1px solid #1E2330;border-right:1px solid #1E2330;font-family:${_FONT};${rtl ? 'direction:rtl;text-align:right;' : ''}">
            ${bodyHtml}
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td class="nt-footer" style="background-color:#0D0F14;padding:22px 40px 28px;border-radius:0 0 16px 16px;border:1px solid #1A1F2E;border-top:1px solid #252D3D;">
            ${footerNote ? `<p class="nt-muted" style="margin:0 0 10px;font-family:${_FONT};font-size:12px;color:#4A5268;text-align:center;line-height:1.6;">${footerNote}</p>` : ''}
            <p class="nt-muted" style="margin:0;font-family:${_FONT};font-size:11px;color:#323850;text-align:center;">
              &copy; ${year} ${brandName} &nbsp;&middot;&nbsp; ${rtl ? 'میزبانی شخصی &nbsp;&middot;&nbsp; اختیار داده‌ها با شماست' : 'Self-hosted &nbsp;&middot;&nbsp; Your data, your rules'}
            </p>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function greeting(name, language = 'en') {
  return `<p class="nt-body-txt" style="margin:0 0 20px;font-size:15px;color:#8A93A8;line-height:1.7;">
    ${language === 'fa' ? 'سلام' : 'Hi'}${name ? ' <strong style="color:#FFFFFF;">' + _escapeHtml(name) + '</strong>' : ''}${language === 'fa' ? '،' : ','}
  </p>`;
}

function ctaButton(href, label) {
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
      <tr>
        <td align="center" style="border-radius:10px;background-color:#084995;">
          <a href="${_escapeHtml(href)}"
            style="display:inline-block;padding:14px 36px;font-family:${_FONT};font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;letter-spacing:0.01em;">
            ${_escapeHtml(label)}
          </a>
        </td>
      </tr>
    </table>`;
}

function fallbackUrl(url, language = 'en') {
  return `<p class="nt-expiry" style="margin:24px 0 0;font-family:${_FONT};font-size:12px;color:#4A5268;text-align:center;line-height:1.6;">
    ${language === 'fa' ? 'اگر دکمه کار نمی‌کند، این پیوند را در مرورگر باز کنید:' : 'Button not working? Copy this link into your browser:'}<br/>
    <a class="nt-fb-url" dir="ltr" href="${_escapeHtml(url)}" style="color:#15F7CC;word-break:break-all;font-size:11px;">${_escapeHtml(url)}</a>
  </p>`;
}

// ── Templates ──────────────────────────────────────────────────────────────

function persianEmail(origin, { title, paragraphs, url, action, note, name }) {
  const body = `
    ${greeting(name, 'fa')}
    <p class="nt-heading" style="margin:0 0 12px;font-size:20px;font-weight:700;color:#FFFFFF;">${_escapeHtml(title)}</p>
    ${paragraphs.map(paragraph => `<p class="nt-body-txt" style="margin:0 0 16px;font-size:15px;color:#8A93A8;line-height:1.8;">${_escapeHtml(paragraph)}</p>`).join('')}
    ${url ? ctaButton(url, action) : ''}
    ${note ? `<p class="nt-expiry" style="margin:20px 0;color:#8A93A8;font-size:13px;">${_escapeHtml(note)}</p>` : ''}
    ${url ? fallbackUrl(url, 'fa') : ''}`;
  return {
    subject: title,
    html: emailWrapper(origin, body, null, _escapeHtml(title), 'fa'),
    text: [name ? `سلام ${name}،` : 'سلام،', title, ...paragraphs, url && `${action}\n${url}`, note].filter(Boolean).join('\n\n'),
  };
}

export async function sendPasswordReset(email, resetUrl, language) {
  const origin = new URL(resetUrl).origin;
  if (language === 'fa') {
    return sendMail({ to: email, ...persianEmail(origin, {
      title: 'بازنشانی گذرواژهٔ AliLab Nutrition',
      paragraphs: ['درخواستی برای بازنشانی گذرواژهٔ حساب شما دریافت کردیم. برای انتخاب گذرواژهٔ جدید، پیوند زیر را باز کنید.'],
      url: resetUrl,
      action: 'بازنشانی گذرواژه',
      note: 'این پیوند تا یک ساعت اعتبار دارد. اگر شما این درخواست را ثبت نکرده‌اید، می‌توانید این پیام را نادیده بگیرید.',
    }) });
  }
  const body = `
    ${greeting(null)}
    <p class="nt-heading" style="margin:0 0 10px;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3;">
      Password Reset Requested
    </p>
    <p class="nt-body-txt" style="margin:0 0 28px;font-size:15px;color:#8A93A8;line-height:1.7;">
      We received a request to reset the password for your AliLab Nutrition account.
      Click the button below to choose a new password.
    </p>
    ${ctaButton(resetUrl, 'Reset My Password')}
    <p class="nt-expiry" style="margin:24px 0 0;font-size:13px;color:#5A6278;text-align:center;line-height:1.6;">
      This link expires in <strong style="color:#8A93A8;">1 hour</strong>.
      If you didn&rsquo;t request this, you can safely ignore this email.
    </p>
    ${fallbackUrl(resetUrl)}`;

  await sendMail({
    to: email,
    subject: 'Reset your AliLab Nutrition password',
    html: emailWrapper(origin, body, null, 'Reset your AliLab Nutrition password — this link expires in 1 hour.'),
    text: `Reset your AliLab Nutrition password:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email.`,
  });
}

export async function sendInvite(email, inviteUrl, inviterName, language) {
  const origin  = new URL(inviteUrl).origin;
  if (language === 'fa') {
    return sendMail({ to: email, ...persianEmail(origin, {
      title: 'دعوت به AliLab Nutrition',
      paragraphs: [inviterName ? `${inviterName} شما را به AliLab Nutrition دعوت کرده است.` : 'شما به AliLab Nutrition دعوت شده‌اید.'],
      url: inviteUrl,
      action: 'پذیرش دعوت',
      note: 'این دعوت‌نامه تا ۷ روز اعتبار دارد.',
    }) });
  }
  const sender  = inviterName
    ? `<strong style="color:#FFFFFF;">${_escapeHtml(inviterName)}</strong> has invited you to join`
    : `You&rsquo;ve been invited to join`;

  const body = `
    ${greeting(null)}
    <p class="nt-heading" style="margin:0 0 10px;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3;">
      You&rsquo;re Invited
    </p>
    <p class="nt-body-txt" style="margin:0 0 16px;font-size:15px;color:#8A93A8;line-height:1.7;">
      ${sender} <strong style="color:#FFFFFF;">AliLab Nutrition</strong> &mdash; a personal nutrition
      tracker built for privacy, where your data lives on your own server and nowhere else.
    </p>
    <p class="nt-body-txt" style="margin:0 0 32px;font-size:15px;color:#8A93A8;line-height:1.7;">
      Log meals, hit your macro goals, track your progress, and visualize everything
      &mdash; beautifully and privately.
    </p>
    ${ctaButton(inviteUrl, 'Accept Invitation')}
    <p class="nt-expiry" style="margin:24px 0 0;font-size:13px;color:#5A6278;text-align:center;line-height:1.6;">
      This invitation expires in <strong style="color:#8A93A8;">7 days</strong>.
    </p>
    ${fallbackUrl(inviteUrl)}`;

  await sendMail({
    to: email,
    subject: `You've been invited to AliLab Nutrition`,
    html: emailWrapper(origin, body, null, `${_escapeHtml(inviterName || 'Someone')} invited you to AliLab Nutrition — accept within 7 days.`),
    text: `${inviterName ? inviterName + ' has invited you' : "You've been invited"} to join AliLab Nutrition.\n\nAccept your invitation:\n${inviteUrl}\n\nThis invite expires in 7 days.`,
  });
}

// ── Food Shared With You ───────────────────────────────────────────────────
// Fired when a user grants another user access to a food via the per-user
// share dialog. Best-effort; the share succeeds even if the email fails.
export async function sendFoodShared(email, foodName, sharerName, viewUrl, language) {
  if (!email) return;
  const origin = new URL(viewUrl).origin;
  if (language === 'fa') {
    return sendMail({ to: email, ...persianEmail(origin, {
      title: 'اشتراک‌گذاری غذا در AliLab Nutrition',
      paragraphs: [`${sharerName || 'یکی از کاربران'} «${foodName || 'غذا'}» را با شما به اشتراک گذاشت.`],
      url: viewUrl,
      action: 'مشاهدهٔ غذا',
    }) });
  }
  const foodText   = String(foodName   || 'a food');
  const sharerText = String(sharerName || 'Someone');
  const safeFood   = _escapeHtml(foodText);
  const safeSharer = _escapeHtml(sharerText);
  const body = `
    ${greeting(null)}
    <p class="nt-heading" style="margin:0 0 10px;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3;">
      ${safeSharer} shared a food with you
    </p>
    <p class="nt-body-txt" style="margin:0 0 16px;font-size:15px;color:#8A93A8;line-height:1.7;">
      <strong style="color:#FFFFFF;">${safeFood}</strong> just landed in your "From Others" tab
      on <strong style="color:#FFFFFF;">AliLab Nutrition</strong>. Open it to view the nutrition,
      log it to your diary, or copy it into your own library.
    </p>
    ${ctaButton(viewUrl, 'View Food')}
    ${fallbackUrl(viewUrl)}`;

  await sendMail({
    to: email,
    subject: 'Someone shared a food with you',
    html: emailWrapper(origin, body, null, `${safeSharer} shared "${safeFood}" with you on AliLab Nutrition.`),
    text: `${sharerText} shared "${foodText}" with you on AliLab Nutrition.\n\nOpen it: ${viewUrl}`,
  });
}

// ── Meal Shared With You ───────────────────────────────────────────────────
// Fired when a user grants another user access to a meal via the per-user
// share dialog. Best-effort; the share succeeds even if the email fails.
export async function sendMealShared(email, mealName, sharerName, viewUrl, language) {
  if (!email) return;
  const origin = new URL(viewUrl).origin;
  if (language === 'fa') {
    return sendMail({ to: email, ...persianEmail(origin, {
      title: 'اشتراک‌گذاری وعدهٔ غذایی در AliLab Nutrition',
      paragraphs: [`${sharerName || 'یکی از کاربران'} «${mealName || 'وعدهٔ غذایی'}» را با شما به اشتراک گذاشت.`],
      url: viewUrl,
      action: 'مشاهدهٔ وعدهٔ غذایی',
    }) });
  }
  const mealText   = String(mealName   || 'a meal');
  const sharerText = String(sharerName || 'Someone');
  const safeMeal   = _escapeHtml(mealText);
  const safeSharer = _escapeHtml(sharerText);
  const body = `
    ${greeting(null)}
    <p class="nt-heading" style="margin:0 0 10px;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3;">
      ${safeSharer} shared a meal with you
    </p>
    <p class="nt-body-txt" style="margin:0 0 16px;font-size:15px;color:#8A93A8;line-height:1.7;">
      <strong style="color:#FFFFFF;">${safeMeal}</strong> just landed in your "From Others" tab
      on <strong style="color:#FFFFFF;">AliLab Nutrition</strong>. Open it to view the ingredients
      and nutrition, log it to your diary, or copy it into your own library.
    </p>
    ${ctaButton(viewUrl, 'View Meal')}
    ${fallbackUrl(viewUrl)}`;

  await sendMail({
    to: email,
    subject: 'Someone shared a meal with you',
    html: emailWrapper(origin, body, null, `${safeSharer} shared "${safeMeal}" with you on AliLab Nutrition.`),
    text: `${sharerText} shared "${mealText}" with you on AliLab Nutrition.\n\nOpen it: ${viewUrl}`,
  });
}

// ── Weekly Summary Email ───────────────────────────────────────────────────

function _statRow(label, value, unit = '') {
  if (value == null) return '';
  return `
    <tr>
      <td class="nt-stat-lbl nt-stat-div" style="padding:8px 0;font-family:${_FONT};font-size:14px;color:#8A93A8;border-bottom:1px solid #1E2330;">${_escapeHtml(label)}</td>
      <td class="nt-stat-val nt-stat-div" style="padding:8px 0;font-family:${_FONT};font-size:14px;font-weight:600;color:#FFFFFF;text-align:right;border-bottom:1px solid #1E2330;">${_escapeHtml(value)}${unit ? ' <span style="font-weight:400;color:#5A6278;">' + _escapeHtml(unit) + '</span>' : ''}</td>
    </tr>`;
}

function _sectionHeader(label) {
  return `<p class="nt-section" style="margin:24px 0 8px;font-family:${_FONT};font-size:13px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#15F7CC;">${_escapeHtml(label)}</p>`;
}

export async function sendWeeklySummaryEmail(userId, origin) {
  try {
    // Get user's email
    const user = db.prepare('SELECT email, full_name, username FROM users WHERE id = ?').get(userId);
    if (!user?.email) return;

    const language = emailLanguage(userId);
    const rtl = language === 'fa';
  const brandName = rtl ? 'تغذیهٔ علی‌لب' : 'AliLab Nutrition';
    const copy = (english, persian) => rtl ? persian : english;
    const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
    const signedNumber = new Intl.NumberFormat(language, { maximumFractionDigits: 1, signDisplay: 'always' });
    const display = (value) => {
      if (!rtl || value == null || !Number.isFinite(Number(value))) return value;
      return (typeof value === 'string' && value.startsWith('+') ? signedNumber : number).format(Number(value));
    };
    const row = (label, value, unit) => _statRow(label, display(value), unit);

    const toEmail  = user.email;
    const name     = user.full_name || user.username || copy('there', '');

    // Date range: last 7 days
    const toDate   = new Date();
    const fromDate = new Date(toDate); fromDate.setDate(toDate.getDate() - 6);
    const fromStr  = fromDate.toISOString().slice(0, 10);
    const toStr    = toDate.toISOString().slice(0, 10);

    // ── Nutrition averages from diary ─────────────────────────────────────
    const diaryRows = db.prepare(
      `SELECT items, water, body_stats FROM diary WHERE user_id=? AND date >= ? AND date <= ? AND deleted_at IS NULL ORDER BY date ASC`
    ).all(userId, fromStr, toStr);

    let totalCal = 0, totalProt = 0, totalCarb = 0, totalFat = 0, totalWater = 0;
    let daysLogged = 0, goalsHitCount = 0, daysWithGoal = 0, daysCompleted = 0;

    // Get user's calorie goal
    const goalRow = db.prepare(`SELECT value FROM user_settings WHERE user_id=? AND key='goals'`).get(userId);
    let calGoal = null;
    try {
      const g = JSON.parse(goalRow?.value || '{}');
      calGoal = g.calories?.max ?? g.calories?.min ?? null;
    } catch {}

    // Energy unit preference (display only; storage stays kcal)
    const euRow = db.prepare(`SELECT value FROM user_settings WHERE user_id=? AND key='energyUnit'`).get(userId);
    let energyUnit = 'kcal';
    try { energyUnit = JSON.parse(euRow?.value || '"kcal"') || 'kcal'; } catch {}
    const _isKj = energyUnit === 'kJ';
    const _eUnit = _isKj ? 'kJ' : 'kcal';
    const _toE = (kcal) => kcal == null ? null : (_isKj ? Math.round(kcal * 4.184) : Math.round(kcal));

    for (const row of diaryRows) {
      try {
        // A day's foods and water are their own columns (there is no
        // `data` column): this read used to throw, so no weekly summary
        // email was ever sent.
        const entry = { items: JSON.parse(row.items || '[]'), water: JSON.parse(row.water || '[]') };
        if (!entry.items?.length) continue;
        daysLogged++;
        let dayCal = 0, dayProt = 0, dayCarb = 0, dayFat = 0;
        for (const item of entry.items) {
          const n = item.nutrition || {};
          const q = item.quantity || 1;
          dayCal  += (n.calories       || 0) * q;
          dayProt += (n.proteins       || 0) * q;
          dayCarb += (n.carbohydrates  || 0) * q;
          dayFat  += (n.fat            || 0) * q;
        }
        totalCal  += dayCal;
        totalProt += dayProt;
        totalCarb += dayCarb;
        totalFat  += dayFat;
        totalWater += (entry.water || []).reduce((s, l) => s + (l.amount || 0), 0);
        if (calGoal != null) {
          daysWithGoal++;
          if (dayCal >= calGoal * 0.85 && dayCal <= calGoal * 1.15) goalsHitCount++;
        }
      } catch {}
    }

    const avgCal   = daysLogged > 0 ? Math.round(totalCal / daysLogged)  : null;
    const avgProt  = daysLogged > 0 ? Math.round(totalProt / daysLogged) : null;
    const avgCarb  = daysLogged > 0 ? Math.round(totalCarb / daysLogged) : null;
    const avgFat   = daysLogged > 0 ? Math.round(totalFat / daysLogged)  : null;
    const avgWaterL = daysLogged > 0 ? (totalWater / daysLogged / 1000).toFixed(1) : null;
    const goalHitPct = daysWithGoal > 0 ? Math.round(goalsHitCount / daysWithGoal * 100) : null;

    // #207: days-marked-complete count over the same window. Master-
    // gated on diaryShowCompletion so users who never enabled the
    // feature don't get the line surprise-appearing in their summary.
    try {
      const cRow = db.prepare(
        `SELECT value FROM user_settings WHERE user_id = ? AND key = 'diaryShowCompletion'`
      ).get(userId);
      let completionEnabled = false;
      try { completionEnabled = JSON.parse(cRow?.value || 'false') === true; } catch {}
      if (completionEnabled) {
        const dRow = db.prepare(
          `SELECT COUNT(*) AS n FROM diary
            WHERE user_id = ? AND completed_at IS NOT NULL
              AND date >= ? AND date <= ? AND deleted_at IS NULL`
        ).get(userId, fromStr, toStr);
        daysCompleted = Number(dRow?.n || 0);
      }
    } catch { /* migration edge: skip */ }

    // ── Wellness averages (fitbit + garmin merged) ────────────────────────
    const wRows = db.prepare(
      `SELECT metric_type, AVG(value) as avg FROM wellness_data
       WHERE user_id=? AND date >= ? AND date <= ?
       AND metric_type IN ('steps','calories_out','sleep_duration_min','resting_hr','readiness_score','stress_score')
       GROUP BY metric_type`
    ).all(userId, fromStr, toStr);
    const w = {};
    for (const r of wRows) w[r.metric_type] = r.avg;

    // ── Weight change ────────────────────────────────────────────────────
    const weightRows = db.prepare(
      `SELECT date, value FROM wellness_data
       WHERE user_id=? AND metric_type='weight_kg' AND date >= ? AND date <= ?
       ORDER BY date ASC`
    ).all(userId, fromStr, toStr);
    // Also check diary body stats for weight
    let firstWeight = null, lastWeight = null;
    for (const row of diaryRows) {
      try {
        // Same columns as above; a weight logged in lb counts in kg, as the
        // email shows kg (and as lib/adaptive-tdee.js reads it).
        const bs = JSON.parse(row.body_stats || '{}');
        const raw = Number(bs?.weight);
        if (bs?.weight == null || bs.weight === '' || !Number.isFinite(raw) || raw <= 0) continue;
        const w = bs.weight_unit === 'lb' ? raw / 2.20462 : raw;
        if (firstWeight == null) firstWeight = w; lastWeight = w;
      } catch {}
    }
    if (weightRows.length >= 2) {
      firstWeight = weightRows[0].value;
      lastWeight  = weightRows[weightRows.length - 1].value;
    }
    const weightDiff = (firstWeight != null && lastWeight != null) ? lastWeight - firstWeight : null;

    // ── Build email ───────────────────────────────────────────────────────
    const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const fmtDate = (d) => rtl
      ? d.toLocaleDateString('fa-IR-u-ca-persian', { weekday: 'short', month: 'long', day: 'numeric' })
      : `${DAYS[d.getDay()]} ${d.toLocaleDateString('en-US', { month:'short', day:'numeric' })}`;
    const weekRange = `${fmtDate(fromDate)} – ${fmtDate(toDate)}`;

    const _dispAvgCal = _toE(avgCal);
    const _dispDiff = (avgCal != null && calGoal != null) ? _toE(avgCal - calGoal) : null;
    const _dispDiffSigned = _dispDiff != null ? `${_dispDiff >= 0 ? '+' : ''}${_dispDiff}` : null;
    const nutritionSection = daysLogged > 0 ? `
      ${_sectionHeader(copy(`Nutrition (${daysLogged}/7 days logged)`, `تغذیه (${display(daysLogged)} روز ثبت از ۷ روز)`))}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
        ${row(_isKj ? copy('Avg Daily Energy', 'میانگین انرژی روزانه') : copy('Avg Daily Calories', 'میانگین کالری روزانه'), _dispAvgCal, _eUnit)}
        ${_dispDiffSigned != null ? row(copy('vs Goal', 'اختلاف با هدف'), _dispDiffSigned, _eUnit) : ''}
        ${goalHitPct != null ? row(copy('Goal Hit Rate', 'درصد دستیابی به هدف'), goalHitPct, '%') : ''}
        ${row(copy('Avg Protein', 'میانگین پروتئین'), avgProt, 'g')}
        ${row(copy('Avg Carbs', 'میانگین کربوهیدرات'), avgCarb, 'g')}
        ${row(copy('Avg Fat', 'میانگین چربی'), avgFat, 'g')}
        ${row(copy('Avg Water', 'میانگین آب'), avgWaterL, 'L')}
        ${daysCompleted > 0 ? row(copy('Days Marked Complete', 'روزهای ثبت‌شده به‌عنوان کامل'), `${daysCompleted} / 7`) : ''}
      </table>` : '';

    const avgSteps = w.steps ? Math.round(w.steps).toLocaleString(rtl ? 'fa-IR' : undefined) : null;
    const avgSleep = w.sleep_duration_min ? (() => { const h = Math.floor(w.sleep_duration_min/60); const m = Math.round(w.sleep_duration_min % 60); return copy(`${h}h ${m}m`, `${display(h)} ساعت و ${display(m)} دقیقه`); })() : null;
    const wellnessSection = (avgSteps || avgSleep || w.resting_hr || w.readiness_score) ? `
      ${_sectionHeader(copy('Activity & Wellness', 'فعالیت و تندرستی'))}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
        ${row(copy('Avg Daily Steps', 'میانگین گام روزانه'), avgSteps)}
        ${w.calories_out ? row(_isKj ? copy('Avg Energy Burned', 'میانگین انرژی مصرف‌شده') : copy('Avg Calories Burned', 'میانگین کالری مصرف‌شده'), _toE(w.calories_out), _eUnit) : ''}
        ${row(copy('Avg Sleep', 'میانگین خواب'), avgSleep)}
        ${w.resting_hr ? row(copy('Avg Resting HR', 'میانگین ضربان قلب در استراحت'), Math.round(w.resting_hr), 'bpm') : ''}
        ${w.readiness_score ? row(copy('Avg Readiness', 'میانگین آمادگی'), Math.round(w.readiness_score), '/ 100') : ''}
        ${w.stress_score ? row(copy('Avg Stress Mgmt', 'میانگین مدیریت استرس'), Math.round(w.stress_score), '/ 100') : ''}
      </table>` : '';

    const weightSection = (weightDiff != null) ? `
      ${_sectionHeader(copy('Weight', 'وزن'))}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
        ${row(copy('Change this week', 'تغییر این هفته'), `${weightDiff >= 0 ? '+' : ''}${weightDiff.toFixed(1)}`, 'kg')}
      </table>` : '';

    if (!nutritionSection && !wellnessSection) {
      logger.debug(`[email] weekly summary skipped for user ${userId} — no data`);
      return;
    }

    const body = `
      ${greeting(name, language)}
      <p class="nt-heading" style="margin:0 0 4px;font-size:20px;font-weight:700;color:#FFFFFF;line-height:1.3;">
        ${copy('Your Weekly Summary', 'خلاصهٔ هفتگی شما')}
      </p>
      <p class="nt-body-txt" style="margin:0 0 24px;font-size:14px;color:#5A6278;">${weekRange}</p>
      ${nutritionSection}
      ${wellnessSection}
      ${weightSection}`;

    const subject = rtl ? `خلاصهٔ هفتگی AliLab Nutrition · ${weekRange}` : `AliLab Nutrition Weekly Summary — ${weekRange}`;
    const persianText = () => [
      subject,
      _dispAvgCal != null && `میانگین انرژی روزانه: ${display(_dispAvgCal)} ${_eUnit}`,
      avgProt != null && `میانگین پروتئین: ${display(avgProt)} گرم`,
      avgSteps && `میانگین گام روزانه: ${avgSteps}`,
      avgSleep && `میانگین خواب: ${avgSleep}`,
      goalHitPct != null && `درصد دستیابی به هدف: ${display(goalHitPct)}٪`,
      weightDiff != null && `تغییر وزن: ${display(weightDiff)} کیلوگرم`,
    ].filter(Boolean).join('\n');
    await sendMail({
      to: toEmail,
      subject,
      html: emailWrapper(origin, body,
        copy('To stop receiving these emails, turn off Weekly Summary in Settings &rarr; Notifications.', 'برای توقف این ایمیل‌ها، خلاصهٔ هفتگی را در تنظیمات اعلان‌ها خاموش کنید.'),
        rtl ? _escapeHtml(subject) : `Your AliLab Nutrition week: ${_dispAvgCal != null ? _dispAvgCal + ' avg ' + _eUnit : ''}${avgSteps ? ', ' + avgSteps + ' avg steps' : ''}`, language),
      text: rtl ? persianText() : `Weekly Summary (${weekRange})\n\n` +
        (_dispAvgCal != null ? `Avg ${_isKj ? 'energy' : 'calories'}: ${_dispAvgCal} ${_eUnit}\n` : '') +
        (avgProt  ? `Avg protein: ${avgProt}g\n` : '') +
        (avgSteps ? `Avg steps: ${avgSteps}\n` : '') +
        (avgSleep ? `Avg sleep: ${avgSleep}\n` : '') +
        (goalHitPct != null ? `Goal hit rate: ${goalHitPct}%\n` : '') +
        (weightDiff != null ? `Weight change: ${weightDiff >= 0 ? '+' : ''}${weightDiff.toFixed(1)} kg\n` : ''),
    });

    logger.info(`[email] weekly summary sent to user ${userId} (${toEmail})`);
  } catch (e) {
    logger.warn(`[email] weekly summary failed for user ${userId}: ${e.message}`);
  }
}
