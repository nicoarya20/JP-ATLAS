/**
 * The part of the day the Beranda greets with. The words themselves ("Selamat pagi", "Good morning")
 * live in the `home` dictionary (`welcome.greeting`); this file only decides which part of the day it is. Pure.
 */
import type { Greeting } from './home.dto';

/** First hour (team zone, 0-23) of each part of the day; before the first one it is still night. */
const MORNING_FROM = 4;
const NOON_FROM = 11;
const AFTERNOON_FROM = 15;
const EVENING_FROM = 18;

/** "pagi" from 04.00, "siang" from 11.00, "sore" from 15.00, "malam" from 18.00 until 04.00. */
export function greetingFor(hour: number): Greeting {
  if (hour >= EVENING_FROM || hour < MORNING_FROM) return 'malam';
  if (hour >= AFTERNOON_FROM) return 'sore';
  if (hour >= NOON_FROM) return 'siang';
  return 'pagi';
}
