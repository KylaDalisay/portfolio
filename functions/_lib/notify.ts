import type { Env } from './types';

/** Best effort. A failure here never affects saving the message. */
export async function notifyNewMessage(env: Env, m: { name: string; email: string; subject: string; message: string }) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_TO || !env.NOTIFY_FROM) return;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.NOTIFY_FROM,
        to: [env.NOTIFY_TO],
        reply_to: m.email,
        subject: `New portfolio message: ${m.subject}`.slice(0, 200),
        text: `From: ${m.name} <${m.email}>\n\n${m.message}\n\nManage it in Portfolio Studio.`,
      }),
    });
    if (!res.ok) console.error('Notification email failed with status', res.status);
  } catch {
    console.error('Notification email failed');
  }
}