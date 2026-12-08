// Notifications: every message is saved to the in-app updates feed (the bell),
// and sent as a push notification to phones that turned reminders on.
import * as webpush from "web-push";
import { sql } from "./db";

export type PushMessage = { title: string; body: string };
type Options = {
  anonymous?: boolean; // board posts: never record who did it, show the day only
  log?: boolean; //       false = push only, no update in the feed (e.g. test notifications)
  noteId?: number; //     board post this update is about: removing the post removes the update too
};

let configured = false;
function configure(): boolean {
  if (configured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    console.warn("VAPID keys missing: push notifications are off");
    return false;
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

// Save to the updates feed. A failure here never stops the push.
async function logActivity(memberId: number | null, exceptId: number | null, message: PushMessage, anonymous: boolean, noteId?: number) {
  try {
    if (noteId) {
      await sql`
        INSERT INTO activity (member_id, except_member_id, title, body, anonymous, note_id)
        VALUES (${memberId}, ${exceptId}, ${message.title}, ${message.body}, ${anonymous}, ${noteId})`;
      return;
    }
    await sql`
      INSERT INTO activity (member_id, except_member_id, title, body, anonymous)
      VALUES (${memberId}, ${exceptId}, ${message.title}, ${message.body}, ${anonymous})`;
  } catch (error) {
    console.error("Could not save update", error);
  }
}

type SubscriptionRow = { id: number; endpoint: string; p256dh: string; auth: string };

// Push to every phone of these members. Returns how many were sent.
async function pushTo(memberIds: number[], message: PushMessage): Promise<number> {
  if (memberIds.length === 0 || !configure()) return 0;

  const subs = (await sql`
    SELECT id, endpoint, p256dh, auth FROM push_subscriptions
    WHERE member_id = ANY(${memberIds})`) as SubscriptionRow[];

  let sent = 0;
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ ...message, url: "/" })
        );
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          // The phone unsubscribed or the app was removed: forget this address
          await sql`DELETE FROM push_subscriptions WHERE id = ${sub.id}`;
        } else {
          console.error("Push failed", status, error);
        }
      }
    })
  );
  return sent;
}

// To specific people
export async function sendToMembers(memberIds: number[], message: PushMessage, options: Options = {}) {
  if (options.log !== false) {
    for (const id of memberIds) await logActivity(id, null, message, !!options.anonymous, options.noteId);
  }
  return pushTo(memberIds, message);
}

// To everyone in the house, optionally skipping the person who did it
export async function sendToEveryone(message: PushMessage, exceptMemberId?: number, options: Options = {}) {
  if (options.log !== false) {
    await logActivity(null, options.anonymous ? null : (exceptMemberId ?? null), message, !!options.anonymous, options.noteId);
  }
  const rows = (await sql`SELECT id FROM members WHERE active`) as { id: number }[];
  return pushTo(rows.map((r) => r.id).filter((id) => id !== exceptMemberId), message);
}

export async function sendToAdmins(message: PushMessage) {
  const rows = (await sql`SELECT id FROM members WHERE is_admin AND active`) as { id: number }[];
  return sendToMembers(rows.map((r) => r.id), message);
}
