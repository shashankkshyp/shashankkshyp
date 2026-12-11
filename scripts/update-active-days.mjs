import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const graphqlEndpoint = 'https://api.github.com/graphql';
const outputPath = fileURLToPath(new URL('../generated/active-days.json', import.meta.url));

function getDateRange(now) {
  const today = now.toISOString().slice(0, 10);
  return {
    from: `${now.getUTCFullYear()}-01-01T00:00:00Z`,
    to: `${today}T23:59:59Z`,
    fromDate: `${now.getUTCFullYear()}-01-01`,
    toDate: today,
  };
}

export function calculateActiveDays(contributionDays, fromDate, toDate) {
  if (!Array.isArray(contributionDays)) {
    throw new Error('GitHub returned an invalid contribution-days list.');
  }

  const activeDates = new Set();
  for (const day of contributionDays) {
    if (
      typeof day?.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day.date) ||
      !Number.isInteger(day.contributionCount)
    ) {
      throw new Error('GitHub returned an invalid contribution day.');
    }

    if (
      day.contributionCount > 0 &&
      day.date >= fromDate &&
      day.date <= toDate
    ) {
      activeDates.add(day.date);
    }
  }

  return activeDates.size;
}

async function fetchActiveDays(login, token, now) {
  const { from, to, fromDate, toDate } = getDateRange(now);
  const response = await fetch(graphqlEndpoint, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      query: `query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            contributionCalendar {
              weeks {
                contributionDays {
                  date
                  contributionCount
                }
              }
            }
          }
        }
      }`,
      variables: { login, from, to },
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed with HTTP ${response.status}.`);
  }

  const result = await response.json();
  if (result.errors?.length) {
    throw new Error(`GitHub GraphQL request failed: ${result.errors.map((error) => error.message).join('; ')}`);
  }

  const weeks = result.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
  if (!Array.isArray(weeks)) {
    throw new Error(`GitHub returned no contribution calendar for "${login}".`);
  }

  const contributionDays = weeks.flatMap((week) => {
    if (!Array.isArray(week.contributionDays)) {
      throw new Error('GitHub returned an invalid contribution week.');
    }
    return week.contributionDays;
  });

  return calculateActiveDays(contributionDays, fromDate, toDate);
}

async function writeBadge(count, path) {
  let existing;
  try {
    existing = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) {
      throw error;
    }
  }

  if (existing?.message === String(count)) {
    return false;
  }

  const content = `${JSON.stringify({
    schemaVersion: 1,
    label: 'Active Days',
    message: String(count),
    color: 'brightgreen',
  }, null, 2)}\n`;
  const temporaryPath = `${path}.${process.pid}.tmp`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(temporaryPath, content, 'utf8');
  await rename(temporaryPath, path);
  return true;
}

export async function updateActiveDays({ login, token, now = new Date(), path = outputPath }) {
  if (!login || !token) {
    throw new Error('GITHUB_OWNER and GITHUB_TOKEN are required.');
  }

  const count = await fetchActiveDays(login, token, now);
  const changed = await writeBadge(count, path);
  return { count, changed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const result = await updateActiveDays({
      login: process.env.GITHUB_OWNER,
      token: process.env.GITHUB_TOKEN,
    });
    console.log(`Active days: ${result.count}${result.changed ? ' (updated)' : ' (unchanged)'}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
