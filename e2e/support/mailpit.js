import { expect } from '@playwright/test';
import { MAILPIT_URL } from './env.js';

/**
 * Waits for the newest email to `to` whose subject matches and, when given, whose body
 * contains `containing` (such as a booking code), and returns it with its HTML and text.
 */
export async function waitForEmail(request, to, subject, { containing } = {}) {
  let message;
  const query = `to:"${to}"${containing ? ` "${containing}"` : ''}`;
  await expect.poll(async () => {
    const response = await request.get(`${MAILPIT_URL}/api/v1/search`, { params: { query, limit: 10 } });
    if (!response.ok()) return false;
    const { messages } = await response.json();
    message = messages.find((item) => subject.test(item.Subject));
    return Boolean(message);
  }, { message: `email to ${to} matching ${subject}`, timeout: 30_000, intervals: [500, 1_000, 2_000] }).toBe(true);

  const response = await request.get(`${MAILPIT_URL}/api/v1/message/${message.ID}`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

/** Returns the first link in an email whose URL matches `pattern`. */
export function findLink(email, pattern) {
  const links = [...(email.HTML ?? '').matchAll(/href="([^"]+)"/g)].map((match) => match[1].replaceAll('&amp;', '&'));
  const textLinks = (email.Text ?? '').match(/https?:\/\/\S+/g) ?? [];
  const link = [...links, ...textLinks].find((url) => pattern.test(url));
  expect(link, `link matching ${pattern} in "${email.Subject}"`).toBeTruthy();
  return link;
}
