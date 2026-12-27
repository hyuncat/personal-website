// Crossplay uses NWL2023 with 182 exclusions. The inflected forms matter,
// e.g. ADRENALIN and its plural are excluded, ADRENALINE is still playable.
// https://thenewyorktimeshelpcenter.helpjuice.com/crossplay-app
// https://www.brentsleeper.com/uploads/2026/crossplay-removed-words.txt
export const excluded = new Set<string>()
function exclude(stems: string, ...suffixes: string[]) {
  for (const word of stems.split(/\s+/)) {
    excluded.add(word)
    for (const suffix of suffixes) excluded.add(word + suffix)
  }
}

exclude(
  `BIRO EMMY LILO DOBRO FREON JELLO LYCRA MYLAR ORLON BRILLO COMSAT DACRON
JETWAY KEWPIE LUCITE OZALID PERNOD REXINE TANNOY TEFLON VELCRO BOURSIN
FORMICA FRISBEE JACUZZI REALTOR SECONAL SHINOLA STETSON THERMIT TOFUTTI
AQUALUNG BAKELITE BENADRYL MAILGRAM MASONITE NICHROME NOVOCAIN POPSICLE
SILASTIC SPANSULE STELLITE TERYLENE ADRENALIN CANDYGRAM COINTREAU
CUISINART EXERCYCLE GYROPILOT JARLSBERG JUNGLEGYM NAUGAHYDE PARCHEESI
PERMALLOY ROQUEFORT STYROFOAM TINKERTOY TOUCHTONE BROCCOLINI DEEPFREEZE
LAUNDROMAT PLASTICINE WINDSURFER CARBORUNDUM TECHNICOLOR WINDBREAKER`,
  'S',
)
exclude(`LEVIS WEEJUNS ASBESTINE ASTROTURF DEEPFROZE IDENTIKIT DEEPFROZEN
VASELINING SELLOTAPING DEEPFREEZING BREATHALYSING BREATHALYZING
ROLLERBLADING`)
exclude(`LUREX PYREX CELOTEX KLEENEX PERSPEX CINEPLEX`, 'ES')
exclude(`TASER SHEETROCK`, 'S', 'ED', 'ING')
exclude(`VASELINE SELLOTAPE BREATHALYSE BREATHALYZE`, 'S', 'D')
exclude(`ROLLERBLADE`, 'S', 'D', 'R', 'RS')

// Only the submitted word goes to NASPA. Don't forward the gate cookie or
// treat a lookup outage as a challenge lost by the player.
export function verdict(html: string, word: string) {
  const result = html
    .split('<div content=result>')[1]
    ?.split('<div id="footer">')[0]
  if (!result) return null
  if (result.includes(`>${word} undef`) || result.includes(`\n${word} undef`))
    return false
  if (!result.includes(`Word:</span> <span class=content>${word}</span>`))
    return null
  // A root's page lists its other spellings too. Only accept labels for
  // this spelling or its own “Is inflected from” entries.
  const entries = result
    .split('<li>')
    .slice(1)
    .map((entry) => entry.split('</li>')[0])
    .filter(
      (entry) =>
        entry.includes('class=senseEntry') || entry.includes(`>${word}</a>`),
    )
  if (!entries.some((entry) => entry.includes('class=lexicons'))) return null
  return entries.some((entry) => entry.includes('>NWL2023</span>'))
}

export async function onRequestGet({ request }: { request: Request }) {
  const word = new URL(request.url).searchParams.get('word')?.toUpperCase()
  if (!word || !/^[A-Z]{2,15}$/.test(word))
    return new Response(null, { status: 400 })
  if (excluded.has(word)) return Response.json({ word, valid: false })
  // NASPA can take several seconds to respond. Retry a dropped connection
  // once, sharing the same deadline so a slow request doesn't wait twice.
  const signal = AbortSignal.timeout(15_000)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(
        `https://www.scrabbleplayers.org/cgi-bin/word.pl?word=${word}`,
        { signal },
      )
      if (!response.ok) break
      const valid = verdict(await response.text(), word)
      if (valid === null) break
      return Response.json(
        { word, valid },
        { headers: { 'Cache-Control': 'private, max-age=86400' } },
      )
    } catch {
      if (signal.aborted) break
    }
  }
  return new Response(null, { status: 503 })
}
