import { parseText } from './chart/data'
import { newSpec, THEMES } from './chart/themes'
import type { Spec } from './chart/types'

const theme = (id: string) => structuredClone(THEMES.find((t) => t.id === id)!.style)
export const SAMPLE_SOURCE = 'Sample data, not real figures'

export const samples = (): Spec[] => {
  const base = newSpec()
  return [
    newSpec({
      type: 'line', title: 'Cycling took off in the Harbour district', description: 'Share of trips made by bike', source: SAMPLE_SOURCE, highlight: ['Harbour'],
      format: { ...base.format, suffix: '%' },
      table: parseText(`Year,Harbour,Centre,North,West\n2017,5,8,5,3\n2018,6,9,5,3\n2019,7,10,5,3\n2020,9,10,6,4\n2021,12,12,6,4\n2022,16,13,7,4\n2023,19,14,8,5\n2024,22,15,9,5\n2025,26,16,10,5`),
    }),
    newSpec({
      type: 'bar', title: 'Libraries draw more visitors than any museum', description: 'Visits in 2025, thousands', source: SAMPLE_SOURCE, highlight: ['Libraries'],
      marks: { ...base.marks, sort: 'desc' },
      table: parseText(`Place,Visits\nArt museum,318\nLibraries,412\nZoo,274\nScience centre,191\nCity museum,126\nTheatre,88`),
    }),
    newSpec({
      type: 'dots', title: 'Commutes got shorter almost everywhere', description: 'Average one-way commute in minutes', source: SAMPLE_SOURCE, style: theme('journal'),
      table: parseText(`District,2015,2025\nWest,48,37\nNorth,41,35\nHarbour,39,24\nSouth,33,36\nCentre,22,18`),
    }),
    newSpec({
      type: 'column-stacked', title: 'Solar overtook wind in three years', description: 'Electricity generated, GWh', source: SAMPLE_SOURCE, style: theme('graphite'),
      table: parseText(`Year,Solar,Wind,Hydro\n2020,120,310,180\n2021,190,330,175\n2022,290,345,160\n2023,410,360,190\n2024,560,372,170\n2025,720,390,185`),
    }),
    newSpec({
      type: 'scatter', marks: { ...base.marks, size: 'Population', trend: true }, title: 'Denser districts own fewer cars', description: 'Each dot is a district, sized by population in thousands', source: SAMPLE_SOURCE,
      table: parseText(`District,People per hectare,Cars per 100 homes,Population\nCentre,212,31,96\nHarbour,168,42,71\nOld Town,190,28,38\nNorth,96,74,120\nWest,64,92,84\nSouth,118,66,105\nHills,31,121,22\nAirport,44,104,31\nUniversity,143,37,49`),
    }),
    newSpec({
      type: 'bar-share', title: 'Older residents cook at home most often', description: 'How often people cook, by age', source: SAMPLE_SOURCE, style: theme('condensed'),
      marks: { ...base.marks, numbers: 'on', radius: 0 },
      table: parseText(`Age,Daily,Weekly,Rarely\n18–29,28,45,27\n30–44,41,42,17\n45–64,55,33,12\n65+,68,24,8`),
    }),
  ]
}
