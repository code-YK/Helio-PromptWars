// Brand in one place so renaming is a single edit.
export const brand = {
  name: "Helio",
  // the accent circle renders as the period after the name
  tagline: "Live space weather, translated.",
  concept: "Light left the Sun eight minutes ago.",
  headline: ["Light left the Sun", "eight minutes ago"],
  sub: "Live space weather, translated. See what the Sun is doing, what NOAA says it means, and which technology it can touch, without the alarm bells.",
  cta: "See the Sun now",
  secondary: "How it works",
  // average Sun–Earth light travel time, used by the intro counter
  lightTimeSeconds: 500,
  footerLine:
    "Educational tool. Not an official forecast or warning service. For official products see NOAA SWPC.",
  noaaUrl: "https://www.swpc.noaa.gov/",
} as const;
