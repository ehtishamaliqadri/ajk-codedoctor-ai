/**
 * AJK CodeDoctor AI — Real SMTP Transactional Email Service
 * Uses Node.js net/tls sockets directly (STARTTLS / implicit TLS + AUTH LOGIN/PLAIN).
 * Never fakes sent email delivery when SMTP is unconfigured; logs every dispatch honestly.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import net from 'node:net';
import tls from 'node:tls';
import type { PlatformSqliteStore } from './platformStore.ts';

export interface SmtpConfig {
  enabled: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass: string;
  from_name: string;
  from_email: string;
  reply_to: string;
}

export interface EmailMessageInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateKey?: string;
}

export type SmtpTransportFn = (cfg: SmtpConfig, msg: EmailMessageInput) => Promise<void>;

function readSmtpResponse(socket: net.Socket | tls.TLSSocket): Promise<{ code: number; text: string }> {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      // Last complete line ends with `\d{3} ` (space after code, not `-`)
      for (let i = lines.length - 2; i >= 0; i--) {
        const line = lines[i];
        const m = /^(\d{3})([ -])/.exec(line);
        if (m && m[2] === ' ') {
          cleanup();
          resolve({ code: Number(m[1]), text: buffer.trim() });
          return;
        }
      }
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onTimeout = () => {
      cleanup();
      reject(new Error('SMTP connection timed out.'));
    };
    const onClose = () => {
      cleanup();
      reject(new Error('SMTP socket closed unexpectedly.'));
    };
    const cleanup = () => {
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('timeout', onTimeout);
      socket.off('close', onClose);
    };

    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('timeout', onTimeout);
    socket.on('close', onClose);
  });
}

async function sendSmtpCommand(
  socket: net.Socket | tls.TLSSocket,
  command: string,
  expectedCodes: number[]
): Promise<{ code: number; text: string }> {
  socket.write(`${command}\r\n`);
  const resp = await readSmtpResponse(socket);
  if (!expectedCodes.includes(resp.code)) {
    throw new Error(`SMTP rejected "${command.split(' ')[0]}": ${resp.text}`);
  }
  return resp;
}

export async function sendRawSmtpMail(cfg: SmtpConfig, msg: EmailMessageInput): Promise<void> {
  const host = cfg.smtp_host.trim();
  const port = cfg.smtp_port || (cfg.smtp_secure ? 465 : 587);
  if (!host) throw new Error('SMTP host is not configured.');

  let socket: net.Socket | tls.TLSSocket = cfg.smtp_secure || port === 465
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });

  socket.setTimeout(15000);

  try {
    await new Promise<void>((resolve, reject) => {
      const eventName = socket instanceof tls.TLSSocket ? 'secureConnect' : 'connect';
      socket.once(eventName, () => resolve());
      socket.once('error', reject);
    });

    const greeting = await readSmtpResponse(socket);
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting failed: ${greeting.text}`);
    }

    const ehlo = await sendSmtpCommand(socket, 'EHLO ajk-codedoctor.local', [250]);

    // Upgrade via STARTTLS if non-TLS socket and server supports STARTTLS
    if (!(socket instanceof tls.TLSSocket) && /STARTTLS/i.test(ehlo.text)) {
      await sendSmtpCommand(socket, 'STARTTLS', [220]);
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const upgraded = tls.connect({ socket, host, servername: host });
        upgraded.setTimeout(15000);
        upgraded.once('secureConnect', () => resolve(upgraded));
        upgraded.once('error', reject);
      });
      await sendSmtpCommand(socket, 'EHLO ajk-codedoctor.local', [250]);
    }

    if (cfg.smtp_user && cfg.smtp_pass) {
      await sendSmtpCommand(socket, 'AUTH LOGIN', [334]);
      await sendSmtpCommand(socket, Buffer.from(cfg.smtp_user, 'utf8').toString('base64'), [334]);
      await sendSmtpCommand(socket, Buffer.from(cfg.smtp_pass, 'utf8').toString('base64'), [235]);
    }

    const cleanFrom = cfg.from_email.replace(/[\r\n<>]/g, '');
    const cleanTo = msg.to.replace(/[\r\n<>]/g, '');
    await sendSmtpCommand(socket, `MAIL FROM:<${cleanFrom}>`, [250]);
    await sendSmtpCommand(socket, `RCPT TO:<${cleanTo}>`, [250, 251]);
    await sendSmtpCommand(socket, 'DATA', [354]);

    const boundary = `----ajk_${Date.now().toString(16)}`;
    const safeSubject = msg.subject.replace(/[\r\n]+/g, ' ');
    const safeFromName = cfg.from_name.replace(/["\r\n]/g, '');

    const rawHeaders = [
      `From: "${safeFromName}" <${cleanFrom}>`,
      `To: <${cleanTo}>`,
      cfg.reply_to ? `Reply-To: <${cfg.reply_to.replace(/[\r\n<>]/g, '')}>` : null,
      `Subject: ${safeSubject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ]
      .filter(Boolean)
      .join('\r\n');

    const body = [
      rawHeaders,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      '',
      msg.text.replace(/^\./gm, '..'),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      '',
      msg.html.replace(/^\./gm, '..'),
      '',
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    await sendSmtpCommand(socket, body, [250]);
    await sendSmtpCommand(socket, 'QUIT', [221]).catch(() => undefined);
  } finally {
    socket.destroy();
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapEmailLayout(brandName: string, accentHex: string, title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
    <div style="background:#0F172A;color:#FFFFFF;padding:18px 24px;border-bottom:3px solid ${escapeHtml(accentHex)};">
      <div style="font-size:16px;font-weight:700;letter-spacing:-0.01em;">${escapeHtml(brandName)}</div>
      <div style="font-size:12px;color:#94A3B8;margin-top:2px;">Security Auditing &amp; Diagnostic Platform</div>
    </div>
    <div style="padding:24px;line-height:1.6;font-size:14px;">
      <h2 style="margin:0 0 12px 0;font-size:18px;color:#0F172A;">${escapeHtml(title)}</h2>
      ${bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">
      &copy; ${new Date().getFullYear()} ${escapeHtml(brandName)}. All Rights Reserved. &middot; Developer By: Ehtisham Ali Qadri
    </div>
  </div>
</body>
</html>`;
}

export async function sendTransactionalEmail(
  store: PlatformSqliteStore,
  input: EmailMessageInput,
  transport: SmtpTransportFn = sendRawSmtpMail
): Promise<{ sent: boolean; configured: boolean; error?: string }> {
  const cfg = store.ext.getEmailSettingsServerOnly();
  const templateKey = input.templateKey || 'custom';

  if (!cfg.enabled || !cfg.smtp_host.trim() || !cfg.from_email.trim()) {
    store.ext.logEmailDispatch(
      input.to,
      input.subject,
      templateKey,
      'skipped_unconfigured',
      'SMTP delivery skipped: SMTP is disabled or host/from_email not configured.'
    );
    return {
      sent: false,
      configured: false,
      error: 'SMTP email transport is disabled or unconfigured.',
    };
  }

  try {
    await transport(cfg, input);
    store.ext.logEmailDispatch(input.to, input.subject, templateKey, 'sent', '');
    return { sent: true, configured: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SMTP dispatch error';
    store.ext.logEmailDispatch(input.to, input.subject, templateKey, 'failed', msg);
    return { sent: false, configured: true, error: msg };
  }
}

export async function sendVerificationEmail(
  store: PlatformSqliteStore,
  toEmail: string,
  fullName: string,
  verificationToken: string,
  origin: string,
  transport?: SmtpTransportFn
) {
  const branding = store.ext.getBrandingBundle();
  const verifyLink = `${origin.replace(/\/+$/, '')}/verify-email?token=${encodeURIComponent(verificationToken)}`;
  const html = wrapEmailLayout(
    branding.brand_name,
    branding.primary_accent_hex,
    'Verify your email address',
    `<p>Hello ${escapeHtml(fullName)},</p>
     <p>Complete your account verification to access your code diagnostic &amp; website security workspace.</p>
     <p style="margin:20px 0;"><a href="${escapeHtml(verifyLink)}" style="display:inline-block;padding:10px 18px;background:${escapeHtml(branding.primary_accent_hex)};color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600;">Verify Email Address</a></p>
     <p style="font-size:12px;color:#475569;">Or copy this token: <code>${escapeHtml(verificationToken)}</code></p>`
  );
  return sendTransactionalEmail(
    store,
    {
      to: toEmail,
      subject: `${branding.brand_name} — Verify Your Email Address`,
      html,
      text: `Hello ${fullName},\n\nVerify your account using this link: ${verifyLink}\nToken: ${verificationToken}\n`,
      templateKey: 'email_verification',
    },
    transport
  );
}

export async function sendPasswordResetEmail(
  store: PlatformSqliteStore,
  toEmail: string,
  resetToken: string,
  origin: string,
  transport?: SmtpTransportFn
) {
  const branding = store.ext.getBrandingBundle();
  const resetLink = `${origin.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const html = wrapEmailLayout(
    branding.brand_name,
    branding.primary_accent_hex,
    'Reset your password',
    `<p>A password reset was requested for your account.</p>
     <p style="margin:20px 0;"><a href="${escapeHtml(resetLink)}" style="display:inline-block;padding:10px 18px;background:${escapeHtml(branding.primary_accent_hex)};color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600;">Set New Password</a></p>
     <p style="font-size:12px;color:#475569;">Reset token (expires in 30 minutes): <code>${escapeHtml(resetToken)}</code></p>`
  );
  return sendTransactionalEmail(
    store,
    {
      to: toEmail,
      subject: `${branding.brand_name} — Password Reset Instructions`,
      html,
      text: `Reset your password via: ${resetLink}\nToken (valid 30 min): ${resetToken}\n`,
      templateKey: 'password_reset',
    },
    transport
  );
}

export async function sendTestEmail(
  store: PlatformSqliteStore,
  recipient: string,
  transport?: SmtpTransportFn
) {
  const branding = store.ext.getBrandingBundle();
  const html = wrapEmailLayout(
    branding.brand_name,
    branding.primary_accent_hex,
    'SMTP Test Confirmation',
    `<p>Your SMTP configuration for <strong>${escapeHtml(branding.brand_name)}</strong> succeeded at ${escapeHtml(new Date().toISOString())}.</p>`
  );
  return sendTransactionalEmail(
    store,
    {
      to: recipient,
      subject: `${branding.brand_name} — SMTP Connectivity Test`,
      html,
      text: `SMTP test succeeded for ${branding.brand_name} at ${new Date().toISOString()}.`,
      templateKey: 'smtp_test',
    },
    transport
  );
}
