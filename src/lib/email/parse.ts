// Minimal MIME handling for the text we actually feed the signal analyzer:
// folded headers, RFC 2047 encoded-words, and the text/plain part of a
// multipart message. Not a general mail parser — fetching the raw SOURCE and
// keeping only readable plain text is enough for status extraction.

const decodeWord = (encoded: string, charset: string, payload: string): string => {
  const normalizedCharset = charset.toLowerCase();
  if (normalizedCharset.includes("utf-8") || normalizedCharset.includes("us-ascii")) {
    if (encoded.toUpperCase() === "B") {
      try {
        return Buffer.from(payload, "base64").toString("utf8");
      } catch {
        return payload;
      }
    }
    return payload
      .replace(/_/g, " ")
      .replace(/=([0-9A-F]{2})/gi, (_match, hex: string) =>
        String.fromCharCode(parseInt(hex, 16)),
      );
  }
  if (encoded.toUpperCase() === "B") {
    try {
      return Buffer.from(payload, "base64").toString("latin1");
    } catch {
      return payload;
    }
  }
  return payload;
};

export function decodeHeaderValue(value: string): string {
  return value
    .replace(/=\?([^?\s]+)\?([BbQq])\?([^?]*)\?=/g, (_match, charset, encoding, payload) =>
      decodeWord(encoding, charset, payload),
    )
    .replace(/\s+/g, " ")
    .trim();
}

interface ParsedMail {
  headers: Record<string, string>;
  body: string;
}

export function parseRawEmail(raw: string): ParsedMail {
  const headerEnd = raw.indexOf("\r\n\r\n") !== -1
    ? raw.indexOf("\r\n\r\n")
    : raw.indexOf("\n\n");
  const headerBlock = headerEnd === -1 ? raw : raw.slice(0, headerEnd);
  const rest = headerEnd === -1 ? "" : raw.slice(headerEnd);

  const headers: Record<string, string> = {};
  let currentKey: string | null = null;
  for (const line of headerBlock.split(/\r?\n/)) {
    if (/^[ \t]/.test(line) && currentKey) {
      headers[currentKey] += ` ${line.trim()}`;
      continue;
    }
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (match) {
      currentKey = match[1].trim().toLowerCase();
      headers[currentKey] = match[2].trim();
    }
  }

  const boundary = headers["content-type"]?.match(/boundary="?([^";]+)"?/i)?.[1];
  let body = rest.replace(/^\r?\n\r?\n/, "");

  if (boundary) {
    const parts = body.split(`--${boundary}`).slice(1);
    const plain = parts
      .map((part) => part.replace(/^-{2}.*$/m, ""))
      .find((part) => /content-type:\s*text\/plain/i.test(part));
    if (plain) {
      const partBody = plain.slice(plain.indexOf("\r\n\r\n") + 4 !== 3 ? plain.indexOf("\r\n\r\n") + 4 : plain.indexOf("\n\n") + 2);
      body = decodeTransferBody(plain, partBody);
    }
  } else if (/content-transfer-encoding:\s*base64/i.test(headerBlock)) {
    body = decodeBase64(body);
  } else if (/content-transfer-encoding:\s*quoted-printable/i.test(headerBlock)) {
    body = decodeQuotedPrintable(body);
  }

  return { headers, body: body.trim() };
}

function decodeBase64(text: string): string {
  try {
    return Buffer.from(text.replace(/\s+/g, ""), "base64").toString("utf8");
  } catch {
    return text;
  }
}

function decodeQuotedPrintable(text: string): string {
  return text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/gi, (_match, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

function decodeTransferBody(part: string, body: string): string {
  if (/content-transfer-encoding:\s*base64/i.test(part)) return decodeBase64(body);
  if (/content-transfer-encoding:\s*quoted-printable/i.test(part)) {
    return decodeQuotedPrintable(body);
  }
  return body;
}

export interface RawEmailSummary {
  from: string;
  subject: string;
  date: string;
  text: string;
}

export function summarizeRawEmail(raw: string): RawEmailSummary {
  const { headers, body } = parseRawEmail(raw);
  const subject = decodeHeaderValue(headers.subject ?? "(no subject)");
  const from = decodeHeaderValue(headers.from ?? "");
  const text = [subject, body].filter(Boolean).join("\n\n").slice(0, 12_000);
  return { from, subject, date: headers.date ?? "", text };
}

// Which tracked jobs an email plausibly belongs to: company or title tokens in
// the subject/body. Scored, so the caller can take the best match only.
export function scoreEmailForJob(
  email: { from: string; subject: string; text: string },
  job: { company: string; title: string },
): number {
  const haystack =
    `${email.from} ${email.subject} ${email.text}`.toLowerCase();

  let score = 0;
  for (const token of job.company.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2)) {
    if (haystack.includes(token)) score += 2;
  }
  for (const token of job.title.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3)) {
    if (haystack.includes(token)) score += 1;
  }
  return score;
}
