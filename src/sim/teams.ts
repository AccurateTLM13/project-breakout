// Team and slot positions are used by saves, tournament fixtures and role ratings.
// Keep IDs stable. The first home slot uses the saved callsign when available.
type PlayerPrint = [name: string, number: number]
type Team = {
  name: string
  primary: string
  accent: string
  players: [PlayerPrint, PlayerPrint, PlayerPrint, PlayerPrint, PlayerPrint]
}

export const teams: Team[] = [
  {
    name: 'Raptors', primary: '#1268bc', accent: '#00e3df',
    players: [['Rookie', 7], ['Vega', 24], ['Banks', 13], ['Cruz', 4], ['Frost', 91]],
  },
  {
    name: 'Havoc', primary: '#ce2932', accent: '#ff9a34',
    players: [['Hale', 8], ['Pace', 25], ['Stone', 14], ['West', 5], ['Moss', 92]],
  },
  {
    name: 'Surge', primary: '#08795f', accent: '#c3f53b',
    players: [['Cole', 9], ['Jett', 26], ['Blair', 15], ['Park', 6], ['Miller', 93]],
  },
  {
    name: 'Onyx', primary: '#713bb5', accent: '#f49ede',
    players: [['Knox', 10], ['Rae', 27], ['Lane', 16], ['Brooks', 7], ['Reed', 94]],
  },
]
