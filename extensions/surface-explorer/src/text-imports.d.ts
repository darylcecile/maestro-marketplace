/** Exact file text, provided by the `?source` plugin in scripts/build.mjs. */
declare module '*?source' {
  const text: string
  export default text
}

declare module '*.md' {
  const text: string
  export default text
}
