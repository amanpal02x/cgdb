import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CoachGuide Central Display",
    short_name: "CoachGuide",
    description: "Railway Passenger Information & Coach Guidance Display",
    start_url: "/display",
    display: "fullscreen",
    orientation: "any",
    background_color: "#F4F6F9",
    theme_color: "#0A192F",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
