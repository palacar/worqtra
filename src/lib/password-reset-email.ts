import { escapeHtml } from "@/lib/mail";

export function masterInviteEmail(link: string, name: string) {
  const subject = "Set your Worqtra Master password";
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
      <p>Hi ${escapeHtml(name)},</p>
      <p>You were added as a Worqtra Master Admin. Use this link to choose your password. It expires in 24 hours.</p>
      <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#9a3412;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px">Set password</a></p>
      <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(link)}</p>
      <p style="font-size:12px;color:#888">Worqtra</p>
    </div>`;
  const text = `Hi ${name},\n\nYou were added as a Worqtra Master Admin. Set your password:\n${link}\n\nThis link expires in 24 hours.`;
  return { subject, html, text };
}

export function passwordResetEmail(link: string) {
  const subject = "Reset your Worqtra password";
  const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
      <p>Use this link to choose a new Worqtra password. It expires in 1 hour.</p>
      <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#9a3412;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px">Reset password</a></p>
      <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(link)}</p>
      <p style="font-size:12px;color:#888">Worqtra</p>
    </div>`;
  const text = `Reset your Worqtra password:\n${link}\n\nThis link expires in 1 hour.`;
  return { subject, html, text };
}
