/**
 * MusicXML pickup-measure normalizer.
 *
 * Publisher exports (Sibelius, Finale, ...) often write a short first measure
 * - a pickup / anacrusis - WITHOUT the `implicit="yes"` attribute that the
 * MusicXML spec defines for it. The two consumers of the file then disagree
 * on the measure grid:
 *
 *   - music21 (backend MIDI conversion -> audio, falling notes, cursor clock)
 *     honors the actual content length, e.g. a 1-beat pickup.
 *   - AlphaTab (sheet rendering) only treats a measure as anacrusis when it
 *     carries `implicit="yes"`; otherwise it pads it to the full time
 *     signature, shifting every following bar forward in tick space.
 *
 * The mismatch makes the sheet cursor lag behind the audio by the padding
 * (e.g. 3 beats for a 1-beat pickup written in 4/4 - 3 whole seconds at
 * 60 BPM).
 *
 * `markUnmarkedPickups` re-adds the missing attribute so both timelines
 * agree. It only touches a part's FIRST measure, and only when the file
 * declares no pickups at all, so well-formed files pass through untouched.
 */

/** Measured content of one <measure> block, in quarter notes. */
interface MeasureInfo {
  contentQuarters: number;
  sigQuarters: number;
}

/**
 * Adds `implicit="yes"` to unmarked pickup measures (partwise scores only).
 * Returns the input unchanged when the file already declares pickups, has no
 * short first measures, or lacks the metadata needed to tell.
 */
export function markUnmarkedPickups(xml: string): string {
  // Trust files that already mark their pickups explicitly.
  if (/<measure\b[^>]*\bimplicit\s*=\s*"yes"/.test(xml)) return xml;

  // Partwise layout: <part id="P1"> <measure/>... </part>. In timewise files
  // the <part> blocks contain no <measure> children, so the per-part scan
  // below simply finds nothing and the file passes through unchanged.
  const partRe = /<part\b[^>]*>[\s\S]*?<\/part\s*>/g;
  let out = "";
  let last = 0;
  let patchedAny = false;
  for (let m = partRe.exec(xml); m; m = partRe.exec(xml)) {
    const patched = patchPartFirstMeasure(m[0]);
    if (patched !== m[0]) patchedAny = true;
    out += xml.slice(last, m.index) + patched;
    last = m.index + m[0].length;
  }
  if (!patchedAny) return xml;
  return out + xml.slice(last);
}

/** Patch the first measure of one <part> block if it is an unmarked pickup. */
function patchPartFirstMeasure(partBlock: string): string {
  const m = partBlock.match(/<measure\b[^>]*>[\s\S]*?<\/measure\s*>/);
  if (!m) return partBlock;

  const measureBlock = m[0];
  const tagEnd = measureBlock.indexOf(">");
  if (tagEnd === -1) return partBlock;
  const openTag = measureBlock.slice(0, tagEnd);
  if (/\bimplicit\s*=/.test(openTag)) return partBlock; // has any implicit attr

  const info = measureContentInfo(measureBlock);
  if (!info) return partBlock;
  if (info.contentQuarters >= info.sigQuarters - 0.01) return partBlock;

  // Splice `implicit="yes"` into the opening tag.
  const patchedMeasure = `${openTag} implicit="yes"${measureBlock.slice(tagEnd)}`;
  const at = partBlock.indexOf(measureBlock);
  return partBlock.slice(0, at) + patchedMeasure + partBlock.slice(at + measureBlock.length);
}

/**
 * Compute a measure's notated length vs its time signature.
 * Walks <note>/<backup>/<forward> in document order with a single cursor,
 * exactly like a MusicXML renderer does: chord and grace notes do not
 * advance the cursor, backups rewind it (multi-voice), forwards skip ahead.
 * Returns null when divisions or the time signature are missing/unreadable.
 */
function measureContentInfo(measureBlock: string): MeasureInfo | null {
  const divisions = Number(measureBlock.match(/<divisions>(\d+)</)?.[1]);
  if (!divisions || Number.isNaN(divisions)) return null;

  const timeBlock = measureBlock.match(/<time\b[^>]*>[\s\S]*?<\/time\s*>/)?.[0];
  if (!timeBlock) return null;
  const beats = Number(timeBlock.match(/<beats>(\d+)</)?.[1]);
  const beatType = Number(timeBlock.match(/<beat-type>(\d+)</)?.[1]);
  if (!beats || !beatType) return null;

  let pos = 0; // cursor in divisions
  let maxPos = 0; // longest voice = notated measure length
  const tokenRe = /<(note|backup|forward)\b[^>]*>[\s\S]*?<\/\1\s*>/g;
  for (const t of measureBlock.match(tokenRe) ?? []) {
    const dur = Number(t.match(/<duration>(\d+)</)?.[1] ?? 0);
    if (t.startsWith("<note")) {
      // Chord notes sound simultaneously with the previous note; grace notes
      // take no time. Neither advances the cursor.
      if (/<chord\b|<grace\b/.test(t)) continue;
      pos += dur;
    } else if (t.startsWith("<backup")) {
      pos -= dur;
    } else {
      pos += dur; // <forward>
    }
    if (pos > maxPos) maxPos = pos;
  }
  return { contentQuarters: maxPos / divisions, sigQuarters: (beats * 4) / beatType };
}
