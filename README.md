# 🎙️ LiveKit Dashboard by IncepTools

<div align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-blue?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=for-the-badge&logo=tailwind-css" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/LiveKit-v2-green?style=for-the-badge" alt="LiveKit" />
  <img src="https://img.shields.io/badge/License-CC_BY--NC_4.0-lightgrey?style=for-the-badge" alt="License" />
</div>

<br />

A production-grade, highly responsive admin and operator dashboard for self-hosted [LiveKit](https://livekit.io/) infrastructure. Built by **[IncepTools](https://github.com/IncepTools/livekit-dashboard)**, this dashboard empowers you to inspect rooms, issue tokens, monitor WebRTC transports, and manage your real-time communication stack from a single, fast operator console.

---

## 🎯 Use Cases

This dashboard is built to cover the comprehensive needs of operators and administrators managing real-time infrastructure. It is designed for scale and deep observability:

- **Virtual Events & Webinars**: Monitor hundreds of concurrent rooms, identifying broadcast quality issues in real-time before they impact the audience.
- **EdTech & Remote Learning**: Oversee online classrooms, generate time-limited access tokens for students, and enforce muting or moderation policies across active sessions.
- **Telehealth & Remote Care**: Securely record sessions for compliance (Egress) and monitor connection stability to ensure critical medical consultations are uninterrupted.
- **Enterprise Communications**: Manage internal town halls, debug WebRTC transport layers, and view detailed logs to troubleshoot employee connection issues globally.
- **Customer Support & Social Apps**: Track realtime support sessions or social audio rooms, generate invite tokens dynamically, and store webhook events for robust audit trails.

## ✨ Core Features

- **Real-Time Room Monitoring**: Visualize active sessions, participant counts, codecs, bitrates, and connection quality at a glance.
- **Granular Participant Management**: Deep-dive into participant states. Mute misbehaving users, remove participants, or inspect individual audio/video tracks directly from the UI.
- **Dynamic Token Generation**: Instantly mint signed JWTs with granular permissions (publish, subscribe, admin, hidden) for automated workflows or manual overrides.
- **Egress & Recording Control**: Start, stop, and track room recordings directly to your configured cloud storage (S3, GCP, Azure).
- **Webhook Inspector**: Receive, parse, and deeply inspect LiveKit webhook events in real-time for robust debugging and auditing.
- **Infrastructure Health Metrics**: Track CPU, memory, and network I/O of your LiveKit server infrastructure to preempt scaling bottlenecks.
- **Enterprise-Ready UI**: Native dark mode, built with shadcn/ui. Fully localized (en/hi).

---

## 🚀 Quick Start & Prerequisites

### Requirements

To run the LiveKit Dashboard, you will need:
- **[Node.js](https://nodejs.org/)** (v18 or higher)
- **[pnpm](https://pnpm.io/)** package manager
- **[Docker](https://docker.com/)** (if you intend to run a local LiveKit server for development)

### 1. Install Dependencies

Clone the repository and install the required dependencies:

```sh
git clone https://github.com/IncepTools/livekit-dashboard.git
cd livekit-dashboard
pnpm install
```

### 2. Configure Environment Variables

Copy the provided example environment file to set up your credentials. The dashboard communicates securely with your LiveKit server via these keys.

```sh
cp .env.local.example .env.local
```

Edit `.env.local` to match your LiveKit server details:

```env
LIVEKIT_URL=http://localhost:7880
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
LIVEKIT_REGION=auto
```

### 3. Start a Local LiveKit Server (Optional)

If you do not have a hosted LiveKit server, you can instantly spin up a local development instance (which includes Redis and SIP integration) using Docker:

```sh
cd livekit-server && docker compose up -d
cd ..
```

### 4. Run the Dashboard

Launch the Next.js development server:

```sh
pnpm dev
```

Navigate to [http://localhost:3000](http://localhost:3000). The login screen is a demonstration portal (no strict authentication by default). Any credentials will allow you to access the dashboard in dev mode.

---

## 🏗️ Architecture & Data Flow

The LiveKit Dashboard is a **Frontend-heavy Next.js Application** that securely bridges your browser with the LiveKit Server SDK running securely on the Node.js backend.

### Technical Stack

| Layer | Technology | Description |
|-------|------------|-------------|
| **Framework** | Next.js 16 (App Router) | React framework for robust server/client boundaries. |
| **Language** | TypeScript 5.7 | End-to-end type safety and autocompletion. |
| **UI & Styling** | React 19 + Tailwind v4 | Ultra-fast styling engine with a modern UI system. |
| **Components** | shadcn/ui (New York) | Accessible, highly customizable unstyled components. |
| **Server SDK** | `livekit-server-sdk` v2 | Official server-side SDK for LiveKit management. |

### Data Flow & Polling Strategy

To maintain simplicity, reduce persistent connection overhead, and ensure reverse-proxy compatibility, the dashboard utilizes **optimized HTTP polling** rather than WebSockets for state updates:

- **Rooms Overview**: Polled every `4s` via `/api/rooms`
- **Room Participants**: Polled every `3s` via `/api/rooms/:name`
- **Egress/Recordings**: Polled every `5s` via `/api/egress`

*Note: Webhook events flow continuously in the opposite direction from the LiveKit Server to the Next.js API route (`/api/webhooks/livekit`), which logs them to an in-memory store for inspection.*

---

## 📘 API Reference

The dashboard provides secure serverless API routes that act as a proxy to the LiveKit Server SDK. These can be integrated into your external backend systems.

### Key Endpoints

- `GET /api/config` — Returns LiveKit connection status and basic configuration.
- `GET /api/rooms` — Lists all active rooms and broad metrics.
- `POST /api/rooms` — Creates a new room with specified timeout configurations.
- `GET /api/rooms/:name` — Retrieves detailed participant data for a specific room.
- `DELETE /api/rooms/:name` — Terminates a room (or kick a specific participant using `?identity=`).
- `POST /api/tokens` — Mints a signed JWT access token based on provided capabilities.
- `GET /api/egress` — Lists active and completed recording sessions.
- `POST /api/egress` — Starts or stops a recording session for a specified room.
- `POST /api/webhooks/livekit` — Endpoint for receiving standard LiveKit webhooks.

*For detailed request/response JSON shapes, refer to the source code within `app/api/`.*

---

## 🛠️ Customization & Extensibility

This repository is designed to be a foundation for your bespoke internal tooling.

### Integrating Real Authentication
By default, the `/login` route uses a timeout simulation. For production deployment, it is **highly recommended** to replace this with Next.js Middleware, OAuth, or Session Management (e.g., NextAuth.js / Auth.js) to restrict access strictly to authorized administrators.

### Persistent Webhook Storage
The included webhook inspector stores up to 500 events in a volatile in-memory array. In a production environment, modify `lib/webhook-store.ts` to push these events directly to PostgreSQL, MongoDB, or an ElasticSearch cluster for long-term auditing.

---

## 🤝 Contributing

We welcome contributions to make the LiveKit Dashboard even better! Whether you're fixing bugs, improving documentation, or proposing new features, please review our [Contributing Guidelines](CONTRIBUTING.md) before submitting a Pull Request.

If you encounter any vulnerabilities, please refer to our [Security Policy](SECURITY.md).

---

## 📜 License & Copyright

This project is maintained by **IncepTools** and is licensed under the **[Creative Commons Attribution-NonCommercial 4.0 International License (CC BY-NC 4.0)](LICENSE)**.

> **Important**: This license grants you the right to copy, distribute, and modify the software for non-commercial purposes. It **cannot be used for commercial purposes** (such as selling access to the dashboard or integrating it into a paid commercial product) without explicit permission.

For detailed terms, see the [LICENSE](LICENSE) file in the repository.
