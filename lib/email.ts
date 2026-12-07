// Sending email through your Gmail account (GMAIL_USER + GMAIL_APP_PASSWORD in .env.local).
// Without those, emails aren't sent; the admin still gets the link to share by hand.
import nodemailer from "nodemailer";
import type { TokenKind } from "./tokens";

// The app's public address for links in emails. Never taken from the request in production,
// so nobody can trick the server into emailing a link to their own site.
export function appUrl(request: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return new URL(request.url).origin; // local development
}

export function linkFor(request: Request, token: string): string {
  return `${appUrl(request)}/set-password?token=${encodeURIComponent(token)}`;
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function content(kind: TokenKind, name: string) {
  if (kind === "invite") {
    return {
      subject: "You're invited to House Cleaning",
      intro: "You've been added to the house cleaning schedule. Choose a password to get started.",
      button: "Choose my password",
      foot: "This link works once and expires in 7 days.",
      greeting: name,
    };
  }
  return {
    subject: "Reset your House Cleaning password",
    intro: "Someone (hopefully you) asked to reset your password. Tap below to choose a new one.",
    button: "Reset my password",
    foot: "This link works once and expires in 1 hour. If you didn't ask for this, ignore this email; your password stays the same.",
    greeting: name,
  };
}

// Returns true when the email was sent
export async function sendLinkEmail(to: string, kind: TokenKind, name: string, link: string): Promise<boolean> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn(`Email not set up (GMAIL_USER / GMAIL_APP_PASSWORD). ${kind} link for ${to}: ${link}`);
    return false;
  }
  const c = content(kind, name);
  const transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  try {
    await transporter.sendMail({
      from: `"House Cleaning" <${user}>`,
      to,
      subject: c.subject,
      text: `Hi ${c.greeting},\n\n${c.intro}\n\n${link}\n\n${c.foot}`,
      html: `<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1c1c1e">
  <h2 style="margin:0 0 12px">Hi ${escape(c.greeting)},</h2>
  <p style="line-height:1.5">${escape(c.intro)}</p>
  <p style="margin:28px 0"><a href="${escape(link)}" style="background:#2f7d5b;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${c.button}</a></p>
  <p style="color:#6b6b70;font-size:13px;line-height:1.5">${escape(c.foot)}</p>
</div>`,
    });
    return true;
  } catch (error) {
    console.error("Email failed", error);
    return false;
  }
}
