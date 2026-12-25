// Clinic hours for the day sheet and the booking form. Change them here.
export const FIRST_SLOT = '09:00';
export const LAST_SLOT = '17:30';
export const SLOT_MINUTES = 30;

const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const asTime = (total) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

// The slot an appointment falls in: 10:17 belongs to 10:00.
export const slotOf = (time) => asTime(minutes(time) - ((minutes(time) - minutes(FIRST_SLOT)) % SLOT_MINUTES + SLOT_MINUTES) % SLOT_MINUTES);

// All slots of the day, stretched if someone was booked outside clinic hours.
export function slots(times = []) {
  const extra = times.map((time) => minutes(slotOf(time)));
  const from = Math.min(minutes(FIRST_SLOT), ...extra);
  const to = Math.max(minutes(LAST_SLOT), ...extra);
  const list = [];
  for (let at = from; at <= to; at += SLOT_MINUTES) if (at >= 0) list.push(asTime(at));
  return list;
}
