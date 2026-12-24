/**
 * A phone in another time zone, for tests of days (24 Dec 2026).
 *
 * JavaScript reads a day without a time ("2026-12-30") as midnight UTC. Asked for
 * its local day, that is the 29th for everybody west of Greenwich and the 30th for
 * everybody else. The tests run in UTC on GitHub, and east of it on the computers
 * the app is written on, so none of them could see a date picker that marked the
 * wrong day all over the Americas.
 *
 * Setting `process.env.TZ` in a test changes nothing: Jest gives every test file a
 * copy. This sets the real one, which belongs to Node's own context, and Node reads
 * its zone again each time that changes.
 */
const vm: { runInThisContext(code: string): { env: Record<string, string | undefined> } } = require('vm');

const node = vm.runInThisContext('process');
const zoneNow = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const ownZone = zoneNow();

/** Where a day read as midnight UTC is still the day before: the last zone on this side, New York, and a half-hour one. */
export const WEST_OF_GREENWICH = ['Pacific/Pago_Pago', 'America/New_York', 'America/St_Johns'];

/** Both sides of Greenwich, to the last zone on each. */
export const TIME_ZONES = [...WEST_OF_GREENWICH, 'Europe/London', 'Indian/Mauritius', 'Pacific/Kiritimati'];

/** Puts the phone in this zone until the next call, or the end of the file. */
export function setPhoneTimeZone(zone: string): void {
  node.env.TZ = zone;
  // A name that Node does not know leaves it in UTC, where a test of this passes whatever the code does.
  if (zoneNow() !== zone) throw new Error(`The time zone is ${zoneNow()}, not ${zone}.`);
}

// The next file in this process starts in the zone this one did. Set, not deleted: without the variable Node can stay
// in the last zone.
afterAll(() => {
  node.env.TZ = ownZone;
});
