import { texts } from './language/language';

/** For when Jugnu itself fails while it runs a program. The user must not look for a mistake. */
export const CRASHED = texts(
  'Jugnu achanak ruk gaya. Ye aap ke code ki nahi, Jugnu ki apni ghalti hai.',
  'Jugnu stopped unexpectedly. This is a fault in Jugnu itself, not in your code.',
);
