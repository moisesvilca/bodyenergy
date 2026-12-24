import nodemailer from 'nodemailer';
import type { EmailSender } from './types.js';

export function createEmail(smtp: {
  host: string;
  port: number;
  user: string;
  password: string;
  from?: string;
}): EmailSender {
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.password },
  });
  return {
    async send({ to, subject, text }) {
      await transport.sendMail({ from: smtp.from ?? smtp.user, to, subject, text });
    },
  };
}
