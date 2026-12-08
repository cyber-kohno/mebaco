namespace Assets {
  export type Kind = 'assets'
  export type Element = { kind: Kind }
  export const create = (): Element => ({ kind: 'assets' })
}

export default Assets
