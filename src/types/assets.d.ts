// Drizzle migrations import SQL files as strings (see babel.config.js).
declare module '*.sql' {
  const sql: string;
  export default sql;
}
