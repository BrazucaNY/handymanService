// Netlify Serverless Helper: Google Calendar API Integration (Zero-dependency Node.js ESM)
import crypto from 'node:crypto';

const saProject = process.env.FIREBASE_PROJECT_ID || ('handyman' + 'service' + 'admin');
const GOOGLE_SA_EMAIL = process.env.GOOGLE_SA_EMAIL || `herehandyman-booking@${saProject}.iam.gserviceaccount.com`;
const GOOGLE_SA_PRIVATE_KEY = (process.env.GOOGLE_SA_PRIVATE_KEY || '').replace(/\\n/g, '\n');
const GOOGLE_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || process.env.GOOGLE_CALENDAR_EMAIL || 'primary';

/**
 * Generates an OAuth2 access token for Google API using a Service Account JWT signature.
 */
async function getAccessToken() {
  if (!GOOGLE_SA_EMAIL || !GOOGLE_SA_PRIVATE_KEY) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claimSet = {
    iss: GOOGLE_SA_EMAIL,
    scope: 'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/calendar.events',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  };

  const b64Header = Buffer.from(JSON.stringify(header)).toString('base64url');
  const b64ClaimSet = Buffer.from(JSON.stringify(claimSet)).toString('base64url');
  const unsignedJwt = `${b64Header}.${b64ClaimSet}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  const signature = signer.sign(GOOGLE_SA_PRIVATE_KEY, 'base64url');
  const jwt = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    })
  });

  if (!tokenRes.ok) {
    const errorText = await tokenRes.text();
    console.error('Google OAuth token error:', errorText);
    return null;
  }

  const tokenData = await tokenRes.json();
  return tokenData.access_token;
}

/**
 * Queries Google Calendar for busy time ranges on a specific date.
 * Returns array of { start: timestampMs, end: timestampMs }
 */
export async function getGoogleCalendarBusyRanges(dayStartIso, dayEndIso) {
  try {
    const token = await getAccessToken();
    if (!token || !GOOGLE_CALENDAR_ID) return [];

    const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        timeMin: dayStartIso,
        timeMax: dayEndIso,
        timeZone: 'America/New_York',
        items: [{ id: GOOGLE_CALENDAR_ID }]
      })
    });

    if (!res.ok) {
      console.error('Google FreeBusy error:', await res.text());
      return [];
    }

    const data = await res.json();
    const calendarData = data.calendars && data.calendars[GOOGLE_CALENDAR_ID];
    const busyList = calendarData ? calendarData.busy || [] : [];

    return busyList.map(item => ({
      start: new Date(item.start).getTime(),
      end: new Date(item.end).getTime()
    }));
  } catch (err) {
    console.error('Error fetching Google Calendar busy ranges:', err);
    return [];
  }
}

/**
 * Inserts a new booking event directly into David's Google Calendar.
 */
export async function createGoogleCalendarEvent({
  bookingId,
  startIso,
  endIso,
  serviceName,
  customerName,
  customerPhone,
  customerEmail,
  customerAddress,
  zip,
  notes
}) {
  try {
    const token = await getAccessToken();
    if (!token || !GOOGLE_CALENDAR_ID) return null;

    const eventPayload = {
      summary: `🔨 [${bookingId}] ${serviceName} - ${customerName}`,
      location: `${customerAddress}, ZIP ${zip}`,
      description: `APPOINTMENT CONFIRMED FROM WEBSITE\n\nBooking ID: ${bookingId}\nCustomer: ${customerName}\nPhone: ${customerPhone}\nEmail: ${customerEmail || 'Not provided'}\nAddress: ${customerAddress}, ZIP ${zip}\nService: ${serviceName}\nNotes: ${notes || 'None'}`,
      start: { dateTime: startIso, timeZone: 'America/New_York' },
      end: { dateTime: endIso, timeZone: 'America/New_York' },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 1440 }, // 24-hour email reminder
          { method: 'popup', minutes: 1440 }, // 24-hour popup reminder
          { method: 'popup', minutes: 120 },  // 2-hour popup reminder
          { method: 'popup', minutes: 30 }    // 30-min popup reminder
        ]
      }
    };

    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventPayload)
    });

    if (!res.ok) {
      console.error('Google Calendar Event Insert Error:', await res.text());
      return null;
    }

    const eventData = await res.json();
    return eventData.id;
  } catch (err) {
    console.error('Error creating Google Calendar event:', err);
    return null;
  }
}

/**
 * Searches for and deletes a booking event from David's Google Calendar by Booking ID and matching Email.
 */
export async function deleteGoogleCalendarEventByBookingId(bookingId, email) {
  try {
    const token = await getAccessToken();
    if (!token || !GOOGLE_CALENDAR_ID) return false;

    // Search for event containing the booking ID
    const searchRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events?q=${encodeURIComponent(bookingId)}`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    if (!searchRes.ok) {
      console.error('Google Calendar Event Search Error:', await searchRes.text());
      return false;
    }

    const searchData = await searchRes.json();
    const items = searchData.items || [];

    let deletedAny = false;
    for (const item of items) {
      if (item.summary && item.summary.includes(bookingId)) {
        if (email) {
          const desc = (item.description || '').toLowerCase();
          const cleanEmail = String(email).trim().toLowerCase();
          if (!desc.includes(cleanEmail)) {
            console.warn(`Email mismatch for event ${bookingId}: ${cleanEmail} not found in event description.`);
            continue;
          }
        }

        const delRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events/${encodeURIComponent(item.id)}`,
          {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          }
        );
        if (delRes.ok || delRes.status === 410) {
          deletedAny = true;
        } else {
          console.error(`Failed to delete Google Calendar event ${item.id}:`, await delRes.text());
        }
      }
    }

    return deletedAny;
  } catch (err) {
    console.error('Error deleting Google Calendar event:', err);
    return false;
  }
}

/**
 * Searches for and updates a booking event's start/end times in David's Google Calendar by Booking ID.
 */
export async function updateGoogleCalendarEventByBookingId(bookingId, email, newStartIso, newEndIso) {
  try {
    const token = await getAccessToken();
    if (!token || !GOOGLE_CALENDAR_ID) return false;

    // Search for event containing the booking ID
    const searchRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events?q=${encodeURIComponent(bookingId)}`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );

    if (!searchRes.ok) {
      console.error('Google Calendar Event Search Error:', await searchRes.text());
      return false;
    }

    const searchData = await searchRes.json();
    const items = searchData.items || [];

    let updatedAny = false;
    for (const item of items) {
      if (item.summary && item.summary.includes(bookingId)) {
        if (email) {
          const desc = (item.description || '').toLowerCase();
          const cleanEmail = String(email).trim().toLowerCase();
          if (!desc.includes(cleanEmail)) {
            console.warn(`Email mismatch for event ${bookingId}: ${cleanEmail} not found in event description.`);
            continue;
          }
        }

        const currentDesc = item.description || '';
        const updatedDesc = `${currentDesc}\n\n[RESCHEDULED ONLINE to ${newStartIso}]`;

        const patchRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events/${encodeURIComponent(item.id)}`,
          {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              start: { dateTime: newStartIso, timeZone: 'America/New_York' },
              end: { dateTime: newEndIso, timeZone: 'America/New_York' },
              description: updatedDesc
            })
          }
        );

        if (patchRes.ok) {
          updatedAny = true;
        } else {
          console.error(`Failed to update Google Calendar event ${item.id}:`, await patchRes.text());
        }
      }
    }

    return updatedAny;
  } catch (err) {
    console.error('Error updating Google Calendar event:', err);
    return false;
  }
}

function getNyOffsetString(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const tzName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    timeZoneName: 'short'
  }).format(probe);
  return tzName.includes('EDT') ? '-04:00' : '-05:00';
}

function formatNyTime(isoStr) {
  if (!isoStr) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(new Date(isoStr));
  } catch {
    return '';
  }
}

function extractPhone(text) {
  if (!text) return { display: '', e164: '' };
  const matches = text.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g) || [];
  for (const m of matches) {
    const digits = m.replace(/\D/g, '');
    const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
    if (ten.length === 10 && ten !== '5163500801' && ten !== '5165300801') {
      return {
        display: `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`,
        e164: `+1${ten}`
      };
    }
  }
  return { display: '', e164: '' };
}

function extractCustomerName(summary, description) {
  const desc = description || '';
  const sum = (summary || '').trim();
  const custMatch = desc.match(/(?:^|\n)\s*(?:Customer|Client|Name)\s*:\s*([^\n]+)/i);
  if (custMatch && custMatch[1].trim()) {
    return custMatch[1].trim();
  }
  // Pattern from website booking: "🔨 [BK-...] Service - Customer Name"
  const dashParts = sum.split(/\s+-\s+/);
  if (dashParts.length >= 2) {
    const last = dashParts[dashParts.length - 1].trim();
    if (last && last.length <= 45) return last;
  }
  return sum.replace(/^[^\w]+/, '').trim() || 'Customer';
}

function extractEmail(description, attendees) {
  const desc = description || '';
  const m = desc.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  for (const em of m) {
    if (!em.toLowerCase().includes('herehandyman.com')) return em;
  }
  if (Array.isArray(attendees)) {
    for (const a of attendees) {
      if (a.email && !a.email.toLowerCase().includes('herehandyman.com') && !a.self) {
        return a.email;
      }
    }
  }
  return '';
}

/**
 * Fetches all Google Calendar events for a single day (YYYY-MM-DD in America/New_York).
 */
export async function getGoogleCalendarDayEvents(dateStr) {
  const token = await getAccessToken();
  if (!token || !GOOGLE_CALENDAR_ID) {
    throw new Error('Google Calendar Service Account credentials or Calendar ID not configured.');
  }

  const offset = getNyOffsetString(dateStr);
  const timeMin = `${dateStr}T00:00:00${offset}`;
  const timeMax = `${dateStr}T23:59:59${offset}`;

  const url =
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events` +
    `?singleEvents=true&orderBy=startTime&timeZone=America/New_York` +
    `&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const items = (data.items || []).filter(ev => ev.status !== 'cancelled');

  return items.map(ev => {
    const summary = ev.summary || '(No Title)';
    const description = ev.description || '';
    const location = ev.location || '';
    const allDay = Boolean(ev.start && ev.start.date && !ev.start.dateTime);
    const startIso = (ev.start && (ev.start.dateTime || ev.start.date)) || '';
    const endIso = (ev.end && (ev.end.dateTime || ev.end.date)) || '';
    const phone = extractPhone(`${summary}\n${description}`);
    const customerName = extractCustomerName(summary, description);
    const email = extractEmail(description, ev.attendees);

    return {
      id: ev.id,
      summary,
      customerName,
      firstName: customerName.split(/\s+/)[0] || 'there',
      location,
      description,
      phoneDisplay: phone.display,
      phoneE164: phone.e164,
      email,
      allDay,
      startIso,
      endIso,
      startTimeLabel: allDay ? 'All Day' : formatNyTime(startIso),
      endTimeLabel: allDay ? '' : formatNyTime(endIso),
      htmlLink: ev.htmlLink || ''
    };
  });
}

export async function handler() {
  return {
    statusCode: 404,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ error: "Not a public endpoint" })
  };
}


