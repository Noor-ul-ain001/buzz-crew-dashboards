import { Fredoka, Nunito, Outfit, Plus_Jakarta_Sans } from "next/font/google";

/** Body font: rounded, friendly sans used across the Buzz Crew UI. */
export const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

/** Display font for titles, big numbers and primary buttons. */
export const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  weight: ["500", "600"],
});

/** Dashboard body font: clean, modern sans for the white glass UI. */
export const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

/** Dashboard display font for titles, greetings and big numbers. */
export const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});
