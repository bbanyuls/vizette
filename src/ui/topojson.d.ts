declare module 'topojson-server' { export function topology(objects: Record<string, unknown>, quantization?: number): any }
declare module 'topojson-simplify' {
  export function presimplify(t: any, weight?: (triangle: any) => number): any
  export function quantile(t: any, p: number): number
  export function simplify(t: any, minWeight?: number): any
  export function sphericalTriangleArea(triangle: any): number
}
