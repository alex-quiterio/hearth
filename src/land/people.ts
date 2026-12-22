// People near the land, as Alex keeps them in the Land people note: one `### Name` block each under
// `## People`, with `- key: value` lines. Pure: text in, values out.

export const STATUSES = ["new", "written", "talking", "resting"] as const;
export type LandStatus = (typeof STATUSES)[number];

export type LandPerson = {
  name: string;
  place: string;
  /** new: never written to; written: ball with them; talking: a thread is alive; resting: kept in the note, off the page. */
  status: LandStatus;
  /** Who they are, from their own words. */
  about: string;
  /** What the two could do together: a guess until Alex says so. */
  together: string;
  /** Where to reach them. */
  door: string;
  link: string | null;
};

const isStatus = (s: string): s is LandStatus => (STATUSES as readonly string[]).includes(s);

/** Everyone in the `## People` section's text, in the note's order. An unknown or missing status reads as new. */
export function landPeople(section: string): LandPerson[] {
  return section.split(/^### /m).slice(1).flatMap((block) => {
    const [head = "", ...lines] = block.split("\n");
    const name = head.trim();
    if (!name) return [];
    const at = new Map<string, string>();
    for (const l of lines) {
      const m = l.match(/^- (\w+):\s*(.*)$/);
      if (m) at.set(m[1]!.toLowerCase(), m[2]!.trim());
    }
    const get = (k: string) => at.get(k) ?? "";
    const status = get("status").toLowerCase();
    const link = get("link");
    return [{ name, place: get("place"), status: isStatus(status) ? status : "new", about: get("about"), together: get("together"), door: get("door"), link: /^https?:\/\//.test(link) ? link : null }];
  });
}
