export default {
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ["postgres", "web-push"],
  outputFileTracingIncludes: {
    "/api/club": ["./public/stockfish/stockfish-19-lite-single.*"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};
