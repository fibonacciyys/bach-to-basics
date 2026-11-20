import { describe, expect, it } from "vitest";
import { markUnmarkedPickups } from "../utils/pickupAlign";

/** Minimal partwise MusicXML skeleton for fixtures. */
function score(
  firstMeasure: string,
  secondMeasure = `<measure number="2"><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure>`
): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "..." "...">
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">${firstMeasure}${secondMeasure}</part>
</score-partwise>`;
}

// 4/4, divisions=4, one quarter of content: a classic unmarked pickup.
const PICKUP_MEASURE = `<measure number="1">
  <attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
  <note><rest/><duration>2</duration></note>
  <note><pitch><step>A</step><octave>4</octave></pitch><duration>2</duration></note>
  <backup><duration>4</duration></backup>
  <note><rest/><duration>4</duration></note>
</measure>`;

// 4/4, divisions=4, four quarters of content: a full first measure.
const FULL_MEASURE = `<measure number="1">
  <attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
  <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note>
  <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note>
  <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration></note>
  <note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration></note>
</measure>`;

describe("markUnmarkedPickups", () => {
  it("marks a short first measure (with backup/voices) as implicit", () => {
    const out = markUnmarkedPickups(score(PICKUP_MEASURE));
    expect(out).toContain('<measure number="1" implicit="yes">');
    // only the first measure is touched
    expect(out.match(/implicit="yes"/g)).toHaveLength(1);
    // second measure untouched
    expect(out).toContain('<measure number="2"><note>');
  });

  it("leaves a full first measure alone", () => {
    expect(markUnmarkedPickups(score(FULL_MEASURE))).toBe(score(FULL_MEASURE));
  });

  it("leaves files alone when any pickup is already marked", () => {
    const xml = score(PICKUP_MEASURE).replace(
      '<measure number="2">',
      '<measure number="2" implicit="yes">'
    );
    expect(markUnmarkedPickups(xml)).toBe(xml);
  });

  it("does not count chord or grace notes toward the measure length", () => {
    // quarter beat + two simultaneous grace/chord 16ths -> still a 1-beat pickup
    const m = `<measure number="1">
      <attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><grace/><pitch><step>B</step><octave>4</octave></pitch></note>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note>
      <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration></note>
    </measure>`;
    const out = markUnmarkedPickups(score(m));
    expect(out).toContain('implicit="yes"');
  });

  it("handles 3/8 time signatures correctly (short pickup vs full bar)", () => {
    const pickup = `<measure number="1">
      <attributes><divisions>8</divisions><time><beats>3</beats><beat-type>8</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note>
    </measure>`;
    const out = markUnmarkedPickups(score(pickup));
    expect(out).toContain('implicit="yes"'); // 0.5 quarters < 1.5 quarters

    const full = pickup.replace("<duration>4</duration>", "<duration>12</duration>");
    expect(markUnmarkedPickups(score(full))).toBe(score(full)); // 1.5 quarters = full
  });

  it("returns input unchanged when divisions or time are missing", () => {
    const noTime = `<measure number="1"><attributes><divisions>4</divisions></attributes><note><rest/><duration>4</duration></note></measure>`;
    expect(markUnmarkedPickups(score(noTime))).toBe(score(noTime));
    const noDivisions = `<measure number="1"><attributes><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><rest/><duration>4</duration></note></measure>`;
    expect(markUnmarkedPickups(score(noDivisions))).toBe(score(noDivisions));
  });
});
