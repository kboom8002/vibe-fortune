/**
 * Resolve wall-clock date/time parts in an explicit IANA timezone and format
 * an ISO-8601 datetime string with the accurate UTC offset (DST-aware).
 */
function readZoneWallClockParts(epochMs: number, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date(epochMs));
  const pick = (type: string) => parseInt(parts.find((p) => p.type === type)?.value || "0", 10);

  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour") % 24,
    minute: pick("minute"),
    second: pick("second"),
  };
}

export function getIanaUtcOffsetMinutes(dateStr: string, timeStr: string, timeZone: string): number {
  const tz = (timeZone || "Asia/Seoul").trim();
  if (tz.toUpperCase() === "UTC" || tz === "Etc/UTC" || tz === "GMT") {
    return 0;
  }

  const [yStr, mStr, dStr] = dateStr.split("-");
  const [hhStr = "12", mmStr = "00", ssStr = "00"] = timeStr.split(":");
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const d = parseInt(dStr, 10);
  const hh = parseInt(hhStr, 10) || 0;
  const mm = parseInt(mmStr, 10) || 0;
  const ss = parseInt(ssStr, 10) || 0;

  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return 9 * 60;
  }

  // Two-step fixed-point resolution handles DST boundary transitions accurately
  const wallAsUtc = Date.UTC(y, m - 1, d, hh, mm, ss);
  const pass1 = readZoneWallClockParts(wallAsUtc, tz);
  const pass1Utc = Date.UTC(pass1.year, pass1.month - 1, pass1.day, pass1.hour, pass1.minute, pass1.second);
  const approxOffsetMin = Math.round((pass1Utc - wallAsUtc) / 60_000);

  const refinedUtc = wallAsUtc - approxOffsetMin * 60_000;
  const pass2 = readZoneWallClockParts(refinedUtc, tz);
  const pass2Utc = Date.UTC(pass2.year, pass2.month - 1, pass2.day, pass2.hour, pass2.minute, pass2.second);
  return Math.round((pass2Utc - refinedUtc) / 60_000);
}

export function formatUtcOffset(offsetMinutes: number, timeZone?: string): string {
  if (offsetMinutes === 0 && (timeZone || "").toUpperCase() === "UTC") {
    return "Z";
  }
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMinutes);
  const hrs = String(Math.floor(absMin / 60)).padStart(2, "0");
  const mins = String(absMin % 60).padStart(2, "0");
  return `${sign}${hrs}:${mins}`;
}

export function formatLocalDateTimeWithIanaOffset(
  dateStr: string,
  timeStr: string,
  timeZone: string
): string {
  const [hh = "12", mm = "00", ss = "00"] = (timeStr || "12:00:00").split(":");
  const normalizedTime = `${hh.padStart(2, "0")}:${mm.padStart(2, "0")}:${ss.padStart(2, "0")}`;
  try {
    const offsetMinutes = getIanaUtcOffsetMinutes(dateStr, normalizedTime, timeZone || "Asia/Seoul");
    const offsetStr = formatUtcOffset(offsetMinutes, timeZone);
    return `${dateStr}T${normalizedTime}${offsetStr}`;
  } catch {
    const fallbackOffset = (timeZone || "").toUpperCase() === "UTC" ? "Z" : "+09:00";
    return `${dateStr}T${normalizedTime}${fallbackOffset}`;
  }
}
