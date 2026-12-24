/**
 * Writes the two fictional demo snapshots. Nothing here comes from a real company:
 * the brands are invented, city positions are rounded public knowledge, and every
 * store is drawn from a seeded random generator. Same seed, same bytes.
 */
import { writeFileSync } from 'node:fs'
import { toGeoJson } from '../src/core/importer.ts'
import type { Place, Precision } from '../src/core/types.ts'

let seed = 20261224
const random = (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// Brand, overall reach, and taste for the three fictional city characters below.
const BRANDS: Array<[string, number, [number, number, number]]> = [
  ['Aldermoor', 0.95, [1, 0.35, 0.3]], ['Brisanne', 0.8, [0.9, 0.2, 0.5]],
  ['Corvane', 0.9, [0.3, 1, 0.4]], ['Dunmarrow', 0.7, [0.2, 0.95, 0.2]],
  ['Elderane', 0.55, [1, 0.1, 0.2]], ['Fennick', 1, [0.5, 0.8, 0.7]],
  ['Galvane', 0.75, [0.2, 0.7, 1]], ['Haldric', 0.5, [0.95, 0.15, 0.35]],
  ['Isolde Vey', 0.6, [0.45, 0.2, 1]], ['Jorvane', 0.65, [0.15, 0.85, 0.75]],
  ['Kestrane', 0.4, [0.8, 0.1, 0.8]], ['Lumenor', 0.85, [0.4, 0.75, 0.9]],
]

// city, country, lng, lat, size 1-5, character (0 heritage, 1 sport, 2 fashion)
const CITIES = `Paris,France,2.33,48.87,5,0|Lyon,France,4.83,45.76,3,0|Nice,France,7.26,43.70,3,2|Bordeaux,France,-0.58,44.84,2,0|Lille,France,3.06,50.63,2,2|Marseille,France,5.38,43.30,2,1|Strasbourg,France,7.75,48.58,2,0|Toulouse,France,1.44,43.60,2,1
London,United Kingdom,-0.14,51.51,5,0|Manchester,United Kingdom,-2.24,53.48,3,1|Edinburgh,United Kingdom,-3.19,55.95,3,0|Birmingham,United Kingdom,-1.90,52.48,2,1|Leeds,United Kingdom,-1.55,53.80,2,1|Glasgow,United Kingdom,-4.25,55.86,2,1
Zurich,Switzerland,8.54,47.37,4,0|Geneva,Switzerland,6.15,46.20,4,0|Lucerne,Switzerland,8.31,47.05,3,0|Basel,Switzerland,7.59,47.56,2,0|Bern,Switzerland,7.45,46.95,2,0|Lugano,Switzerland,8.95,46.01,2,2
Berlin,Germany,13.33,52.50,4,1|Munich,Germany,11.58,48.14,4,0|Hamburg,Germany,9.99,53.55,3,1|Frankfurt,Germany,8.67,50.12,3,1|Dusseldorf,Germany,6.78,51.23,3,2|Cologne,Germany,6.95,50.94,2,1|Stuttgart,Germany,9.18,48.78,2,1|Leipzig,Germany,12.37,51.34,1,0|Dresden,Germany,13.74,51.05,1,0
Milan,Italy,9.19,45.47,5,2|Rome,Italy,12.48,41.90,4,0|Florence,Italy,11.25,43.77,3,2|Venice,Italy,12.33,45.44,3,0|Turin,Italy,7.68,45.07,2,1|Naples,Italy,14.25,40.85,2,1|Verona,Italy,10.99,45.44,2,2|Bologna,Italy,11.34,44.49,2,2
Madrid,Spain,-3.69,40.43,4,2|Barcelona,Spain,2.16,41.39,4,2|Valencia,Spain,-0.37,39.47,2,1|Seville,Spain,-5.99,37.39,2,0|Malaga,Spain,-4.42,36.72,2,1|Bilbao,Spain,-2.93,43.26,1,1
Vienna,Austria,16.37,48.21,4,0|Salzburg,Austria,13.04,47.80,2,0|Innsbruck,Austria,11.39,47.27,1,1|Graz,Austria,15.44,47.07,1,0
Amsterdam,Netherlands,4.88,52.36,3,1|Rotterdam,Netherlands,4.48,51.92,2,1|The Hague,Netherlands,4.31,52.08,2,0
Brussels,Belgium,4.35,50.84,3,0|Antwerp,Belgium,4.40,51.22,3,2|Ghent,Belgium,3.72,51.05,1,2
Warsaw,Poland,21.02,52.23,3,1|Krakow,Poland,19.94,50.06,2,0|Wroclaw,Poland,17.03,51.11,2,1|Gdansk,Poland,18.62,54.36,1,1|Poznan,Poland,16.93,52.41,1,1
Prague,Czechia,14.42,50.09,3,0|Brno,Czechia,16.61,49.20,1,1|Budapest,Hungary,19.05,47.50,3,0|Bratislava,Slovakia,17.11,48.14,1,1|Bucharest,Romania,26.09,44.44,2,2|Sofia,Bulgaria,23.32,42.69,1,1|Athens,Greece,23.74,37.98,3,2|Thessaloniki,Greece,22.94,40.63,1,2|Zagreb,Croatia,15.97,45.81,1,0|Ljubljana,Slovenia,14.51,46.05,1,0
Stockholm,Sweden,18.07,59.33,3,1|Gothenburg,Sweden,11.97,57.70,2,1|Oslo,Norway,10.74,59.91,3,1|Bergen,Norway,5.33,60.39,1,1|Copenhagen,Denmark,12.58,55.68,3,1|Helsinki,Finland,24.94,60.17,2,1|Tallinn,Estonia,24.75,59.44,1,0|Riga,Latvia,24.11,56.95,1,0|Vilnius,Lithuania,25.28,54.69,1,1
Dublin,Ireland,-6.26,53.34,3,1|Lisbon,Portugal,-9.14,38.71,3,2|Porto,Portugal,-8.61,41.15,2,0|Istanbul,Turkey,28.99,41.05,4,2|Ankara,Turkey,32.85,39.92,2,1
New York,United States,-73.97,40.76,5,2|Los Angeles,United States,-118.40,34.07,5,2|Miami,United States,-80.19,25.79,4,2|Chicago,United States,-87.63,41.89,4,1|San Francisco,United States,-122.41,37.79,4,1|Las Vegas,United States,-115.17,36.11,4,2|Houston,United States,-95.46,29.74,3,1|Dallas,United States,-96.80,32.81,3,1|Boston,United States,-71.08,42.35,3,0|Seattle,United States,-122.33,47.61,3,1|Atlanta,United States,-84.36,33.85,3,2|Washington,United States,-77.04,38.91,3,0|Denver,United States,-104.95,39.72,2,1|Philadelphia,United States,-75.17,39.95,2,0|San Diego,United States,-117.16,32.75,2,1|Honolulu,United States,-157.83,21.28,3,2|Austin,United States,-97.74,30.27,2,1
Toronto,Canada,-79.39,43.67,4,1|Vancouver,Canada,-123.12,49.28,3,1|Montreal,Canada,-73.57,45.50,3,0|Calgary,Canada,-114.07,51.05,2,1
Mexico City,Mexico,-99.19,19.43,4,2|Monterrey,Mexico,-100.36,25.65,2,1|Guadalajara,Mexico,-103.39,20.69,2,2|Sao Paulo,Brazil,-46.67,-23.57,4,2|Rio de Janeiro,Brazil,-43.20,-22.98,3,2|Brasilia,Brazil,-47.89,-15.79,2,1|Buenos Aires,Argentina,-58.39,-34.59,3,0|Santiago,Chile,-70.61,-33.42,3,1|Bogota,Colombia,-74.05,4.67,2,2|Lima,Peru,-77.03,-12.11,2,1|Panama City,Panama,-79.52,8.98,2,2
Dubai,United Arab Emirates,55.28,25.20,5,2|Abu Dhabi,United Arab Emirates,54.37,24.47,3,2|Doha,Qatar,51.53,25.32,3,2|Riyadh,Saudi Arabia,46.69,24.71,3,1|Jeddah,Saudi Arabia,39.16,21.55,3,2|Kuwait City,Kuwait,47.98,29.36,3,2|Manama,Bahrain,50.57,26.23,2,2|Muscat,Oman,58.41,23.59,2,0|Tel Aviv,Israel,34.78,32.08,2,1|Beirut,Lebanon,35.51,33.89,1,2|Cairo,Egypt,31.23,30.05,2,0|Casablanca,Morocco,-7.62,33.59,2,2|Marrakesh,Morocco,-7.99,31.63,1,0|Johannesburg,South Africa,28.05,-26.11,3,1|Cape Town,South Africa,18.42,-33.92,3,1|Lagos,Nigeria,3.42,6.43,1,2|Nairobi,Kenya,36.80,-1.27,1,1
Tokyo,Japan,139.76,35.67,5,0|Osaka,Japan,135.50,34.67,4,2|Kyoto,Japan,135.77,35.00,3,0|Nagoya,Japan,136.90,35.17,3,1|Fukuoka,Japan,130.40,33.59,2,1|Sapporo,Japan,141.35,43.06,2,1|Seoul,South Korea,127.03,37.52,5,2|Busan,South Korea,129.13,35.17,3,1
Shanghai,China,121.47,31.23,5,2|Beijing,China,116.41,39.91,5,0|Shenzhen,China,114.06,22.54,4,1|Guangzhou,China,113.32,23.13,4,2|Chengdu,China,104.08,30.65,4,2|Hangzhou,China,120.16,30.27,3,2|Nanjing,China,118.78,32.04,3,0|Wuhan,China,114.30,30.59,2,1|Xian,China,108.94,34.26,2,0|Chongqing,China,106.58,29.56,2,1|Hong Kong,Hong Kong,114.17,22.29,5,2|Macau,Macau,113.55,22.17,3,2|Taipei,Taiwan,121.56,25.04,4,1|Kaohsiung,Taiwan,120.31,22.62,2,1
Singapore,Singapore,103.84,1.30,5,2|Kuala Lumpur,Malaysia,101.71,3.15,3,1|Penang,Malaysia,100.33,5.42,1,0|Bangkok,Thailand,100.54,13.75,4,2|Phuket,Thailand,98.35,7.90,2,2|Jakarta,Indonesia,106.82,-6.20,3,2|Denpasar,Indonesia,115.18,-8.71,2,2|Manila,Philippines,121.03,14.55,3,1|Ho Chi Minh City,Vietnam,106.70,10.78,2,2|Hanoi,Vietnam,105.85,21.03,2,0
Mumbai,India,72.83,19.06,3,2|New Delhi,India,77.22,28.59,3,0|Bengaluru,India,77.60,12.97,3,1|Chennai,India,80.24,13.05,1,1|Sydney,Australia,151.21,-33.87,4,1|Melbourne,Australia,144.97,-37.81,4,0|Brisbane,Australia,153.03,-27.47,3,1|Perth,Australia,115.86,-31.95,2,1|Adelaide,Australia,138.60,-34.93,1,0|Auckland,New Zealand,174.77,-36.85,3,1|Queenstown,New Zealand,168.66,-45.03,1,1|Suva,Fiji,178.44,-18.14,1,2`
  .split(/[|\n]/).map((line) => {
    const [city, country, lng, lat, size, kind] = line.split(',')
    return { city, country, lng: +lng, lat: +lat, size: +size, kind: +kind }
  })

const STREETS = ['Tourbillon Street', 'Balance Wheel Lane', 'Escapement Row', 'Moonphase Arcade', 'Mainspring Avenue', 'Repeater Square', 'Guilloche Street', 'Barrel Bridge', 'Regulator Place', 'Crown Passage', 'Jewel Court', 'Chronograph Mile']
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const round = (n: number) => Math.round(n * 1e5) / 1e5
const current: Place[] = []
const earlier: Place[] = []

for (const c of CITIES) {
  // Stores gather in a few invented shopping districts, so street zoom has something to show.
  const districts = Array.from({ length: Math.max(1, c.size - 1) }, () => {
    const angle = random() * 2 * Math.PI
    const km = random() * c.size * 0.8
    const heading = random() * Math.PI
    const name = STREETS[Math.floor(random() * STREETS.length)]
    return [name, heading, c.lng + (Math.sin(angle) * km) / (111 * Math.cos((c.lat * Math.PI) / 180)), c.lat + (Math.cos(angle) * km) / 111] as [string, number, number, number]
  })
  const mall = [round(districts[0][2]), round(districts[0][3])] as [number, number]
  BRANDS.forEach(([brand, reach, taste]) => {
    // Large cities attract nearly everyone, which is what real store networks look like too.
    const chance = Math.min(0.97, reach * (0.35 + 0.65 * taste[c.kind]) * [0, 0.07, 0.22, 0.52, 0.9, 1.15][c.size])
    if (random() > chance) return
    const count = 1 + Math.floor(random() * c.size * reach * 1.25)
    for (let n = 0; n < count; n += 1) {
      // Most shops choose the main street, the first one.
      const d = districts[Math.floor(random() ** 2.2 * districts.length)]
      const [along, across] = [(random() - 0.5) * 0.5, (random() - 0.5) * 0.05]
      const shift = (km: number) => km / 111
      // One brand publishes no coordinates, as happens in real data.
      const precision: Precision = brand === 'Haldric' && random() < 0.6 ? 'city' : random() < 0.12 ? 'venue' : 'address'
      const at: [number, number] = precision === 'city' ? [c.lng, c.lat]
        : precision === 'venue' ? mall
          : [round(d[2] + shift(along * Math.cos(d[1]) - across * Math.sin(d[1])) / Math.cos((c.lat * Math.PI) / 180)), round(d[3] + shift(along * Math.sin(d[1]) + across * Math.cos(d[1])))]
      const place: Place = {
        id: `${slug(brand)}-${slug(c.city)}-${n + 1}`, brand,
        name: `${brand} ${c.city}${count > 1 ? ` ${n + 1}` : ''}`,
        country: c.country, city: c.city, address: precision === 'city' ? '' : `${1 + Math.floor(random() * 90)} ${precision === 'venue' ? districts[0][0] : d[0]}`, precision, source: 'synthetic', capturedAt: '2026-12-01', at,
      }
      const fate = random()
      // Fashion-minded brands grow in the demo and sport-minded ones shrink.
      const opening = 0.03 + taste[2] * 0.12
      if (fate < 0.955) current.push(place)
      if (fate >= opening) {
        const moved = precision === 'address' && fate > 0.5 && fate < 0.515
        earlier.push({ ...place, capturedAt: '2025-12-01', at: moved ? [round(at[0] + 0.012), at[1]] : at })
      }
    }
  })
}

writeFileSync('public/data/demo-2026.geojson', toGeoJson(current))
writeFileSync('public/data/demo-2025.geojson', toGeoJson(earlier))
console.log({ current: current.length, earlier: earlier.length, cities: new Set(current.map((p) => p.city)).size })
