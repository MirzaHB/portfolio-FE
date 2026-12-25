export interface Project {
  /** Stable slug — also the React key and the anchor for future detail routes. */
  id: string;
  title: string;
  /** One or two sentences. This is all a recruiter reads on the card. */
  summary: string;
  tech: string[];
  /** Optional context line, e.g. a hackathon name or a date range. */
  timeframe?: string;
  repoUrl?: string;
  liveUrl?: string;
  /** Blog post id (without .md) for the long-form writeup, linked as "Read the writeup". */
  blogId?: string;
  /** Markdown write-up for the project's own page. */
  body?: string;
  /** Files in public/project-photos. The first one is the cover. */
  photos?: { id: string; url: string; caption?: string; width: number; height: number }[];
  /** Shown on the home page. Keep this to three — the rest live on /projects. */
  featured?: boolean;
}

// Ordered most-impressive first; the home page takes the first three featured
// entries, so reordering here is how you re-rank what a recruiter sees.
export const PROJECTS: Project[] = [
  {
    id: 'callthread',
    title: 'CallThread',
    summary:
      "Follow C# code from the button click to the database. CallThread is an MCP server that gives AI coding assistants the compiler's view of a .NET solution: who really calls a method, what a rename touches, and what runs end to end when a feature is used. A VS Code extension draws the same picture for the changes on your branch.",
    tech: ['C#', '.NET 10', 'Roslyn', 'MCP', 'SQLite', 'TypeScript', 'VS Code API'],
    timeframe: 'December 2026',
    repoUrl: 'https://github.com/MirzaHB/CallThread',
    photos: [
      {
        id: 'callthread-impact',
        url: '/project-photos/callthread-impact.webp',
        caption: 'What one pull request reaches, from page to database',
        width: 1800,
        height: 1128,
      },
    ],
    body: `## Why I built it

AI assistants explore code by searching text. That misses calls made through interfaces, mixes up methods that share a name, and loses the trail wherever .NET code hands over without a direct call. CallThread asks the C# compiler instead.

## How it works

It loads the solution with Roslyn and follows your edits as you save. When a call chain reaches a gap, it looks up the other side:

- **Dependency injection:** an interface call leads to the class the app registers for it.
- **MediatR-style messages:** a send or publish leads to its handler.
- **HTTP, gRPC and message buses:** a call in one service leads to the endpoint or subscriber in another.

In Microsoft's eShop sample, one question follows a checkout from the Razor page through three services. A small SQLite index answers symbol lookups while a large solution is still loading.

## Does it help?

For one kind of question, yes. I set the questions and the pass mark before running the test: eight "who calls this?" questions on nopCommerce, a 390,000-line codebase, in real Claude Code sessions with Sonnet 5.6. With CallThread they cost **17% less** and took **8% less time**, with answers about as good.

It isn't a general token saver. Across mixed questions the difference was about 6%, which may be chance. My first scripted benchmark claimed 79%, and live sessions showed that was wrong, so I dropped it. The [full results](https://github.com/MirzaHB/CallThread/tree/main/benchmarks) are in the repository.
`,
    featured: true,
  },
  {
    id: 'airnode',
    title: 'AirNode',
    summary:
      "One map for everything moving around Calgary, and a tool I like to use myself. It shows live flights and their trails, weather radar, which runways are in use, how the roads are flowing, and the city's traffic cameras. Five .NET services behind it track every plane and flag the interesting moments.",
    tech: ['C#', '.NET 8', 'RabbitMQ', 'TimescaleDB', 'SignalR', 'React', 'Leaflet', 'Docker'],
    timeframe: '2026 - Present',
    liveUrl: 'https://airnode.ca/',
    photos: [
      {
        id: 'airnode-map',
        url: '/project-photos/airnode-map.webp',
        caption: 'Christmas Eve over Calgary',
        width: 1792,
        height: 1120,
      },
      {
        id: 'airnode-airport',
        url: '/project-photos/airnode-airport.webp',
        caption: 'Runways in use at YYC',
        width: 1792,
        height: 1120,
      },
      {
        id: 'airnode-traffic',
        url: '/project-photos/airnode-traffic.webp',
        caption: 'Calgary roads, coloured by traffic',
        width: 1792,
        height: 1120,
      },
      {
        id: 'airnode-flight',
        url: '/project-photos/airnode-flight.webp',
        caption: 'A Korean Air 747 passing Calgary',
        width: 1792,
        height: 1120,
      },
      {
        id: 'airnode-cameras',
        url: '/project-photos/airnode-cameras.webp',
        caption: 'Traffic cameras around the city',
        width: 1792,
        height: 1120,
      },
      {
        id: 'airnode-events',
        url: '/project-photos/airnode-events.webp',
        caption: 'Flights entering the airport zone',
        width: 1792,
        height: 1120,
      },
    ],
    body: `## One map for the whole city

AirNode is a tool I like to use. Open one tab and you can see what's flying overhead, what the weather is doing and how the roads look.

- **Flights:** live aircraft with their trails. Click one for its type, airline, altitude and speed.
- **The airport:** which runways are in use at YYC, arrivals and departures over the last hour, the gap between landings, and the wind along and across each runway.
- **Roads:** a traffic heatmap of the city, with incidents marked as they are reported.
- **Cameras:** 26 City of Calgary traffic cameras, right where they are on the map.
- **Weather:** radar you can play back or run forward, airport reports and the official forecast.
- **Events:** a feed of flights entering and leaving zones, fast descents and emergency codes.

## How it works

Five .NET services each do one job and talk over RabbitMQ:

- **Ingest** polls a public ADS-B feed and publishes each aircraft's position.
- **Enrichment** looks up the aircraft's type, manufacturer and operator.
- **Events** watches for zone crossings, rapid descents and emergency squawks.
- **Persistence** stores positions and events in TimescaleDB.
- **Gateway** pushes everything to the browser over SignalR.

A failed lookup goes to a retry queue, and a message that keeps failing is parked in a dead-letter queue instead of blocking the rest. The runway view isn't a feed I plugged in: AirNode works it out by watching planes land and take off.

When I draw a new zone on the map, it is broadcast to the running detector, so it works right away without a restart.

## How it holds up

I load-tested the pipeline on my own computer. With 1,000 simulated aircraft sending 500 positions a second, 95% reached the browser within 19 milliseconds. At 1,000 a second it couldn't keep up and delays grew past two seconds. The real map tracks a few dozen aircraft at a time, so there is plenty of room.
`,
    featured: true,
  },
  {
    id: 'beacons',
    title: 'Beacons',
    summary:
      'A location-locked, anonymity-first chat room. Scan a QR code to join the room tied to your physical space, and get dropped automatically once you walk away, so the conversation stays with the people actually around you. Tagged questions are answered by an AI agent, with every message passed through content moderation.',
    tech: [
      'Azure SignalR',
      'Cosmos DB',
      'Azure Functions',
      'App Service',
      'AI Content Safety',
      'Claude Haiku',
    ],
    timeframe: 'Hack the Change 2025',
    blogId: 'b9c41966-c714-4c0a-96a0-fd03554edeb4',
    featured: true,
  },
  {
    id: 'portfolio',
    title: 'This Site',
    summary:
      'A full-stack portfolio built and hosted from scratch. React 19 SPA on Azure Static Web Apps, backed by an ASP.NET Core API, with Entra ID auth gating an admin-only CMS for the blog and gallery. Uploaded photos are converted to AVIF by a blob-triggered Azure Function and served from a CDN behind a custom domain.',
    tech: [
      'React 19',
      'TypeScript',
      'ASP.NET Core',
      'C#',
      'Azure Functions',
      'Blob Storage',
      'Entra ID',
    ],
    // No liveUrl: the live site is the page you're reading this on.
    timeframe: '2025 - Present',
    blogId: '3c53e933-d99e-4feb-b6fe-09488b3223b0',
    featured: true,
  },
];

export const getFeaturedProjects = (limit = 3): Project[] =>
  PROJECTS.filter(p => p.featured).slice(0, limit);
