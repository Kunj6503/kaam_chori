// Sending an invite: make a one-time link and email it. The admin always gets the link back too,
// so they can share it by message if the email doesn't arrive.
import { createToken } from "./tokens";
import { linkFor, sendLinkEmail } from "./email";

// The email and the link say nothing about the admin: the link is only a random code.
export async function sendInvite(request: Request, member: { id: number; name: string; email: string }) {
  const token = await createToken(member.id, "invite");
  const link = linkFor(request, token);
  const emailed = await sendLinkEmail(member.email, "invite", member.name, link);
  return { link, emailed };
}
