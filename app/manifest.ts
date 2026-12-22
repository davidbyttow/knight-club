import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Knight Club",
    short_name: "Knight Club",
    start_url: "/",
    id: "/",
    scope: "/",
    display: "standalone",
    background_color: "#20211f",
    theme_color: "#20211f",
    icons: [192, 512].map((n) => ({
      src: "/icon-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
