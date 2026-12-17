import { z } from "zod";

export const EmailSettingsSchema = z.object({
  host: z.string().min(1).max(200).default("imap.gmail.com"),
  port: z.number().int().min(1).max(65535).default(993),
  secure: z.boolean().default(true),
  user: z.string().min(1).max(200),
  // Write-only: omitted/empty keeps the stored password.
  password: z.string().max(500).optional(),
  mailbox: z.string().min(1).max(100).default("INBOX"),
  daysBack: z.number().int().min(1).max(180).default(30),
  maxMessages: z.number().int().min(1).max(100).default(30),
});

export interface EmailSettingsView {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  mailbox: string;
  daysBack: number;
  maxMessages: number;
  hasPassword: boolean;
  passwordLast4?: string;
}

export interface FetchedEmail {
  uid: number;
  from: string;
  subject: string;
  date: string;
  text: string;
}
