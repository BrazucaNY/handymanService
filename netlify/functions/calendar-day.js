// Netlify Serverless Function: Authenticated Day-by-Day Google Calendar Reader for Staff Dashboard
import { verifyStaffSession } from './authHelper.js';
import { getGoogleCalendarDayEvents } from './googleCalendar.js';

function getTodayNyDateString() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const y = parts.find(p => p.type === 'year')?.value;
  const m = parts.find(p => p.type === 'month')?.value;
  const d = parts.find(p => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export async function handler(event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  const isAuthorized = await verifyStaffSession(event);
  if (!isAuthorized) {
    return {
      statusCode: 401,
      headers,
      body: JSON.stringify({ error: 'Unauthorized: Invalid or expired staff session.' })
    };
  }

  try {
    const rawDate = (event.queryStringParameters && event.queryStringParameters.date) || '';
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayNyDateString();

    const events = await getGoogleCalendarDayEvents(dateStr);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        date: dateStr,
        count: events.length,
        events
      })
    };
  } catch (err) {
    console.error('calendar-day error:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        success: false,
        error: err.message || 'Failed to load day schedule from Google Calendar.'
      })
    };
  }
}
