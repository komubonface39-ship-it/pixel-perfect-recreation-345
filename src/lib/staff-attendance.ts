const TIME_ZONE = "Africa/Nairobi";

export type ApprovedStaffAttendanceRole = "teacher" | "headteacher" | "deputy_headteacher";

export const APPROVED_STAFF_ATTENDANCE_ROLES: readonly ApprovedStaffAttendanceRole[] = [
  "teacher",
  "headteacher",
  "deputy_headteacher",
];

function timeZoneParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: "year" | "month" | "day" | "hour" | "minute") =>
    Number(parts.find((value) => value.type === type)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

export function nairobiDate(date = new Date()) {
  const { year, month, day } = timeZoneParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function daysBefore(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

export function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatAttendanceDate(value: string) {
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: TIME_ZONE,
    dateStyle: "full",
  }).format(new Date(`${value}T12:00:00Z`));
}

export function toNairobiDateTimeInput(value: string) {
  const { year, month, day, hour, minute } = timeZoneParts(new Date(value));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function nairobiDateTimeToIso(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid Nairobi date and time.");
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const requested = {
    year: Number(yearText),
    month: Number(monthText),
    day: Number(dayText),
    hour: Number(hourText),
    minute: Number(minuteText),
  };
  const localAsUtc = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(localAsUtc)) throw new Error("Enter a valid Nairobi date and time.");

  const guessedLocal = timeZoneParts(new Date(localAsUtc));
  const guessedLocalAsUtc = Date.UTC(
    guessedLocal.year,
    guessedLocal.month - 1,
    guessedLocal.day,
    guessedLocal.hour,
    guessedLocal.minute,
  );
  const instant = new Date(localAsUtc - (guessedLocalAsUtc - localAsUtc));
  const actual = timeZoneParts(instant);
  if (
    actual.year !== requested.year
    || actual.month !== requested.month
    || actual.day !== requested.day
    || actual.hour !== requested.hour
    || actual.minute !== requested.minute
  ) {
    throw new Error("Enter a valid Nairobi date and time.");
  }
  return instant.toISOString();
}
