const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const SEX_ORDER = { boys: 0, girls: 1, mixed: 2, men: 3, women: 4 }

export function ageGroup(league) {
  const text = String(league ?? '').toLowerCase()
  const sex = /\bboys\b/.test(text) ? 'boys'
    : /\bgirls\b/.test(text) ? 'girls'
      : /\bwomen\b/.test(text) ? 'women'
        : /\bmen\b/.test(text) ? 'men'
          : /\bmixed\b/.test(text) ? 'mixed'
            : ''

  const years = text.match(/years\s+(\d+)\s*&\s*(\d+)/)
  const under = text.match(/under\s+(\d+)/)
  let ageLabel = ''
  let ageOrder = 100
  if (years) {
    ageLabel = `Years ${years[1]} & ${years[2]}`
    ageOrder = Number(years[1])
  } else if (under) {
    ageLabel = `Under ${under[1]}s`
    ageOrder = 30 + Number(under[1])
  }

  if (!ageLabel) {
    const adult = { men: ['Men', 80], women: ['Women', 81], mixed: ['Mixed', 82] }
    if (adult[sex]) return { label: adult[sex][0], order: adult[sex][1] }
    return { label: 'Other', order: 90 }
  }

  return {
    label: sex ? `${ageLabel} ${sex}` : ageLabel,
    order: ageOrder * 10 + (sex ? (SEX_ORDER[sex] ?? 4) + 1 : 0),
  }
}

function plainName(name) {
  return String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function recentResults(results, teamId, limit = 5) {
  if (!teamId) return []
  const rows = (results ?? [])
    .filter((row) => row.teamId === teamId)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time ?? '').localeCompare(String(b.time ?? '')))
  return limit > 0 ? rows.slice(-limit) : rows
}

export function meetingsAgainst(results, teamId, opponent, limit = 5) {
  const wanted = plainName(opponent)
  if (!teamId || !wanted) return []
  const rows = (results ?? [])
    .filter((row) => row.teamId === teamId && plainName(row.opponent) === wanted)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time ?? '').localeCompare(String(b.time ?? '')))
  return limit > 0 ? rows.slice(-limit) : rows
}

export function dateLabel(iso, nowStamp = '') {
  const [year, month, day] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(year, month - 1, day, 12))
  const weekday = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt)
  const label = `${weekday} ${day} ${MONTHS[month - 1]}`
  const nowYear = nowStamp.slice(0, 4)
  return nowYear && year !== Number(nowYear) ? `${label} ${year}` : label
}

export function formatPlace(hall, court) {
  if (!court) return hall
  const courtLabel = /^\d+$/.test(String(court)) ? `Court ${court}` : court
  return `${hall}, ${courtLabel}`
}

const FRESH_DAYS = 7

function dayNumber(stamp) {
  const [year, month, day] = String(stamp ?? '').slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return null
  return Date.UTC(year, month - 1, day) / 86400000
}

export function changeIsCurrent(fixture, nowStamp = '') {
  const change = fixture?.change
  if (!change) return false
  if (fixture.status === 'removed' || change.type === 'removed' || change.type === 'moved') return true
  if (!change.detectedAt || !nowStamp) return true
  const detected = dayNumber(change.detectedAt)
  const now = dayNumber(nowStamp)
  if (detected == null || now == null) return true
  return now - detected <= FRESH_DAYS
}

export function changeSummary(fixture, nowStamp = '') {
  const change = fixture.change
  if (!change) return ''
  if (change.type === 'new') return changeIsCurrent(fixture, nowStamp) ? 'NEW' : ''
  if (change.type === 'removed') return 'CANCELLED'
  if (change.type === 'moved') {
    const when = dateLabel(change.previous.date, fixture.date)
    const clock = change.previous.time ? `, ${change.previous.time}` : ''
    return `MOVED: was ${when}${clock}`
  }
  if (!changeIsCurrent(fixture, nowStamp)) return ''
  const previous = change.previous ?? {}
  const bits = []
  if (previous.time) bits.push(`time was ${previous.time}`)
  if (previous.hall) bits.push(`hall was ${previous.hall}`)
  if (previous.court) bits.push(`court was ${/^\d+$/.test(String(previous.court)) ? `Court ${previous.court}` : previous.court}`)
  if (previous.opponent) bits.push(`opponent was ${previous.opponent}`)
  if (previous.division && !fixture.division) bits.push('division not listed yet')
  else if (previous.division && fixture.division) bits.push(`now ${fixture.division}`)
  else if (previous.division) bits.push(`division was ${previous.division}`)
  if (!bits.length) return ''
  if (bits.length === 1 && bits[0] === 'division not listed yet') return 'Division not listed yet'
  if (bits.length === 1 && bits[0].startsWith('now ')) return `Changed: ${bits[0]}`
  return `CHANGED: ${bits.join(', ')}`
}

export function formatClock(time) {
  const [hours, minutes] = String(time).split(':').map(Number)
  const suffix = hours >= 12 ? 'pm' : 'am'
  const hour = hours % 12 || 12
  return `${hour}:${String(minutes).padStart(2, '0')}${suffix}`
}

function copyHall(hall) {
  if (hall === 'Reddish Vale High School') return 'Reddish'
  return hall
}

export function formatWhatsApp(_teamName, fixtures, nowStamp = '') {
  return fixtures.map((fixture) => {
    const lines = []
    const note = fixture.status === 'removed' ? 'CANCELLED' : changeSummary(fixture, nowStamp)
    if (note && note !== 'NEW') lines.push(note)
    const body = [`📅 ${dateLabel(fixture.date, nowStamp)}`]
    if (fixture.bye) body.push('❌ Bye')
    else {
      body.push(`⏰ ${formatClock(fixture.time)}`)
      body.push(`📍 ${formatPlace(copyHall(fixture.hall), fixture.court)}`)
      body.push(`🆚 ${fixture.opponent}`)
    }
    const struck = fixture.status === 'removed'
    lines.push(...body.map((line) => (struck ? `~${line}~` : line)))
    return lines.join('\n')
  }).join('\n\n')
}

export function formatTableWhatsApp(teamName, table) {
  if (!table?.rows?.length) return ''
  const lines = table.rows.map((row) => {
    const name = String(row.team ?? '').replace(/^Tameside Vikings\s+/i, '')
    const line = `${row.position}. ${name} — ${row.points}pts`
    return plainName(row.team) === plainName(teamName) ? `*👉 ${line}*` : line
  })
  const title = table.division || 'League table'
  const league = table.league ? `\n${table.league}` : ''
  return `🏆 ${title}${league}\n\n${lines.join('\n')}`
}
